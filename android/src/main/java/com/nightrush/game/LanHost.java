package com.nightrush.game;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;

import androidx.webkit.JavaScriptReplyProxy;

import org.json.JSONException;
import org.json.JSONObject;

import java.net.BindException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLEngine;

import io.netty.bootstrap.Bootstrap;
import io.netty.bootstrap.ServerBootstrap;
import io.netty.buffer.Unpooled;
import io.netty.channel.Channel;
import io.netty.channel.ChannelFuture;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.ChannelInboundHandlerAdapter;
import io.netty.channel.ChannelInitializer;
import io.netty.channel.ChannelOption;
import io.netty.channel.SimpleChannelInboundHandler;
import io.netty.channel.group.ChannelGroup;
import io.netty.channel.group.DefaultChannelGroup;
import io.netty.channel.nio.NioEventLoopGroup;
import io.netty.channel.socket.DatagramPacket;
import io.netty.channel.socket.SocketChannel;
import io.netty.channel.socket.nio.NioDatagramChannel;
import io.netty.channel.socket.nio.NioServerSocketChannel;
import io.netty.handler.codec.http.HttpHeaderNames;
import io.netty.handler.codec.http.HttpMethod;
import io.netty.handler.codec.http.HttpObjectAggregator;
import io.netty.handler.codec.http.HttpRequest;
import io.netty.handler.codec.http.HttpServerCodec;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import io.netty.handler.codec.http.websocketx.WebSocketFrame;
import io.netty.handler.codec.http.websocketx.WebSocketFrameAggregator;
import io.netty.handler.codec.http.websocketx.WebSocketServerProtocolHandler;
import io.netty.handler.ssl.SslHandler;
import io.netty.handler.timeout.ReadTimeoutHandler;
import io.netty.util.ReferenceCountUtil;
import okhttp3.tls.HandshakeCertificates;
import okhttp3.tls.HeldCertificate;
import okio.ByteString;

/** Single, temporary LAN transport. The trusted WebView owns the lobby and all race rules. */
final class LanHost {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService lifecycle = Executors.newSingleThreadExecutor();
    private volatile Server active;

    void command(Context context, String raw, JavaScriptReplyProxy reply) {
        if (raw == null || raw.length() > 131072) return;
        try {
            JSONObject message = new JSONObject(raw);
            String id = message.getString("id");
            String action = message.getString("action");
            if ("start".equals(action)) {
                if (!id.matches(LanDiscovery.ID)) return;
                stop();
                Server server = new Server(id, reply);
                active = server;
                lifecycle.execute(() -> server.start(context, message));
            } else if (active != null && id.equals(active.id)) {
                if ("stop".equals(action)) stop();
                else if ("send".equals(action)) {
                    Channel peer = active.peers.get(message.getString("peer"));
                    if (peer == null) return;
                    if (!(message.opt("data") instanceof String text)
                            || text.getBytes(StandardCharsets.UTF_8).length > 65536) {
                        peer.close();
                        return;
                    }
                    // Leave headroom for snapshots and control messages on a slow guest's socket.
                    if (peer.bytesBeforeUnwritable() <= 32768
                            && "voice".equals(new JSONObject(text).optString("type"))) return;
                    if (!peer.isWritable()) peer.close();
                    else peer.writeAndFlush(new TextWebSocketFrame(text));
                }
            }
        } catch (JSONException ignored) {
            // Ignore malformed bridge calls.
        }
    }

    private void stop() {
        Server old = active;
        active = null;
        if (old != null) lifecycle.execute(old::stop);
    }

    void close() {
        stop();
        lifecycle.shutdown();
    }

    private static JSONObject json(Object... pairs) {
        Map<String, Object> fields = new HashMap<>();
        for (int i = 0; i < pairs.length; i += 2) fields.put((String) pairs[i], pairs[i + 1]);
        return new JSONObject(fields);
    }

    // All counters run on a single Netty event loop.
    private static final class Limit {
        private long until;
        private int count;

        boolean allow(int perSecond) {
            long now = System.nanoTime();
            if (now >= until) {
                until = now + TimeUnit.SECONDS.toNanos(1);
                count = 0;
            }
            return ++count <= perSecond;
        }
    }

    private final class Server {
        private final String id;
        private final JavaScriptReplyProxy reply;
        private final Map<String, Channel> peers = new ConcurrentHashMap<>();
        private final Limit connections = new Limit();
        private NioEventLoopGroup loop;
        private ChannelGroup sockets;
        private WifiManager.MulticastLock wifi;
        private InterfaceAddress network;

        Server(String id, JavaScriptReplyProxy reply) {
            this.id = id;
            this.reply = reply;
        }

