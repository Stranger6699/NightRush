package com.nightrush.game;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://" + WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String ENTRY = ORIGIN + "/assets/index.html";
    private static final int REQUEST_MICROPHONE = 1;
    private final ExecutorService photos = Executors.newSingleThreadExecutor();
    private final RaceSocket race = new RaceSocket();
    private final LanDiscovery lan = new LanDiscovery();
    private final LanHost host = new LanHost();
    private WebView game;
    private PermissionRequest microphone;
    private boolean requestingMicrophone;
    private boolean resumed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        PackageInfo provider = WebView.getCurrentWebViewPackage();
        if (provider == null || majorVersion(provider.versionName) < 105) {
            showWebViewHelp();
            return;
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        game = new WebView(this);
        game.setBackgroundColor(getColor(R.color.background));
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = game.getSettings();
        // Only the bundled game can run. External navigation, file access and networking are blocked.
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        game.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (requestingMicrophone || microphone != null || !canRequestMicrophone(request)) {
                    request.deny();
                    return;
                }
                microphone = request;
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    grantMicrophoneWhenActive();
                    return;
                }
                requestingMicrophone = true;
                try {
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_MICROPHONE);
                } catch (SecurityException | IllegalStateException denied) {
                    requestingMicrophone = false;
                    finishMicrophoneRequest(false);
                }
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                // The OS dialog can outlive its WebView request. Do not reuse its result.
                if (microphone == request) microphone = null;
            }
        });
        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !ENTRY.equals(request.getUrl().toString());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse response = loader.shouldInterceptRequest(request.getUrl());
                return response != null ? response : new WebResourceResponse("text/plain", "UTF-8", null);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                destroyGame();
                new AlertDialog.Builder(MainActivity.this).setTitle(R.string.game_interrupted)
                        .setMessage(R.string.reload_message)
                        .setPositiveButton(R.string.reload, (dialog, id) -> recreate())
                        .setNegativeButton(R.string.quit, (dialog, id) -> finish())
                        .setOnCancelListener(dialog -> finish()).show();
                return true;
            }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(game, "nightHost", Collections.singleton(ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (mainFrame && view == game && ENTRY.equals(view.getUrl())) {
                            host.command(getApplicationContext(), message.getData(), reply);
                        }
                    });
            WebViewCompat.addWebMessageListener(game, "nightLan", Collections.singleton(ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (mainFrame && view == game && ENTRY.equals(view.getUrl())) {
                            lan.command(message.getData(), reply);
                        }
                    });
            WebViewCompat.addWebMessageListener(game, "nightRace", Collections.singleton(ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (mainFrame && view == game && ENTRY.equals(view.getUrl())) {
                            race.command(message.getData(), reply);
                        }
                    });
            WebViewCompat.addWebMessageListener(game, "nightAndroid", Collections.singleton(ORIGIN),
                    (view, message, origin, mainFrame, reply) -> {
                        if (!mainFrame || view != game) return;
                        String data = message.getData();
                        if ("quit".equals(data)) {
                            finish();
                        } else if (data != null && data.startsWith(PhotoStore.PREFIX)) {
                            photos.execute(() -> {
                                boolean saved = PhotoStore.save(getContentResolver(), data);
                                runOnUiThread(() -> {
                                    if (game == view) reply.postMessage(saved ? "saved" : "failed");
                                });
                            });
                        }
                    });
        } else {
            destroyGame();
            showWebViewHelp();
            return;
        }

        LandscapeViewport viewport = new LandscapeViewport(this);
        viewport.addView(game, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        setContentView(viewport);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::gameBack);
        }
        game.loadUrl(ENTRY);
    }

    private boolean canRequestMicrophone(PermissionRequest request) {
        String origin = String.valueOf(request.getOrigin());
        String[] resources = request.getResources();
        return resumed && !isFinishing() && !isDestroyed() && game != null && ENTRY.equals(game.getUrl())
                && (ORIGIN.equals(origin) || (ORIGIN + "/").equals(origin))
                && resources.length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]);
    }

    private void finishMicrophoneRequest(boolean granted) {
        PermissionRequest request = microphone;
        if (request == null) return;
        microphone = null;
        if (granted && canRequestMicrophone(request)
                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else {
            request.deny();
        }
    }

    private void grantMicrophoneWhenActive() {
        if (resumed && hasWindowFocus() && !requestingMicrophone) finishMicrophoneRequest(true);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != REQUEST_MICROPHONE || !requestingMicrophone) return;
        requestingMicrophone = false;
        boolean granted = permissions.length == 1 && Manifest.permission.RECORD_AUDIO.equals(permissions[0])
                && results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED;
        // Android can deliver a successful result before the activity returns to the foreground.
        if (granted) grantMicrophoneWhenActive();
        else finishMicrophoneRequest(false);
    }

    private void showWebViewHelp() {
        new AlertDialog.Builder(this).setTitle(R.string.update_required)
                .setMessage(R.string.update_message)
                .setPositiveButton(R.string.quit, (dialog, id) -> finish())
                .setOnCancelListener(dialog -> finish()).show();
    }

    private static int majorVersion(String version) {
        if (version == null) return 0;
        try {
            return Integer.parseInt(version.split("\\.", 2)[0]);
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused || game == null) return;
        grantMicrophoneWhenActive();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    // Android 10–12 fallback. Android 13+ registers OnBackInvokedDispatcher in onCreate.
    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        gameBack();
    }

    private void gameBack() {
        if (game == null) {
            finish();
            return;
        }
        game.evaluateJavascript("dispatchEvent(new Event('night-back',{cancelable:true}))", result -> {
            if (!"false".equals(result)) finish();
        });
    }

    @Override
    protected void onPause() {
        resumed = false;
        if (game != null) {
            if (!requestingMicrophone) game.evaluateJavascript("dispatchEvent(new Event('night-pause'))", null);
            game.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (game != null) {
            game.onResume();
            game.evaluateJavascript("dispatchEvent(new Event('night-resume'))", result -> grantMicrophoneWhenActive());
        }
    }

    @Override
    protected void onStop() {
        // A permission prompt may pause us. Actually leaving the game must cancel pending capture.
        finishMicrophoneRequest(false);
        if (game != null) game.evaluateJavascript("dispatchEvent(new Event('night-stop'))", null);
        super.onStop();
    }

    private void destroyGame() {
        finishMicrophoneRequest(false);
        host.close();
        lan.close();
        race.close();
        if (game == null) return;
        if (game.getParent() instanceof ViewGroup parent) parent.removeView(game);
        game.destroy();
        game = null;
    }

    @Override
    protected void onDestroy() {
        destroyGame();
        photos.shutdown();
        super.onDestroy();
    }
}
