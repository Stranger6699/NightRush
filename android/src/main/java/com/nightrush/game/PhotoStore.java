package com.nightrush.game;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore.Images.Media;
import android.util.Base64;
import android.util.Log;

import java.io.IOException;
import java.io.OutputStream;

final class PhotoStore {
    static final String PREFIX = "data:image/png;base64,";

    // Publish the image only after it is written. No access to existing photos is needed.
    static boolean save(ContentResolver resolver, String data) {
        Uri photo = null;
        try {
            if (data.length() > 24 * 1024 * 1024 || !data.startsWith(PREFIX + "iVBORw0KGgo")) return false;
            byte[] png = Base64.decode(data.substring(PREFIX.length()), Base64.DEFAULT);
            ContentValues values = new ContentValues();
            values.put(Media.DISPLAY_NAME, "NightRush-" + System.currentTimeMillis() + ".png");
            values.put(Media.MIME_TYPE, "image/png");
            values.put(Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/NightRush");
            values.put(Media.IS_PENDING, 1);
            photo = resolver.insert(Media.EXTERNAL_CONTENT_URI, values);
            if (photo == null) return false;
            try (OutputStream stream = resolver.openOutputStream(photo)) {
                if (stream == null) throw new IOException("No output stream");
                stream.write(png);
            }
            values.clear();
            values.put(Media.IS_PENDING, 0);
            if (resolver.update(photo, values, null, null) != 1) throw new IOException("Image unavailable");
            return true;
        } catch (IOException | RuntimeException error) {
            Log.w("NightRush", "Could not save photo", error);
            if (photo != null) {
                try {
                    resolver.delete(photo, null, null);
                } catch (RuntimeException cleanup) {
                    Log.w("NightRush", "Could not remove pending photo", cleanup);
                }
            }
            return false;
        }
    }
}
