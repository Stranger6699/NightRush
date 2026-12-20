package com.nightrush.game;

import android.os.Handler;
import android.os.Looper;

import androidx.webkit.JavaScriptReplyProxy;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** The WebView can request a short search, never supply a destination or UDP payload. */
final class LanDiscovery {
    static final int PORT = 8789;
    static final String ID = "[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}";
    static final String QUERY = "NightRush/1 find ";
    static final String REPLY = "NightRush/1 server ";
    private static final int MAX_BYTES = 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile String activeId;

    void command(String raw, JavaScriptReplyProxy reply) {
        if (raw == null || raw.length() > 256) return;
        try {
            JSONObject message = new JSONObject(raw);
            String id = message.getString("id");
            if (!id.matches(ID)) return;
            String action = message.getString("action");
            if ("cancel".equals(action) && id.equals(activeId)) activeId = null;
            if (!"discover".equals(action)) return;
            String tag = message.getString("tag");
            if (!tag.matches("[a-f0-9]{64}")) return;
            activeId = id;
            worker.execute(() -> {
                if (!id.equals(activeId)) return;
                String result;
                try {
                    result = search(id, tag).toString();
                } catch (IOException | JSONException | RuntimeException error) {
                    result = "failed";
                }
                String response = id + ":" + result;
                ui.post(() -> {
                    if (!id.equals(activeId)) return;
                    activeId = null;
                    reply.postMessage(response);
                });
            });
        } catch (JSONException ignored) {
            // Ignore malformed bridge calls.
        }
    }

    void close() {
        activeId = null;
        worker.shutdownNow();
    }

    // Keep mobile data and VPNs out of both the host selection and broadcast list.
    static List<InterfaceAddress> addresses() throws IOException {
        List<InterfaceAddress> addresses = new ArrayList<>();
        Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
        while (interfaces != null && interfaces.hasMoreElements()) {
            NetworkInterface network = interfaces.nextElement();
            String name = network.getName();
            if (!name.matches("((ap_)?br[-_])?(wlan|swlan|wifi|ap|softap|eth|en|rndis)[0-9]+")
                    || !network.isUp()) continue;
            for (InterfaceAddress address : network.getInterfaceAddresses()) {
                InetAddress target = address.getBroadcast();
                if (address.getAddress().isSiteLocalAddress() && target != null && target.isSiteLocalAddress()) {
                    if (name.startsWith("eth") || name.startsWith("en")) addresses.add(address);
                    else addresses.add(0, address);
                }
            }
        }
        if (addresses.isEmpty()) throw new IOException("No LAN broadcast address");
        return addresses;
    }

    private JSONArray search(String id, String tag) throws IOException, JSONException {
        List<InterfaceAddress> networks = addresses();
        byte[] query = (QUERY + id + " " + tag).getBytes(StandardCharsets.UTF_8);
        String prefix = REPLY + id + " ";
        JSONArray replies = new JSONArray();
        boolean sent = false;
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.setBroadcast(true);
            socket.setSoTimeout(100); // Bound cancellation latency on Android's blocking socket.
            byte[] buffer = new byte[MAX_BYTES + 1];
            DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
            for (int attempt = 0; attempt < 2 && id.equals(activeId); attempt++) {
                for (InterfaceAddress network : networks) {
                    try {
                        socket.send(new DatagramPacket(query, query.length, network.getBroadcast(), PORT));
                        sent = true;
                    } catch (IOException ignored) {
                        // One unavailable interface should not hide the others.
                    }
                }
                long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(600);
                while (id.equals(activeId) && System.nanoTime() < deadline) {
                    packet.setLength(buffer.length);
                    try {
                        socket.receive(packet);
                    } catch (SocketTimeoutException timeout) {
                        continue;
                    }
                    InetAddress source = packet.getAddress();
                    if (packet.getLength() > MAX_BYTES || !(source instanceof Inet4Address)
                            || !source.isSiteLocalAddress()) continue;
                    String text = new String(buffer, 0, packet.getLength(), StandardCharsets.UTF_8);
                    if (!text.startsWith(prefix)) continue;
                    replies.put(new JSONObject().put("host", source.getHostAddress())
                            .put("data", text.substring(prefix.length())));
                    if (replies.length() == 32) return replies;
                }
            }
        }
        if (!sent) throw new IOException("Unable to send discovery request");
        return replies;
    }
}