        void event(JSONObject data) {
            String text = id + ":" + data;
            ui.post(() -> {
                if (active != this) return;
                if ("failed".equals(data.optString("type"))) LanHost.this.stop();
                reply.postMessage(text);
            });
        }

        void start(Context context, JSONObject message) {
            if (active != this) return;
            try {
                int protocol = message.getInt("protocol");
                String rules = message.getString("rules");
                String code = message.getString("code");
                if (protocol < 1 || !rules.matches("[A-Za-z0-9._-]{1,64}") || !code.matches("[0-9]{6}")) {
                    throw new IllegalArgumentException();
                }

                network = LanDiscovery.addresses().get(0);
                String host = network.getAddress().getHostAddress();
                long now = System.currentTimeMillis();
                HeldCertificate certificate = new HeldCertificate.Builder().commonName(host)
                        .addSubjectAlternativeName(host).validityInterval(now - 300000, now + 86400000).build();
                String pin = ByteString.of(certificate.certificate().getEncoded()).sha256().hex()
                        .toUpperCase(Locale.ROOT);
                SSLContext tls = new HandshakeCertificates.Builder().heldCertificate(certificate).build().sslContext();
                if (active != this) return;
                loop = new NioEventLoopGroup(1);
                sockets = new DefaultChannelGroup(loop.next(), true);
                ServerBootstrap server = new ServerBootstrap().group(loop).channel(NioServerSocketChannel.class)
                        .childOption(ChannelOption.TCP_NODELAY, true)
                        .childHandler(new ChannelInitializer<SocketChannel>() {
                            @Override protected void initChannel(SocketChannel socket) {
                                accept(socket, tls);
                            }
                        });
                ChannelFuture bound = server.bind(network.getAddress(), 8787).await();
                if (bound.cause() instanceof BindException) bound = server.bind(network.getAddress(), 0).await();
                Channel listener = bound.sync().channel();
                sockets.add(listener);
                listener.closeFuture().addListener(done -> event(json("type", "failed")));
                int port = ((InetSocketAddress) listener.localAddress()).getPort();
                boolean discoverable = advertise(context, protocol, rules, port, pin, code);
                event(json("type", "ready", "url", "wss://" + host + ":" + port + "/ws",
                        "pin", pin, "discoverable", discoverable));
            } catch (Exception | LinkageError error) {
                event(json("type", "failed"));
            }
        }

        void stop() {
            if (sockets != null) sockets.close().awaitUninterruptibly(1, TimeUnit.SECONDS);
            if (loop != null) loop.shutdownGracefully(0, 1, TimeUnit.SECONDS);
            if (wifi != null && wifi.isHeld()) wifi.release();
        }

        boolean local(InetAddress source) {
            if (!(source instanceof Inet4Address) || !source.isSiteLocalAddress()) return false;
            int host = ByteBuffer.wrap(network.getAddress().getAddress()).getInt();
            int peer = ByteBuffer.wrap(source.getAddress()).getInt();
            return ((host ^ peer) >>> (32 - network.getNetworkPrefixLength())) == 0;
        }

