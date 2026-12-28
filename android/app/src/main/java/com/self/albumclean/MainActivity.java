package com.self.albumclean;

import android.Manifest;
import android.app.Activity;
import android.app.Dialog;
import android.app.PendingIntent;
import android.content.ContentUris;
import android.content.ContentValues;
 import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ActivityInfo;
import android.content.DialogInterface;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.graphics.drawable.ColorDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
 import android.os.VibrationEffect;
 import android.os.Vibrator;
 import android.os.VibratorManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.media.MediaMetadataRetriever;
import android.util.Log;
import android.util.LruCache;
import android.util.Size;
import android.view.View;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.MediaController;
import android.widget.Toast;
import android.widget.VideoView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class MainActivity extends Activity {
    private static final String TAG = "AlbumClean";
    private static final int REQ_PERM = 1001;
    private static final int REQ_TRASH = 1002;
    private static final int REQ_MOVE = 1003;

    private WebView webView;
    private Dialog videoDialog;
    private LruCache<String, byte[]> thumbCache;
    private Boolean darkPref = null;
    private final Map<Long, Integer> idToType = new ConcurrentHashMap<>();
    private final Map<Long, String> idToMime = new ConcurrentHashMap<>();
    private volatile String pendingTrashIds = null;
    private volatile String pendingMoveIds = null;
    private volatile String pendingAlbum = null;
    private volatile boolean backIntercept = false;
    private final Object scanLock = new Object();
    private volatile boolean scanRunning = false;
    private volatile boolean scanCancel = false;

    private static class Asset {
        long id; // composite: (rawId << 1) | (video ? 1 : 0)
        int type; // 1 image, 3 video
        String name = "";
        String bucket = "";
        String path = "";
        String mime = "";
        int w;
        int h;
        long size;
        long date;
        long durationMs;
        boolean screenshot;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        int cacheKb = (int) Math.min(32L * 1024L, Math.max(4096L, Runtime.getRuntime().maxMemory() / 1024L / 8L));
        thumbCache = new LruCache<String, byte[]>(cacheKb) {
            @Override protected int sizeOf(String key, byte[] value) { return value.length; }
        };

        webView = new WebView(this);
        applySystemBars();
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        WebView.setWebContentsDebuggingEnabled(true);

        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.addJavascriptInterface(new Bridge(), "bridge");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                Log.d(TAG, "JS: " + cm.message() + " @" + cm.lineNumber());
                return true;
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    if (request != null && request.getUrl() != null) {
                        return handleRequest(request.getUrl());
                    }
                } catch (Throwable t) {
                    Log.w(TAG, "intercept error", t);
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
        });

        setContentView(webView);
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    // ---------- system bars / theme ----------

    private boolean isNightMode() {
        if (darkPref != null) return darkPref;
        int mask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mask == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applySystemBars() {
        boolean dark = isNightMode();
        Window w = getWindow();
        int status = dark ? 0xFF0D1219 : 0xFFEEF5FF;
        int nav = dark ? 0xFF0F141B : 0xFFFFFFFF;
        try { w.setStatusBarColor(status); } catch (Throwable ignored) {}
        try { w.setNavigationBarColor(nav); } catch (Throwable ignored) {}
        if (webView != null) webView.setBackgroundColor(dark ? 0xFF0D1219 : 0xFFF7FAFE);
        try {
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                int flags = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(dark ? 0 : flags, flags);
            }
        } catch (Throwable ignored) {}
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        darkPref = null;
        applySystemBars();
        if (webView != null) {
            webView.post(new Runnable() {
                @Override public void run() {
                    webView.evaluateJavascript("window.onSystemTheme && window.onSystemTheme()", null);
                }
            });
        }
    }

    // ---------- thumbnails ----------

    private WebResourceResponse handleRequest(Uri uri) {
        try {
            if (uri == null) return null;
            if (!"thumb.local".equals(uri.getHost())) return null;
            List<String> segs = uri.getPathSegments();
            if (segs == null || segs.size() < 2) return notFound();
            long uid = Long.parseLong(segs.get(1));
            long rawId = uid >> 1;
            int size = 640;
            String sizeStr = uri.getQueryParameter("s");
            if (sizeStr != null) {
                try { size = Integer.parseInt(sizeStr); } catch (Throwable ignored) {}
            }
            size = Math.max(64, Math.min(size, 2560));

            String key = uid + ":" + size;
            byte[] cached = thumbCache.get(key);
            if (cached != null) return imageResponse(cached);

            Uri contentUri;
            if ((uid & 1L) == 1L) {
                contentUri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, rawId);
            } else {
                contentUri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, rawId);
            }
            Bitmap bm = loadThumbnailBitmap(uid, contentUri, size);
            if (bm == null) return notFound();
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bm.compress(Bitmap.CompressFormat.JPEG, size >= 900 ? 90 : 86, bos);
            try { bm.recycle(); } catch (Throwable ignored) {}
            byte[] bytes = bos.toByteArray();
            if (bytes.length <= 4 * 1024 * 1024) thumbCache.put(key, bytes);
            return imageResponse(bytes);
        } catch (Throwable t) {
            Log.w(TAG, "thumb error " + t);
            return notFound();
        }
    }

    private WebResourceResponse imageResponse(byte[] bytes) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "public, max-age=86400");
        headers.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse("image/jpeg", null, 200, "OK", headers,
                new ByteArrayInputStream(bytes));
    }

    private Bitmap loadThumbnailBitmap(long uid, Uri contentUri, int size) throws Exception {
        if ((uid & 1L) == 1L) {
            if (size >= 600) {
                try {
                    Bitmap frame = loadVideoFrame(contentUri, size);
                    if (frame != null) return toSoftware(frame);
                } catch (Throwable t) {
                    Log.w(TAG, "video frame failed " + uid + ": " + t);
                }
            }
            Bitmap bm = getContentResolver().loadThumbnail(contentUri, new Size(size, size), null);
            return toSoftware(bm);
        }
        Bitmap bm = null;
        try {
            bm = decodeImage(contentUri, size);
        } catch (Throwable t) {
            Log.w(TAG, "image decode failed " + uid + ": " + t);
        }
        if (bm == null) {
            bm = getContentResolver().loadThumbnail(contentUri, new Size(size, size), null);
        }
        bm = toSoftware(bm);
        if (bm != null && bm.hasAlpha()) bm = flatten(bm);
        return bm;
    }

    private Bitmap decodeImage(Uri uri, final int size) throws Exception {
        ImageDecoder.Source source = ImageDecoder.createSource(getContentResolver(), uri);
        return ImageDecoder.decodeBitmap(source, new ImageDecoder.OnHeaderDecodedListener() {
            @Override public void onHeaderDecoded(ImageDecoder decoder, ImageDecoder.ImageInfo info, ImageDecoder.Source src) {
                Size s = info.getSize();
                int mw = s.getWidth(), mh = s.getHeight();
                int max = Math.max(mw, mh);
                if (max > size) {
                    float scale = (float) size / max;
                    decoder.setTargetSize(Math.max(1, Math.round(mw * scale)), Math.max(1, Math.round(mh * scale)));
                }
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                decoder.setMemorySizePolicy(ImageDecoder.MEMORY_POLICY_LOW_RAM);
            }
        });
    }

    private Bitmap flatten(Bitmap src) {
        try {
            int w = src.getWidth(), h = src.getHeight();
            Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(out);
            c.drawColor(Color.WHITE);
            c.drawBitmap(src, 0, 0, null);
            try { src.recycle(); } catch (Throwable ignored) {}
            return out;
        } catch (Throwable t) {
            return src;
        }
    }

    private Bitmap toSoftware(Bitmap bm) {
        if (bm == null) return null;
        try {
            if (bm.getConfig() == Bitmap.Config.HARDWARE) {
                Bitmap sw = bm.copy(Bitmap.Config.ARGB_8888, false);
                if (sw != null) {
                    try { bm.recycle(); } catch (Throwable ignored) {}
                    return sw;
                }
            }
        } catch (Throwable ignored) {}
        return bm;
    }

    private static int metaInt(String v) {
        if (v == null) return 0;
        try { return Integer.parseInt(v.trim()); } catch (Throwable ignored) { return 0; }
    }

    private Bitmap loadVideoFrame(Uri uri, int size) {
        MediaMetadataRetriever mmr = null;
        try {
            mmr = new MediaMetadataRetriever();
            mmr.setDataSource(MainActivity.this, uri);
            int vw = metaInt(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            int vh = metaInt(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            int rot = metaInt(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION));
            if (vw <= 0 || vh <= 0) return null;
            boolean swapped = rot == 90 || rot == 270;
            int logicalW = swapped ? vh : vw;
            int logicalH = swapped ? vw : vh;
            float sc = Math.min(1f, (float) size / Math.max(logicalW, logicalH));
            int tw = Math.max(1, Math.round(logicalW * sc));
            int th = Math.max(1, Math.round(logicalH * sc));
            Bitmap frame = null;
            try {
                frame = mmr.getScaledFrameAtTime(-1, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, tw, th);
            } catch (Throwable ignored) {}
            if (frame == null) {
                try { frame = mmr.getFrameAtTime(-1, MediaMetadataRetriever.OPTION_CLOSEST_SYNC); } catch (Throwable ignored) {}
                if (frame != null) frame = scaleDown(frame, size);
            }
            if (frame == null) return null;
            if (swapped) {
                boolean framePortrait = frame.getHeight() > frame.getWidth();
                boolean wantPortrait = logicalH > logicalW;
                if (framePortrait != wantPortrait) {
                    Matrix m = new Matrix();
                    m.postRotate(rot);
                    Bitmap r = Bitmap.createBitmap(frame, 0, 0, frame.getWidth(), frame.getHeight(), m, true);
                    if (r != frame) {
                        try { frame.recycle(); } catch (Throwable ignored) {}
                        frame = r;
                    }
                }
            }
            return frame;
        } catch (Throwable t) {
            Log.w(TAG, "loadVideoFrame failed: " + t);
            return null;
        } finally {
            if (mmr != null) {
                try { mmr.release(); } catch (Throwable ignored) {}
            }
        }
    }

    private Bitmap scaleDown(Bitmap src, int size) {
        int mw = Math.max(src.getWidth(), src.getHeight());
        if (mw <= size) return src;
        float sc = (float) size / mw;
        int tw = Math.max(1, Math.round(src.getWidth() * sc));
        int th = Math.max(1, Math.round(src.getHeight() * sc));
        Bitmap r = Bitmap.createScaledBitmap(src, tw, th, true);
        if (r != src) {
            try { src.recycle(); } catch (Throwable ignored) {}
        }
        return r;
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("image/jpeg", null, 404, "Not Found",
                new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    // ---------- permission ----------

    private String permissionState() {
        boolean img = checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED;
        boolean vid = checkSelfPermission(Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED;
        boolean vis = false;
        if (Build.VERSION.SDK_INT >= 34) {
            vis = checkSelfPermission(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) == PackageManager.PERMISSION_GRANTED;
        }
        if (img && vid) return "full";
        if (img || vid || vis) return "partial";
        return "none";
    }

    private void doRequestPermission() {
        if (Build.VERSION.SDK_INT >= 34) {
            requestPermissions(new String[]{
                    Manifest.permission.READ_MEDIA_IMAGES,
                    Manifest.permission.READ_MEDIA_VIDEO,
                    Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
            }, REQ_PERM);
        } else if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{
                    Manifest.permission.READ_MEDIA_IMAGES,
                    Manifest.permission.READ_MEDIA_VIDEO
            }, REQ_PERM);
        } else {
            requestPermissions(new String[]{
                    Manifest.permission.READ_EXTERNAL_STORAGE
            }, REQ_PERM);
        }
    }

    private void notifyPermission() {
        final String state = permissionState();
        final String js = "window.onPermission && window.onPermission(" + JSONObject.quote(state) + ")";
        webView.post(new Runnable() {
            @Override public void run() {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERM) {
            notifyPermission();
        }
    }

    // ---------- media query ----------

    private void queryImages(List<Asset> out) {
        Uri uri = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String[] proj = {
                MediaStore.Images.Media._ID,
                MediaStore.Images.Media.DISPLAY_NAME,
                MediaStore.Images.Media.WIDTH,
                MediaStore.Images.Media.HEIGHT,
                MediaStore.Images.Media.SIZE,
                MediaStore.Images.Media.DATE_TAKEN,
                MediaStore.Images.Media.DATE_ADDED,
                MediaStore.Images.Media.BUCKET_DISPLAY_NAME,
                MediaStore.Images.Media.RELATIVE_PATH,
                MediaStore.Images.Media.MIME_TYPE
        };
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, proj, null, null,
                    MediaStore.Images.Media.DATE_ADDED + " DESC");
            if (c == null) return;
            int iId = c.getColumnIndexOrThrow(MediaStore.Images.Media._ID);
            int iName = c.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME);
            int iW = c.getColumnIndexOrThrow(MediaStore.Images.Media.WIDTH);
            int iH = c.getColumnIndexOrThrow(MediaStore.Images.Media.HEIGHT);
            int iSize = c.getColumnIndexOrThrow(MediaStore.Images.Media.SIZE);
            int iTaken = c.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_TAKEN);
            int iAdded = c.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_ADDED);
            int iBucket = c.getColumnIndexOrThrow(MediaStore.Images.Media.BUCKET_DISPLAY_NAME);
            int iPath = c.getColumnIndexOrThrow(MediaStore.Images.Media.RELATIVE_PATH);
            int iMime = c.getColumnIndexOrThrow(MediaStore.Images.Media.MIME_TYPE);
            while (c.moveToNext()) {
                Asset a = new Asset();
                a.id = ((long) c.getInt(iId)) << 1;
                a.type = 1;
                String n = c.getString(iName);
                a.name = n == null ? "" : n;
                a.w = c.getInt(iW);
                a.h = c.getInt(iH);
                a.size = c.getLong(iSize);
                long dt = c.getLong(iTaken);
                long da = c.getLong(iAdded);
                a.date = dt > 0 ? dt : da * 1000L;
                String b = c.getString(iBucket);
                a.bucket = b == null ? "" : b;
                String p = c.getString(iPath);
                a.path = p == null ? "" : p;
                String m = c.getString(iMime);
                a.mime = m == null ? "image/*" : m;
                String low = (a.path + "/" + a.name).toLowerCase();
                a.screenshot = low.contains("screenshot") || low.contains("screen_shot")
                        || low.contains("screen-shot") || low.contains("截屏") || low.contains("截图");
                out.add(a);
            }
        } catch (Throwable t) {
            Log.w(TAG, "queryImages failed", t);
        } finally {
            if (c != null) {
                try { c.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private void queryVideos(List<Asset> out) {
        Uri uri = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        String[] proj = {
                MediaStore.Video.Media._ID,
                MediaStore.Video.Media.DISPLAY_NAME,
                MediaStore.Video.Media.WIDTH,
                MediaStore.Video.Media.HEIGHT,
                MediaStore.Video.Media.SIZE,
                MediaStore.Video.Media.DATE_TAKEN,
                MediaStore.Video.Media.DATE_ADDED,
                MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
                MediaStore.Video.Media.RELATIVE_PATH,
                MediaStore.Video.Media.MIME_TYPE,
                MediaStore.Video.Media.DURATION
        };
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, proj, null, null,
                    MediaStore.Video.Media.DATE_ADDED + " DESC");
            if (c == null) return;
            int iId = c.getColumnIndexOrThrow(MediaStore.Video.Media._ID);
            int iName = c.getColumnIndexOrThrow(MediaStore.Video.Media.DISPLAY_NAME);
            int iW = c.getColumnIndexOrThrow(MediaStore.Video.Media.WIDTH);
            int iH = c.getColumnIndexOrThrow(MediaStore.Video.Media.HEIGHT);
            int iSize = c.getColumnIndexOrThrow(MediaStore.Video.Media.SIZE);
            int iTaken = c.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_TAKEN);
            int iAdded = c.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_ADDED);
            int iBucket = c.getColumnIndexOrThrow(MediaStore.Video.Media.BUCKET_DISPLAY_NAME);
            int iPath = c.getColumnIndexOrThrow(MediaStore.Video.Media.RELATIVE_PATH);
            int iMime = c.getColumnIndexOrThrow(MediaStore.Video.Media.MIME_TYPE);
            int iDur = c.getColumnIndexOrThrow(MediaStore.Video.Media.DURATION);
            while (c.moveToNext()) {
                Asset a = new Asset();
                a.id = (((long) c.getInt(iId)) << 1) | 1L;
                a.type = 3;
                String n = c.getString(iName);
                a.name = n == null ? "" : n;
                a.w = c.getInt(iW);
                a.h = c.getInt(iH);
                a.size = c.getLong(iSize);
                long dt = c.getLong(iTaken);
                long da = c.getLong(iAdded);
                a.date = dt > 0 ? dt : da * 1000L;
                String b = c.getString(iBucket);
                a.bucket = b == null ? "" : b;
                String p = c.getString(iPath);
                a.path = p == null ? "" : p;
                String m = c.getString(iMime);
                a.mime = m == null ? "video/*" : m;
                a.durationMs = c.getLong(iDur);
                String low = (a.path + "/" + a.name).toLowerCase();
                a.screenshot = low.contains("screenshot") || low.contains("screen_shot")
                        || low.contains("screen-shot") || low.contains("截屏") || low.contains("截图");
                out.add(a);
            }
        } catch (Throwable t) {
            Log.w(TAG, "queryVideos failed", t);
        } finally {
            if (c != null) {
                try { c.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private String buildAssetsJson() {
        idToType.clear();
        idToMime.clear();
        if ("none".equals(permissionState())) return "[]";
        List<Asset> list = new ArrayList<>();
        queryImages(list);
        queryVideos(list);
        Collections.sort(list, (a, b) -> Long.compare(b.date, a.date));
        try {
            JSONArray arr = new JSONArray();
            for (Asset a : list) {
                JSONObject o = new JSONObject();
                o.put("id", a.id);
                o.put("t", a.type == 3 ? "v" : "i");
                o.put("n", a.name);
                o.put("w", a.w);
                o.put("h", a.h);
                o.put("s", a.size);
                o.put("d", a.date);
                o.put("du", a.durationMs / 1000.0);
                o.put("b", a.bucket);
                o.put("p", a.path);
                o.put("m", a.mime);
                o.put("sc", a.screenshot);
                arr.put(o);
                idToType.put(a.id, a.type);
                idToMime.put(a.id, a.mime);
            }
            return arr.toString();
        } catch (Throwable t) {
            Log.w(TAG, "buildAssetsJson failed", t);
            return "[]";
        }
    }

    // ---------- trash / move ----------

    private Uri uriFor(long uid) {
        long raw = uid >> 1;
        if ((uid & 1L) == 1L) {
            return ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, raw);
        }
        return ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, raw);
    }

    private void doTrash(final String idsJson) {
        try {
            JSONArray arr = new JSONArray(idsJson);
            final ArrayList<Uri> uris = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                Uri u = uriFor(arr.getLong(i));
                if (u != null) uris.add(u);
            }
            if (uris.isEmpty()) {
                notifyTrash(false, idsJson);
                return;
            }
            pendingTrashIds = idsJson;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        PendingIntent pi = MediaStore.createTrashRequest(getContentResolver(), uris, true);
                        startIntentSenderForResult(pi.getIntentSender(), REQ_TRASH, null, 0, 0, 0);
                    } catch (Throwable e) {
                        Log.e(TAG, "trash request failed", e);
                        pendingTrashIds = null;
                        notifyTrash(false, idsJson);
                    }
                }
            });
        } catch (Throwable e) {
            Log.e(TAG, "trash parse failed", e);
            notifyTrash(false, idsJson);
        }
    }

    private void notifyTrash(final boolean ok, final String idsJson) {
        final String js = "window.onTrashResult && window.onTrashResult(" + ok + "," + JSONObject.quote(idsJson == null ? "[]" : idsJson) + ")";
        webView.post(new Runnable() {
            @Override public void run() {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    private static String sanitizeAlbum(String album) {
        if (album == null) return "";
        String a = album.trim();
        a = a.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", " ");
        if (a.length() > 60) a = a.substring(0, 60);
        return a.trim();
    }

    private void doMove(final String idsJson, final String album) {
        try {
            JSONArray arr = new JSONArray(idsJson);
            final ArrayList<Uri> uris = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                Uri u = uriFor(arr.getLong(i));
                if (u != null) uris.add(u);
            }
            final String safe = sanitizeAlbum(album);
            if (uris.isEmpty() || safe.isEmpty()) {
                notifyMove(false, idsJson, album, 0);
                return;
            }
            pendingMoveIds = idsJson;
            pendingAlbum = safe;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        PendingIntent pi = MediaStore.createWriteRequest(getContentResolver(), uris);
                        startIntentSenderForResult(pi.getIntentSender(), REQ_MOVE, null, 0, 0, 0);
                    } catch (Throwable e) {
                        Log.e(TAG, "write request failed", e);
                        pendingMoveIds = null;
                        pendingAlbum = null;
                        notifyMove(false, idsJson, album, 0);
                    }
                }
            });
        } catch (Throwable e) {
            Log.e(TAG, "move parse failed", e);
            notifyMove(false, idsJson, album, 0);
        }
    }

    private int applyMove(String idsJson, String album) {
        int moved = 0;
        try {
            JSONArray arr = new JSONArray(idsJson);
            for (int i = 0; i < arr.length(); i++) {
                long id = arr.getLong(i);
                Uri uri = uriFor(id);
                int t = (id & 1L) == 1L ? 3 : 1;
                if (uri == null) continue;
                boolean video = t == 3;
                String target = (video ? "Movies/" : "Pictures/") + album + "/";
                try {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(
                            video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES), album);
                    if (!dir.exists()) {
                        boolean ok = dir.mkdirs();
                        Log.d(TAG, "mkdirs " + dir + " -> " + ok);
                    }
                } catch (Throwable ignored) {}
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, target);
                try {
                    int n = getContentResolver().update(uri, cv, null, null);
                    if (n > 0) moved++;
                } catch (Throwable e) {
                    Log.w(TAG, "move failed " + id, e);
                }
            }
        } catch (Throwable e) {
            Log.w(TAG, "applyMove failed", e);
        }
        return moved;
    }

    private void notifyMove(final boolean ok, final String idsJson, final String album, final int moved) {
        final String js = "window.onMoveResult && window.onMoveResult(" + ok + ","
                + JSONObject.quote(idsJson == null ? "[]" : idsJson) + ","
                + JSONObject.quote(album == null ? "" : album) + "," + moved + ")";
        webView.post(new Runnable() {
            @Override public void run() {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_TRASH) {
            final String ids = pendingTrashIds;
            pendingTrashIds = null;
            notifyTrash(resultCode == RESULT_OK, ids == null ? "[]" : ids);
        } else if (requestCode == REQ_MOVE) {
            final String ids = pendingMoveIds;
            final String album = pendingAlbum;
            pendingMoveIds = null;
            pendingAlbum = null;
            if (resultCode != RESULT_OK || ids == null || album == null) {
                notifyMove(false, ids == null ? "[]" : ids, album == null ? "" : album, 0);
            } else {
                new Thread(new Runnable() {
                    @Override public void run() {
                        int moved = applyMove(ids, album);
                        notifyMove(true, ids, album, moved);
                    }
                }).start();
            }
        }
    }

    // ---------- similar scan ----------

    private void startSimilarScan(final String idsJson, final boolean force) {
        synchronized (scanLock) {
            if (scanRunning) return;
            scanRunning = true;
            scanCancel = false;
        }
        Thread t = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    runSimilarScan(idsJson, force);
                } catch (Throwable e) {
                    Log.w(TAG, "similar scan failed", e);
                    notifySimilarDone("[]");
                } finally {
                    synchronized (scanLock) { scanRunning = false; }
                }
            }
        }, "SimilarScan");
        t.start();
    }

    private void runSimilarScan(String idsJson, boolean force) {
        JSONArray ids;
        try {
            ids = new JSONArray(idsJson == null ? "[]" : idsJson);
        } catch (Throwable e) {
            notifySimilarDone("[]");
            return;
        }
        int total = ids.length();
        File cacheFile = new File(getFilesDir(), "similar_hashes.json");
        JSONObject cache = new JSONObject();
        if (!force && cacheFile.exists()) {
            try {
                cache = new JSONObject(new String(Files.readAllBytes(cacheFile.toPath()), StandardCharsets.UTF_8));
            } catch (Throwable ignored) {}
        }
        JSONArray out = new JSONArray();
        long lastNotify = 0;
        int dirty = 0;
        for (int i = 0; i < total; i++) {
            if (scanCancel) {
                saveHashCache(cacheFile, cache, dirty > 0);
                notifySimilarCanceled();
                return;
            }
            long uid = ids.optLong(i, 0);
            if (uid == 0) continue;
            String key = Long.toString(uid);
            JSONArray v = cache.optJSONArray(key);
            if (v == null) {
                v = computeHashForUid(uid);
                if (v != null) {
                    try { cache.put(key, v); dirty++; } catch (Throwable ignored) {}
                }
            }
            if (v != null) {
                try {
                    JSONArray row = new JSONArray();
                    row.put(uid);
                    for (int k = 0; k < v.length(); k++) row.put(v.get(k));
                    out.put(row);
                } catch (Throwable ignored) {}
            }
            long now = SystemClock.uptimeMillis();
            if (now - lastNotify > 220 || i == total - 1) {
                lastNotify = now;
                notifySimilarProgress(i + 1, total);
            }
            if (dirty >= 800) {
                saveHashCache(cacheFile, cache, true);
                dirty = 0;
            }
            if ((i & 31) == 0) Thread.yield();
        }
        saveHashCache(cacheFile, cache, dirty > 0);
        if (scanCancel) {
            notifySimilarCanceled();
            return;
        }
        notifySimilarProgress(total, total);
        notifySimilarDone(out.toString());
    }

    private void saveHashCache(File file, JSONObject cache, boolean write) {
        if (!write) return;
        try {
            Files.write(file.toPath(), cache.toString().getBytes(StandardCharsets.UTF_8));
        } catch (Throwable e) {
            Log.w(TAG, "save hash cache failed", e);
        }
    }

    private JSONArray computeHashForUid(long uid) {
        Uri uri = uriFor(uid);
        if (uri == null) return null;
        Bitmap bm = null, small = null;
        try {
            bm = getContentResolver().loadThumbnail(uri, new Size(72, 72), null);
            if (bm == null && (uid & 1L) == 1L) bm = loadVideoFrame(uri, 96);
            if (bm == null) return null;
            bm = toSoftware(bm);
            if (bm == null) return null;
            if (bm.hasAlpha()) bm = flatten(bm);
            small = Bitmap.createScaledBitmap(bm, 9, 8, true);
            if (small == null) return null;
            int[] px = new int[72];
            small.getPixels(px, 0, 9, 0, 0, 9, 8);
            long hash = 0L;
            long sr = 0, sg = 0, sb = 0;
            for (int i = 0; i < 72; i++) {
                int c = px[i];
                sr += (c >> 16) & 0xFF;
                sg += (c >> 8) & 0xFF;
                sb += c & 0xFF;
            }
            for (int y = 0; y < 8; y++) {
                for (int x = 0; x < 8; x++) {
                    int c1 = px[y * 9 + x];
                    int c2 = px[y * 9 + x + 1];
                    int l1 = 299 * ((c1 >> 16) & 0xFF) + 587 * ((c1 >> 8) & 0xFF) + 114 * (c1 & 0xFF);
                    int l2 = 299 * ((c2 >> 16) & 0xFF) + 587 * ((c2 >> 8) & 0xFF) + 114 * (c2 & 0xFF);
                    if (l2 > l1) hash |= (1L << (y * 8 + x));
                }
            }
            JSONArray v = new JSONArray();
            v.put(String.format(Locale.US, "%016x", hash));
            v.put((int) (sr / 72));
            v.put((int) (sg / 72));
            v.put((int) (sb / 72));
            return v;
        } catch (Throwable e) {
            Log.w(TAG, "hash failed " + uid, e);
            return null;
        } finally {
            try { if (small != null && small != bm) small.recycle(); } catch (Throwable ignored) {}
            try { if (bm != null) bm.recycle(); } catch (Throwable ignored) {}
        }
    }

    private void notifySimilarProgress(final int done, final int total) {
        final String js = "window.onSimilarProgress && window.onSimilarProgress(" + done + "," + total + ")";
        webView.post(new Runnable() {
            @Override public void run() { webView.evaluateJavascript(js, null); }
        });
    }

    private void notifySimilarCanceled() {
        webView.post(new Runnable() {
            @Override public void run() { webView.evaluateJavascript("window.onSimilarCanceled && window.onSimilarCanceled()", null); }
        });
    }

    private void notifySimilarDone(final String json) {
        final String js = "window.onSimilarDone && window.onSimilarDone(" + JSONObject.quote(json == null ? "[]" : json) + ")";
        webView.post(new Runnable() {
            @Override public void run() { webView.evaluateJavascript(js, null); }
        });
    }

    private void showVideoPlayer(final long id) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    final Uri uri = uriFor(id);
                    if (uri == null) {
                        Toast.makeText(MainActivity.this, "找不到这个视频", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    if (videoDialog != null && videoDialog.isShowing()) {
                        try { videoDialog.dismiss(); } catch (Throwable ignored) {}
                    }
                    final Dialog d = new Dialog(MainActivity.this, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
                    FrameLayout root = new FrameLayout(MainActivity.this);
                    root.setBackgroundColor(Color.BLACK);
                    final VideoView vv = new VideoView(MainActivity.this);
                    FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT);
                    lp.gravity = Gravity.CENTER;
                    root.addView(vv, lp);
                    MediaController mc = new MediaController(MainActivity.this);
                    mc.setAnchorView(vv);
                    vv.setMediaController(mc);
                    vv.setVideoURI(uri);
                    vv.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                        @Override public void onPrepared(MediaPlayer mp) {
                            try { mp.setLooping(false); vv.start(); } catch (Throwable ignored) {}
                        }
                    });
                    vv.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                        @Override public boolean onError(MediaPlayer mp, int what, int extra) {
                            Toast.makeText(MainActivity.this, "无法播放这个视频", Toast.LENGTH_SHORT).show();
                            try { d.dismiss(); } catch (Throwable ignored) {}
                            return true;
                        }
                    });
                    vv.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                        @Override public void onCompletion(MediaPlayer mp) {
                            try { d.dismiss(); } catch (Throwable ignored) {}
                        }
                    });
                    d.setContentView(root);
                    Window w = d.getWindow();
                    if (w != null) {
                        w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
                        w.setBackgroundDrawable(new ColorDrawable(Color.BLACK));
                        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                    d.setCancelable(true);
                    d.setCanceledOnTouchOutside(false);
                    d.setOnDismissListener(new DialogInterface.OnDismissListener() {
                        @Override public void onDismiss(DialogInterface di) {
                            try { vv.stopPlayback(); } catch (Throwable ignored) {}
                            videoDialog = null;
                            try { setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT); } catch (Throwable ignored) {}
                        }
                    });
                    videoDialog = d;
                    try { setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR); } catch (Throwable ignored) {}
                    d.show();
                } catch (Throwable t) {
                    Toast.makeText(MainActivity.this, "无法播放这个视频", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    // ---------- bridge ----------

    private class Bridge {
        @JavascriptInterface
        public String getState() {
            try {
                JSONObject o = new JSONObject();
                o.put("perm", permissionState());
                o.put("sdk", Build.VERSION.SDK_INT);
                return o.toString();
            } catch (Throwable t) {
                return "{\"perm\":\"none\",\"sdk\":0}";
            }
        }

        @JavascriptInterface
        public void requestPermission() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    doRequestPermission();
                }
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName()));
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Throwable t) {
                        Toast.makeText(MainActivity.this, "无法打开系统设置", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public String loadAssets() {
            return buildAssetsJson();
        }

        @JavascriptInterface
        public void trashAssets(String idsJson) {
            doTrash(idsJson);
        }

        @JavascriptInterface
        public void moveToAlbum(String idsJson, String album) {
            doMove(idsJson, album);
        }

        @JavascriptInterface
        public void openAsset(long id) {
            try {
                final Uri uri = uriFor(id);
                if (uri == null) return;
                final String mime = idToMime.get(id);
                final int t = (id & 1L) == 1L ? 3 : 1;
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        try {
                            Intent i = new Intent(Intent.ACTION_VIEW);
                            String m = mime != null ? mime : (t == 3 ? "video/*" : "image/*");
                            i.setDataAndType(uri, m);
                            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(i, "打开"));
                        } catch (Throwable e) {
                            Toast.makeText(MainActivity.this, "无法打开", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public void playVideo(long id) {
            showVideoPlayer(id);
        }

        @JavascriptInterface
        public void scanSimilar(String idsJson, boolean force) {
            if (idsJson == null) return;
            startSimilarScan(idsJson, force);
        }

        @JavascriptInterface
        public void cancelSimilarScan() {
            scanCancel = true;
        }

        @JavascriptInterface
        public void setSystemBars(String mode) {
            if ("dark".equals(mode)) darkPref = Boolean.TRUE;
            else if ("light".equals(mode)) darkPref = Boolean.FALSE;
            else darkPref = null;
            runOnUiThread(new Runnable() {
                @Override public void run() { applySystemBars(); }
            });
        }

        @JavascriptInterface
        public void setBackIntercept(boolean v) {
            backIntercept = v;
        }

         @JavascriptInterface
         public void haptic(int ms) {
             try {
                 if (ms <= 0) return;
                 if (ms > 60) ms = 60;
                 Vibrator v;
                 if (Build.VERSION.SDK_INT >= 31) {
                     VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                     v = vm != null ? vm.getDefaultVibrator() : null;
                 } else {
                     v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                 }
                 if (v == null || !v.hasVibrator()) return;
                 if (Build.VERSION.SDK_INT >= 26) {
                     v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                 } else {
                     v.vibrate(ms);
                 }
             } catch (Throwable ignored) {}
         }
    }

    @Override
    public void onBackPressed() {
        if (backIntercept) {
            webView.evaluateJavascript("window.handleBack && window.handleBack()", null);
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        scanCancel = true;
        try {
            if (webView != null) {
                webView.removeJavascriptInterface("bridge");
                webView.destroy();
            }
        } catch (Throwable ignored) {}
        super.onDestroy();
    }
}
