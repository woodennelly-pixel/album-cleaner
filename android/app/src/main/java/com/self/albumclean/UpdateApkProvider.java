package com.self.albumclean;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Serves only the app's own verified update APK to the system package installer.
 * The provider is not exported; access is granted per-Intent.
 */
public class UpdateApkProvider extends ContentProvider {
    static final String AUTHORITY = "com.self.albumclean.update";
    static final String APK_NAME = "yuying-update.apk";
    private static final String MIME_APK = "application/vnd.android.package-archive";

    static Uri apkUri() {
        return Uri.parse("content://" + AUTHORITY + "/" + APK_NAME);
    }

    static File apkFile(Context context) {
        return new File(new File(context.getFilesDir(), "updates"), APK_NAME);
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (uri == null || !APK_NAME.equals(uri.getLastPathSegment()) || !"r".equals(mode)) {
            throw new FileNotFoundException("update apk not available");
        }
        Context ctx = getContext();
        if (ctx == null) throw new FileNotFoundException("context unavailable");
        File file = apkFile(ctx);
        if (!file.isFile() || file.length() <= 0) throw new FileNotFoundException("update apk missing");
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        Context ctx = getContext();
        if (ctx == null || uri == null || !APK_NAME.equals(uri.getLastPathSegment())) return null;
        File file = apkFile(ctx);
        if (!file.isFile() || file.length() <= 0) return null;
        String[] cols = (projection == null || projection.length == 0)
                ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}
                : projection;
        MatrixCursor cursor = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            String col = cols[i];
            if (OpenableColumns.DISPLAY_NAME.equals(col)) row[i] = APK_NAME;
            else if (OpenableColumns.SIZE.equals(col)) row[i] = file.length();
            else row[i] = null;
        }
        cursor.addRow(row);
        return cursor;
    }

    @Override
    public String getType(Uri uri) {
        return MIME_APK;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
