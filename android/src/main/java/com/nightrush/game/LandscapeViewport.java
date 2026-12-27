package com.nightrush.game;

import android.content.Context;
import android.graphics.Insets;
import android.os.Build;
import android.view.DisplayCutout;
import android.view.OrientationEventListener;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;

/** Keep the WebView and its touch coordinates in landscape even if the host ignores sensorLandscape. */
final class LandscapeViewport extends FrameLayout {
    // Stay above the UI's 27:25 breakpoint even after rounding to whole CSS pixels.
    private static final float MIN_ASPECT = 1.09f;
    private final OrientationEventListener sensor;
    private boolean sideways;
    private int turn = 90;

    LandscapeViewport(Context context) {
        super(context);
        sensor = new OrientationEventListener(context) {
            @Override public void onOrientationChanged(int degrees) {
                if (degrees == ORIENTATION_UNKNOWN || !sideways || !hasWindowFocus() || getDisplay() == null) return;
                // Account for tablets whose natural orientation is landscape. Keep the last
                // side while upright, flat or between grips so steering never flips mid-turn.
                int angle = (degrees + getDisplay().getRotation() * 90) % 360;
                if (angle >= 60 && angle <= 120) turn = -90;
                else if (angle >= 240 && angle <= 300) turn = 90;
                else return;
                View child = getChildAt(0);
                if (child != null) child.setRotation(turn);
            }
        };
    }

    private void updateSensor() {
        if (!sensor.canDetectOrientation()) return;
        if (sideways && hasWindowFocus()) sensor.enable();
        else sensor.disable();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        updateSensor();
    }

    @Override protected void onDetachedFromWindow() {
        sensor.disable();
        super.onDetachedFromWindow();
    }

    @Override public WindowInsets onApplyWindowInsets(WindowInsets insets) {
        // Apply physical insets before rotating or scaling. Older WebViews lack CSS safe areas.
        Insets safe;
        if (Build.VERSION.SDK_INT >= 30) {
            safe = insets.getInsets(WindowInsets.Type.displayCutout() | WindowInsets.Type.captionBar());
        } else {
            DisplayCutout cutout = insets.getDisplayCutout();
            safe = cutout == null ? Insets.NONE : Insets.of(cutout.getSafeInsetLeft(), cutout.getSafeInsetTop(),
                    cutout.getSafeInsetRight(), cutout.getSafeInsetBottom());
        }
        setPadding(safe.left, safe.top, safe.right, safe.bottom);
        return insets.inset(safe.left, safe.top, safe.right, safe.bottom);
    }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        int w = MeasureSpec.getSize(widthSpec);
        int h = MeasureSpec.getSize(heightSpec);
        if (sideways != (h > w)) {
            sideways = h > w;
            updateSensor();
        }
        int availableW = w - getPaddingLeft() - getPaddingRight();
        int availableH = h - getPaddingTop() - getPaddingBottom();
        int width = sideways ? availableH : availableW;
        int height = Math.min(sideways ? availableW : availableH, (int) (width / MIN_ASPECT));
        // System letterboxing can leave less than 200 dp for the entire HUD.
        float density = getResources().getDisplayMetrics().density;
        float scale = Math.min(1f, Math.min(width / (568f * density), height / (320f * density)));
        View game = getChildAt(0);
        if (game != null && scale > 0) {
            game.setRotation(sideways ? turn : 0);
            game.setScaleX(scale);
            game.setScaleY(scale);
            game.measure(MeasureSpec.makeMeasureSpec(Math.round(width / scale), MeasureSpec.EXACTLY),
                    MeasureSpec.makeMeasureSpec(Math.round(height / scale), MeasureSpec.EXACTLY));
        }
        setMeasuredDimension(w, h);
    }
}
