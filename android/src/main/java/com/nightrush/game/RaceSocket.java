package com.nightrush.game;

import android.net.InetAddresses;
import android.os.Handler;
import android.os.Looper;

import androidx.webkit.JavaScriptReplyProxy;

import org.json.JSONException;
import org.json.JSONObject;

import java.net.Proxy;
import java.net.URI;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLHandshakeException;
import javax.net.ssl.SSLPeerUnverifiedException;
import javax.net.ssl.X509TrustManager;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/** Dedicated, text-only channel for the packaged game's main frame. */
final class RaceSocket {
    private static final List<String> TYPES = Arrays.asList("hello", "ping", "create", "join", "resume", "leave",
            "setPreference", "setSetup", "selectCar", "ready", "start", "loaded", "input", "reset", "return",
            "voiceState", "voice");
    private final Handler ui = new Handler(Looper.getMainLooper());
    private WebSocket current;
    private String activeId;

    void command(String raw, JavaScriptReplyProxy reply) {
        if (raw == null || raw.length() > 16384) return;
        String id = "";
        try {
            JSONObject object = new JSONObject(raw);
            id = object.getString("id");
            if (!id.matches("[0-9a-f-]{36}")) return;
            String action = object.getString("action");
            if ("open".equals(action)) {
                close();
                open(id, object.getString("url"), object.getString("pin"), reply);
            } else if (id.equals(activeId)) {
                if ("close".equals(action)) {
                    close();
                } else if ("send".equals(action)) {
                    String text = object.getString("data");
                    String type = text.length() <= 4096 ? new JSONObject(text).optString("type") : "";
                    long queued = current.queueSize();
                    // Voice is expendable under congestion. State changes and driving input are not.
                    if ("voice".equals(type) && queued >= 4096) return;
                    if (!TYPES.contains(type) || queued > 65536 || !current.send(text)) {
                        close();
                        reply.postMessage(id + ":failed");
                    }
                }
            }
        } catch (JSONException | IllegalArgumentException | GeneralSecurityException error) {
            if (id.equals(activeId)) close();
            reply.postMessage(id + ":failed");
        }
    }

    void close() {
        if (current != null && !current.close(1000, null)) current.cancel();
        current = null;
        activeId = null;
    }

    private void open(String id, String url, String pin, JavaScriptReplyProxy reply) throws GeneralSecurityException {
        URI endpoint = URI.create(url);
        String host = endpoint.getHost();
        if (host == null || host.equals("0.0.0.0") || host.equals("[::]") || url.length() > 512
                || !"wss".equals(endpoint.getScheme()) || !"/ws".equals(endpoint.getRawPath())
                || endpoint.getRawUserInfo() != null || endpoint.getRawQuery() != null
                || endpoint.getRawFragment() != null || endpoint.getPort() == 0 || endpoint.getPort() > 65535) {
            throw new IllegalArgumentException();
        }
        boolean lan = host.matches("(10|192\\.168|172\\.(1[6-9]|2[0-9]|3[01]))\\.[0-9.]+")
                && InetAddresses.isNumericAddress(host);
        if (!pin.isEmpty() && (!lan || !pin.matches("[0-9A-F]{64}"))) throw new IllegalArgumentException();

        OkHttpClient.Builder client = new OkHttpClient.Builder()
                .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
                .connectTimeout(5, TimeUnit.SECONDS).pingInterval(15, TimeUnit.SECONDS);
        LanCertificate certificate = lan ? new LanCertificate(host, pin) : null;
        if (lan) {
            // Never change the default trust store. A fresh SSLContext prevents
            // a previous session from bypassing a changed pin during resumption.
            SSLContext tls = SSLContext.getInstance("TLS");
            tls.init(null, new X509TrustManager[]{certificate}, null);
            client.proxy(Proxy.NO_PROXY).sslSocketFactory(tls.getSocketFactory(), certificate);
        }
        Request request = new Request.Builder().url(url).build();
        activeId = id;
        current = client.build().newWebSocket(request, new WebSocketListener() {
            private void deliver(WebSocket socket, String value, boolean done) {
                ui.post(() -> {
                    if (current != socket) return;
                    if (done) close();
                    reply.postMessage(id + ":" + value);
                });
            }

            @Override public void onOpen(WebSocket socket, Response response) {
                deliver(socket, "open", false);
            }

            @Override public void onMessage(WebSocket socket, String text) {
                if (text.length() <= 65536) deliver(socket, "message:" + text, false);
                else socket.cancel();
            }

            @Override public void onMessage(WebSocket socket, ByteString bytes) {
                socket.cancel();
            }

            @Override public void onClosing(WebSocket socket, int code, String reason) {
                deliver(socket, "failed", true);
            }

            @Override public void onFailure(WebSocket socket, Throwable error, Response response) {
                String reason = error instanceof SSLHandshakeException || error instanceof SSLPeerUnverifiedException
                        ? "certificate" : "failed";
                if (certificate != null && certificate.challenge != null) reason = certificate.challenge;
                deliver(socket, reason, true);
            }
        });
    }

    // Restricted to this connection's literal private IPv4 endpoint. OkHttp's
    // normal hostname verifier still runs after this trust manager succeeds.
    private static final class LanCertificate implements X509TrustManager {
        private final String host;
        private final String expected;
        private volatile String challenge;

        LanCertificate(String host, String expected) {
            this.host = host;
            this.expected = expected;
        }

        @Override public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            if (chain == null || chain.length != 1) throw new CertificateException();
            X509Certificate leaf = chain[0];
            leaf.checkValidity();
            Collection<List<?>> names = leaf.getSubjectAlternativeNames();
            if (names == null || names.stream().noneMatch(name -> Integer.valueOf(7).equals(name.get(0))
                    && host.equals(name.get(1)))) throw new CertificateException();
            List<String> usage = leaf.getExtendedKeyUsage();
            if (leaf.getBasicConstraints() != -1 || (usage != null && !usage.contains("1.3.6.1.5.5.7.3.1"))) {
                throw new CertificateException();
            }
            try {
                leaf.verify(leaf.getPublicKey());
                byte[] hash = MessageDigest.getInstance("SHA-256").digest(leaf.getEncoded());
                String actual = ByteString.of(hash).hex().toUpperCase(Locale.ROOT);
                if (!actual.equals(expected)) {
                    challenge = "pin:" + actual;
                    throw new CertificateException();
                }
            } catch (GeneralSecurityException error) {
                throw new CertificateException(error);
            }
        }

        @Override public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            throw new CertificateException();
        }

        @Override public X509Certificate[] getAcceptedIssuers() {
            return new X509Certificate[0];
        }
    }
}