        boolean advertise(Context context, int protocol, String rules, int port, String pin, String code)
                throws InterruptedException, GeneralSecurityException {
            Mac hmac = Mac.getInstance("HmacSHA256");
            hmac.init(new SecretKeySpec(code.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            // Listen for broadcasts on the wildcard socket. Send from the TLS listener's
            // exact address even when two local interfaces share the same IPv4 subnet.
            ChannelFuture sender = new Bootstrap().group(loop).channel(NioDatagramChannel.class)
                    .option(ChannelOption.AUTO_READ, false).handler(new ChannelInboundHandlerAdapter())
                    .bind(network.getAddress(), 0).await();
            if (!sender.isSuccess()) return false;
            sockets.add(sender.channel());
            ChannelFuture bound = new Bootstrap().group(loop).channel(NioDatagramChannel.class)
                    .handler(new SimpleChannelInboundHandler<DatagramPacket>() {
                        final Pattern id = Pattern.compile(LanDiscovery.ID);
                        final Limit queries = new Limit();

                        @Override protected void channelRead0(ChannelHandlerContext ctx, DatagramPacket packet) {
                            if (active != Server.this || !local(packet.sender().getAddress())
                                    || packet.sender().getPort() < 1024
                                    || packet.content().readableBytes() != LanDiscovery.QUERY.length() + 36 + 1 + 64) return;
                            String request = packet.content().toString(StandardCharsets.US_ASCII);
                            int separator = LanDiscovery.QUERY.length() + 36;
                            String nonce = request.substring(LanDiscovery.QUERY.length(), separator);
                            if (!request.startsWith(LanDiscovery.QUERY) || request.charAt(separator) != ' '
                                    || !id.matcher(nonce).matches() || !queries.allow(20)) return;
                            String prompt = LanDiscovery.QUERY + nonce + " ";
                            String tag = ByteString.encodeUtf8(prompt + code).sha256().hex();
                            if (!request.equals(prompt + tag)) return;
                            String challenge = "NightRush/1 room " + nonce + " " + port + " " + pin;
                            String proof = ByteString.of(hmac.doFinal(challenge.getBytes(StandardCharsets.UTF_8))).hex();
                            JSONObject info = json("protocol", protocol, "rules", rules, "port", port,
                                    "pin", pin, "proof", proof);
                            String response = LanDiscovery.REPLY + nonce + " " + info;
                            sender.channel().writeAndFlush(new DatagramPacket(
                                    Unpooled.copiedBuffer(response, StandardCharsets.UTF_8), packet.sender()));
                        }
                    }).bind(LanDiscovery.PORT).await();
            if (!bound.isSuccess()) {
                sender.channel().close();
                return false;
            }
            sockets.add(bound.channel());
            // Some radios filter LAN broadcasts while the device is saving power.
            try {
                WifiManager manager = context.getSystemService(WifiManager.class);
                if (manager != null) {
                    wifi = manager.createMulticastLock("NightRush:LAN");
                    wifi.acquire();
                }
            } catch (SecurityException ignored) {
                // Ethernet and many Wi-Fi networks will still receive the broadcasts.
            }
            return true;
        }

        void accept(SocketChannel socket, SSLContext tls) {
            InetAddress remote = socket.remoteAddress().getAddress();
            if (active != this || !local(remote) || sockets.size() >= 12 || !connections.allow(12)) {
                socket.close();
                return;
            }
            sockets.add(socket);
            SSLEngine engine = tls.createSSLEngine();
            engine.setUseClientMode(false);
            engine.setEnabledProtocols(new String[]{"TLSv1.3", "TLSv1.2"});
            Peer peer = new Peer(remote.getHostAddress());
            socket.eventLoop().schedule(() -> {
                if (!peer.open) socket.close();
            }, 5, TimeUnit.SECONDS);
            // The lobby enforces idle timeouts. Let a busy WebView use the
            // entire 90 s Shattered Space preload window before this fallback.
            socket.pipeline().addLast(new SslHandler(engine), new ReadTimeoutHandler(105),
                    new HttpServerCodec(2048, 8192, 4096), new HttpObjectAggregator(4096),
                    new ChannelInboundHandlerAdapter() {
                        @Override public void channelRead(ChannelHandlerContext ctx, Object data) {
                            if (data instanceof HttpRequest request && (!request.decoderResult().isSuccess()
                                    || !HttpMethod.GET.equals(request.method()) || !"/ws".equals(request.uri())
                                    || request.headers().contains(HttpHeaderNames.ORIGIN)
                                    || !"13".equals(request.headers().get(HttpHeaderNames.SEC_WEBSOCKET_VERSION)))) {
                                ReferenceCountUtil.release(data);
                                ctx.close();
                            } else ctx.fireChannelRead(data);
                        }
                    }, new WebSocketServerProtocolHandler("/ws", null, false, 4096),
                    new WebSocketFrameAggregator(4096), peer);
        }

        private final class Peer extends SimpleChannelInboundHandler<WebSocketFrame> {
            private final String host;
            private final Limit messages = new Limit();
            private boolean open;
            private String key;

            Peer(String host) {
                this.host = host;
            }

            @Override public void userEventTriggered(ChannelHandlerContext ctx, Object value) {
                if (value instanceof WebSocketServerProtocolHandler.HandshakeComplete) {
                    open = true;
                    key = ctx.channel().id().asLongText();
                    peers.put(key, ctx.channel());
                    event(json("type", "open", "peer", key, "host", host));
                } else ctx.fireUserEventTriggered(value);
            }

            @Override protected void channelRead0(ChannelHandlerContext ctx, WebSocketFrame frame) {
                if (!open || !(frame instanceof TextWebSocketFrame text) || !messages.allow(150)) ctx.close();
                else event(json("type", "message", "peer", key, "data", text.text()));
            }

            @Override public void channelInactive(ChannelHandlerContext ctx) {
                if (open) {
                    peers.remove(key);
                    event(json("type", "close", "peer", key));
                }
            }

            @Override public void exceptionCaught(ChannelHandlerContext ctx, Throwable error) {
                ctx.close();
            }
        }
    }
}
