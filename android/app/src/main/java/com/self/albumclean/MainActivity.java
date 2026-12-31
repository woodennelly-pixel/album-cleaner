package com.self.albumclean;

import android.Manifest;
import android.app.Activity;
import android.app.Dialog;
import android.app.PendingIntent;
import android.content.ContentUris;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentValues;
import android.content.ClipboardManager;
 import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.content.DialogInterface;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.graphics.SurfaceTexture;
import android.graphics.drawable.ColorDrawable;
import android.media.MediaPlayer;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.StatFs;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
 import android.os.VibrationEffect;
 import android.os.Vibrator;
 import android.os.VibratorManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.media.MediaMetadataRetriever;
import android.media.ExifInterface;
import android.util.Log;
import android.util.LruCache;
import android.util.Size;
import android.view.View;
import android.view.Surface;
import android.view.TextureView;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.widget.VideoView;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import com.self.albumclean.postcard.PostcardException;
import com.self.albumclean.postcard.PostcardFiles;
import com.self.albumclean.postcard.PostcardJobGuard;
import com.self.albumclean.postcard.PostcardPhotos;
import com.self.albumclean.postcard.PostcardRenderer;
import com.self.albumclean.postcard.PostcardSharer;
import com.self.albumclean.postcard.PostcardSpec;
import com.self.albumclean.postcard.PostcardTemplate;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {
    private static final String TAG = "AlbumClean";
    private static final int REQ_PERM = 1001;
    private static final int REQ_TRASH = 1002;
    private static final int REQ_MOVE = 1003;
    private static final int REQ_LOC_PERM = 1004;
    private static final int REQ_RESTORE = 1005;
    private static final int REQ_PURGE = 1006;
    private static final int REQ_PURGE_BATCH = 1007;
    private static final int REQ_INSTALL_PERM = 1008;
    private static final String UPDATE_RELEASES_API = "https://api.github.com/repos/woodennelly-pixel/album-cleaner/releases?per_page=10";
    private static final String UPDATE_DOWNLOAD_PREFIX = "https://github.com/woodennelly-pixel/album-cleaner/releases/download/";
    private static final String UPDATE_APK_MIME = "application/vnd.android.package-archive";

    private WebView webView;
    private volatile Dialog videoDialog;
    private long lastVideoBackUp = 0;
    private LruCache<String, byte[]> thumbCache;
    private final Map<String, String> geoCache = new ConcurrentHashMap<>();
    private Boolean darkPref = null;
    private final Map<Long, Integer> idToType = new ConcurrentHashMap<>();
    private final Map<Long, String> idToMime = new ConcurrentHashMap<>();
    private final Map<Long, String> idToPath = new ConcurrentHashMap<>();
    private final Map<Long, String> idToName = new ConcurrentHashMap<>();
    private final Map<Long, Long> idToSize = new ConcurrentHashMap<>();
    private final Map<Long, Long> idToDur = new ConcurrentHashMap<>();
    private final Map<Long, String> idToVol = new ConcurrentHashMap<>();
    private final Map<Long, Long> idToDate = new ConcurrentHashMap<>();
    private final Map<Long, Long> idToTaken = new ConcurrentHashMap<>();
    private final Map<Long, Long> idToModSec = new ConcurrentHashMap<>();
    private final Map<Long, Long> idToAddedGen = new ConcurrentHashMap<>();
    private final Map<Long, Long> idToModGen = new ConcurrentHashMap<>();
    private final Map<Long, Integer> idToW = new ConcurrentHashMap<>();
    private final Map<Long, Integer> idToH = new ConcurrentHashMap<>();
    private final Map<Long, Boolean> idToFav = new ConcurrentHashMap<>();
    // 成对的实况照片（vivo 等：同目录同名 .jpg + .mp4）：image uid <-> video uid
    private final Map<Long, Long> liveVideoByImage = new ConcurrentHashMap<>();
    private final Map<Long, Long> liveImageByVideo = new ConcurrentHashMap<>();
    // 实况照片（Motion Photo）：uid -> "offset:length"，非实况记为空串；提取出的 MP4 缓存文件
    private final Map<Long, String> liveMeta = new ConcurrentHashMap<>();
    private final Map<Long, Boolean> liveHeadOk = new ConcurrentHashMap<>();
    private final Map<Long, File> liveFiles = new ConcurrentHashMap<>();
    private final Map<Long, String> liveDbg = new ConcurrentHashMap<>();
    private final Object liveLock = new Object();
    // 已确认独立实况对的展示提示缓存；所有缓存读写都串行在这个工作线程。
    private final ExecutorService liveCacheExecutor = Executors.newSingleThreadExecutor();
    private final Map<Long, LivePairCache.Key> liveCacheRequested = new ConcurrentHashMap<>();
    private final Map<Long, Long> liveCacheHits = new ConcurrentHashMap<>();
    private final Map<String, String> liveCacheVolVersions = new ConcurrentHashMap<>();
    private volatile LivePairCache.Scan liveCacheScan = null;
    private volatile boolean liveCacheColumnsOk = true;
    private volatile long liveCacheIndexGen = 0L;
    private volatile long liveCacheReadyGen = -1L;
    private volatile long liveCacheScanGen = -1L;
    private volatile Boolean liveCacheEnabledField = null;
    private final Map<Long, LivePairCache.Row> liveCacheRows = new ConcurrentHashMap<>();
    private final Map<Long, Long> liveCachePairsV = new ConcurrentHashMap<>();
    private final Map<Long, Long> liveCachePairsI = new ConcurrentHashMap<>();
    private volatile String pendingTrashIds = null;
    private volatile String pendingTrashItems = null;
    private volatile String pendingTrashBefore = null;
    private volatile String pendingRestoreIds = null;
    private volatile String pendingRestoreItems = null;
    private volatile String pendingTrashBindings = null;
    private volatile String pendingRestoreBindings = null;
    private final Object purgeLock = new Object();
    private final Map<String, PurgeSnapshot> purgeTokens = new HashMap<>();
    private final Map<String, List<PurgeSnapshot>> purgeBatches = new HashMap<>();
    private final SecureRandom purgeRandom = new SecureRandom();
    private PurgeSnapshot pendingPurge = null;
    private List<PurgeSnapshot> pendingBatch = null;
    private String pendingBatchToken = "";
    private volatile boolean updateChecking = false;
    private volatile boolean updateDownloading = false;
    private volatile boolean updateWaitingPermission = false;
    private volatile boolean updateInstallLaunched = false;
    private volatile String updateVersion = "";
    private volatile String updateApkUrl = "";
    private volatile long updateAssetSize = 0L;
    private volatile String updateSha256 = "";
    private volatile String updateVerifiedVersion = "";
    private volatile File updateApkFile = null;
    private volatile String pendingMoveIds = null;
    private volatile String pendingAlbum = null;
    private volatile boolean backIntercept = false;
    private final Object scanLock = new Object();
    private volatile boolean scanRunning = false;
    private volatile boolean scanCancel = false;
    private volatile int scanTask = 0;
    private final Object deepLock = new Object();
    private volatile boolean deepRunning = false;
    private volatile boolean deepCancel = false;
    private volatile int deepTask = 0;
    private final Object dupLock = new Object();
    private volatile boolean dupRunning = false;
    private volatile boolean dupCancel = false;
    private volatile int dupTask = 0;
    private volatile boolean keepAwake = false;
    private volatile boolean resumed = true;
    private StoryStore storyStore;
    private final PostcardJobGuard postcardGuard = new PostcardJobGuard();
    private final Object postcardLock = new Object();
    private PostcardJobGuard.Ticket postcardTicket = null;
    private File postcardFile = null;
    private long postcardAssetId = 0L;

    private static class Asset {
        long id; // composite: (rawId << 1) | (video ? 1 : 0)
        int type; // 1 image, 3 video
        String name = "";
        String bucket = "";
        long bucketId = 0;
        String path = "";
        String mime = "";
        int w;
        int h;
        long size;
        long date;
        long takenDate;
        long modifiedSec;
        long addedGen;
        long modifiedGen;
        long durationMs;
        boolean screenshot;
        boolean favorite;
        String volume = "";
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
        storyStore = new StoryStore(this);
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    PostcardFiles.cleanupExpired(getCacheDir(), System.currentTimeMillis(), PostcardFiles.TTL_MS);
                } catch (Throwable ignored) {}
            }
        }, "postcard-cleanup").start();
        applySystemBars();
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        try { s.setAllowFileAccessFromFileURLs(true); } catch (Throwable ignored) {}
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
                        return handleRequest(request);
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
        int status = dark ? 0xFF23262C : 0xFFF8F3EE;
        int nav = dark ? 0xFF23262C : 0xFFF8F3EE;
        try { w.setStatusBarColor(status); } catch (Throwable ignored) {}
        try { w.setNavigationBarColor(nav); } catch (Throwable ignored) {}
        if (webView != null) webView.setBackgroundColor(dark ? 0xFF23262C : 0xFFF8F3EE);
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

    private WebResourceResponse handleRequest(WebResourceRequest request) {
        try {
            Uri uri = request != null ? request.getUrl() : null;
            if (uri == null) return null;
            if ("postcard.local".equals(uri.getHost())) return servePostcardPreview(uri);
            if (!"thumb.local".equals(uri.getHost())) return null;
            List<String> segs = uri.getPathSegments();
            if (segs == null || segs.size() < 2) return notFound();
            if ("live".equals(segs.get(0))) return serveLive(segs.get(1), request);
            if (!"t".equals(segs.get(0))) return notFound();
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


    // ---------- live photos (Motion Photo) ----------

    private static final Pattern LIVE_ITEM = Pattern.compile("<[^>]*Item[^>]*Semantic\\s*=\\s*[\"']MotionPhoto[\"'][^>]*>", Pattern.DOTALL);
    private static final Pattern LIVE_LEN = Pattern.compile("Item:Length\\s*=\\s*[\"'](\\d+)[\"']");
    private static final Pattern LIVE_OLD_OFFSET = Pattern.compile("MicroVideoOffset\\s*=\\s*[\"'](\\d+)[\"']");

    private String liveMetaFor(long uid) {
        String c = liveMeta.get(uid);
        if (c != null) return c;
        String r;
        boolean[] headOk = new boolean[1];
        try { r = detectLiveMeta(uid, headOk); } catch (Throwable t) { r = ""; }
        if (r == null) r = "";
        liveHeadOk.put(uid, headOk[0]);
        // 读头失败/为空时不要写入空缓存，否则本轮有限重试无法再读取；
        // 也不要用同名回退伪装成已确认的实况。
        if (headOk[0]) liveMeta.put(uid, r);
        return r;
    }

    private String detectLiveMeta(long uid) {
        return detectLiveMeta(uid, null);
    }

    private String detectLiveMeta(long uid, boolean[] headOkOut) {
        if (headOkOut != null) headOkOut[0] = false;
        if ((uid & 1L) != 0L) return "";
        Long knownSize = idToSize.get(uid);
        long size = knownSize != null ? knownSize : -1L;
        if (size <= 0) {
            Cursor c = null;
            try {
                c = getContentResolver().query(uriFor(uid), new String[]{ MediaStore.MediaColumns.SIZE }, null, null, null);
                if (c != null && c.moveToFirst()) size = c.getLong(0);
            } catch (Throwable ignored) {
            } finally {
                if (c != null) try { c.close(); } catch (Throwable ignored) {}
            }
        }
        boolean headOk = false;
        if (size > 0) {
            String head = readHeadText(uriFor(uid), 16384);
            headOk = head != null && !head.isEmpty();
            if (headOkOut != null) headOkOut[0] = headOk;
            if (headOk) {
                boolean flagOn = head.contains("MotionPhoto=\"1\"") || head.contains("MotionPhoto='1'")
                        || head.contains("MicroVideo=\"1\"") || head.contains("MicroVideo='1'");
                if (flagOn) {
                    long length = -1;
                    Matcher item = LIVE_ITEM.matcher(head);
                    if (item.find()) {
                        Matcher lm = LIVE_LEN.matcher(item.group());
                        if (lm.find()) {
                            try { length = Long.parseLong(lm.group(1)); } catch (Throwable ignored) {}
                        }
                    }
                    if (length <= 0) {
                        Matcher om = LIVE_OLD_OFFSET.matcher(head);
                        if (om.find()) {
                            try { length = Long.parseLong(om.group(1)); } catch (Throwable ignored) {}
                        }
                    }
                    // 文件自称内嵌实况但片段范围无效：不能退回同名配对，避免错认附片。
                    if (length <= 0 || length >= size) return "";
                    long offset = size - length;
                    if (offset <= 0) return "";
                    return offset + ":" + length;
                }
            }
        }
        // 读头失败/为空/不完整（或无法读取大小）时不得退回同名配对：
        // 该回退只允许建立在读头成功的基础上，避免把失败缓存成实况/空结论。
        if (!headOk) return "";
        Long pairVideo = liveVideoByImage.get(uid);
        if (pairVideo != null && pairVideo.longValue() > 0L) return "vid:" + pairVideo;
        return "";
    }

    // 成对实况：把同名的独立 mp4 复制到缓存目录，供 serveLive 返回给 WebView 播放。
    private File extractPairedLive(long uid, String meta) {
        long vid;
        try { vid = Long.parseLong(meta.substring(4)); } catch (Throwable t) { liveDbg.put(uid, "badmeta"); return null; }
        Long known = idToSize.get(vid);
        long expected = known != null ? known : -1L;
        synchronized (liveLock) {
            File dir = new File(getCacheDir(), "live");
            if (!dir.exists() && !dir.mkdirs()) { liveDbg.put(uid, "nodir"); return null; }
            File out = new File(dir, uid + ".mp4");
            if (out.exists() && out.length() > 0 && (expected <= 0 || out.length() == expected)) {
                liveDbg.put(uid, "cache:" + out.length());
                liveFiles.put(uid, out);
                return out;
            }
            if (out.exists()) { try { out.delete(); } catch (Throwable ignored) {} }
            File tmp = new File(dir, uid + ".tmp");
            InputStream in = null;
            OutputStream fos = null;
            try {
                in = getContentResolver().openInputStream(uriFor(vid));
                if (in == null) { liveDbg.put(uid, "noinput:" + vid); return null; }
                byte[] hdr = new byte[8];
                int hn = readFully(in, hdr, 0, 8);
                if (hn != 8) { liveDbg.put(uid, "shorthead:" + hn); return null; }
                if (!(hdr[4] == 'f' && hdr[5] == 't' && hdr[6] == 'y' && hdr[7] == 'p')) { liveDbg.put(uid, "notftyp:" + (int)hdr[4] + "," + (int)hdr[5] + "," + (int)hdr[6] + "," + (int)hdr[7]); return null; }
                fos = new FileOutputStream(tmp);
                fos.write(hdr, 0, 8);
                long copied = 8;
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) { fos.write(buf, 0, n); copied += n; }
                fos.flush();
                try { fos.close(); } catch (Throwable ignored) {}
                fos = null;
                try { in.close(); } catch (Throwable ignored) {}
                in = null;
                if (expected > 0 && copied != expected) {
                    liveDbg.put(uid, "size:" + copied + "/" + expected);
                    try { tmp.delete(); } catch (Throwable ignored) {}
                    return null;
                }
                if (!tmp.renameTo(out)) {
                    try { tmp.delete(); } catch (Throwable ignored) {}
                    if (!(out.exists() && out.length() > 0)) { liveDbg.put(uid, "renamefail"); return null; }
                }
                liveDbg.put(uid, "ok:" + out.length());
                liveFiles.put(uid, out);
                return out;
            } catch (Throwable t) {
                liveDbg.put(uid, "exc:" + t);
                Log.w(TAG, "extract paired live failed " + uid + ": " + t);
                try { tmp.delete(); } catch (Throwable ignored) {}
                return null;
            } finally {
                if (fos != null) try { fos.close(); } catch (Throwable ignored) {}
                if (in != null) try { in.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private String readHeadText(Uri uri, int maxBytes) {
        InputStream in = null;
        try {
            in = getContentResolver().openInputStream(uri);
            if (in == null) return "";
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int total = 0;
            while (total < maxBytes) {
                int n = in.read(buf, 0, Math.min(buf.length, maxBytes - total));
                if (n <= 0) break;
                bos.write(buf, 0, n);
                total += n;
                String s = new String(bos.toByteArray(), StandardCharsets.ISO_8859_1);
                if (s.contains("</x:xmpmeta>")) break;
                if (s.contains("MotionPhoto") && s.contains("Item:Length")) break;
            }
            return new String(bos.toByteArray(), StandardCharsets.ISO_8859_1);
        } catch (Throwable t) {
            return null;
        } finally {
            if (in != null) try { in.close(); } catch (Throwable ignored) {}
        }
    }

    private static void skipFully(InputStream in, long n) throws IOException {
        long left = n;
        byte[] buf = new byte[65536];
        while (left > 0) {
            int r = in.read(buf, 0, (int) Math.min(buf.length, left));
            if (r < 0) throw new IOException("unexpected end of stream");
            left -= r;
        }
    }

    private static int readFully(InputStream in, byte[] b, int off, int len) throws IOException {
        int got = 0;
        while (got < len) {
            int r = in.read(b, off + got, len - got);
            if (r < 0) break;
            got += r;
        }
        return got;
    }

    private File extractedLive(long uid) {
        File cached = liveFiles.get(uid);
        if (cached != null && cached.exists() && cached.length() > 0) return cached;
        String meta = liveMetaFor(uid);
        if (meta.isEmpty()) return null;
        if (meta.startsWith("vid:")) return extractPairedLive(uid, meta);
        String[] p = meta.split(":");
        if (p.length != 2) return null;
        long offset, length;
        try { offset = Long.parseLong(p[0]); length = Long.parseLong(p[1]); } catch (Throwable t) { return null; }
        synchronized (liveLock) {
            File dir = new File(getCacheDir(), "live");
            if (!dir.exists() && !dir.mkdirs()) return null;
            File out = new File(dir, uid + ".mp4");
            if (out.exists() && out.length() == length) {
                liveFiles.put(uid, out);
                return out;
            }
            if (out.exists()) { try { out.delete(); } catch (Throwable ignored) {} }
            File tmp = new File(dir, uid + ".tmp");
            InputStream in = null;
            OutputStream fos = null;
            try {
                in = getContentResolver().openInputStream(uriFor(uid));
                if (in == null) return null;
                skipFully(in, offset);
                byte[] hdr = new byte[8];
                if (readFully(in, hdr, 0, 8) != 8) return null;
                if (!(hdr[4] == 'f' && hdr[5] == 't' && hdr[6] == 'y' && hdr[7] == 'p')) return null;
                fos = new FileOutputStream(tmp);
                fos.write(hdr, 0, 8);
                long remain = length - 8;
                byte[] buf = new byte[65536];
                while (remain > 0) {
                    int n = in.read(buf, 0, (int) Math.min(buf.length, remain));
                    if (n <= 0) break;
                    fos.write(buf, 0, n);
                    remain -= n;
                }
                fos.flush();
                try { fos.close(); } catch (Throwable ignored) {}
                fos = null;
                try { in.close(); } catch (Throwable ignored) {}
                in = null;
                if (remain > 0) { try { tmp.delete(); } catch (Throwable ignored) {} return null; }
                if (!tmp.renameTo(out)) {
                    try { tmp.delete(); } catch (Throwable ignored) {}
                    if (!(out.exists() && out.length() == length)) return null;
                }
                liveFiles.put(uid, out);
                return out;
            } catch (Throwable t) {
                Log.w(TAG, "extract live failed " + uid + ": " + t);
                try { tmp.delete(); } catch (Throwable ignored) {}
                return null;
            } finally {
                if (fos != null) try { fos.close(); } catch (Throwable ignored) {}
                if (in != null) try { in.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private WebResourceResponse serveLive(String uidStr, WebResourceRequest request) {
        long uid;
        try { uid = Long.parseLong(uidStr); } catch (Throwable t) { return notFound(); }
        File f = extractedLive(uid);
        if (f == null) return notFound();
        try {
            long total = f.length();
            if (total <= 0) return notFound();
            long start = 0, end = total - 1;
            boolean ranged = false;
            String range = null;
            if (request != null && request.getRequestHeaders() != null) {
                range = request.getRequestHeaders().get("Range");
                if (range == null) range = request.getRequestHeaders().get("range");
            }
            if (range != null) {
                String r = range.trim().toLowerCase(Locale.ROOT);
                if (r.startsWith("bytes=")) {
                    r = r.substring(6);
                    int comma = r.indexOf(',');
                    if (comma >= 0) r = r.substring(0, comma);
                    int dash = r.indexOf('-');
                    if (dash >= 0) {
                        String a = r.substring(0, dash).trim();
                        String b = r.substring(dash + 1).trim();
                        try {
                            if (a.isEmpty()) {
                                long suffix = Long.parseLong(b);
                                if (suffix > 0) {
                                    start = Math.max(0, total - suffix);
                                    end = total - 1;
                                    ranged = true;
                                }
                            } else {
                                start = Long.parseLong(a);
                                if (!b.isEmpty()) end = Long.parseLong(b);
                                if (end >= total) end = total - 1;
                                ranged = true;
                            }
                        } catch (Throwable ignored) { start = 0; end = total - 1; ranged = false; }
                    }
                }
            }
            if (start < 0 || start >= total || end < start) {
                Map<String, String> h = new HashMap<>();
                h.put("Content-Range", "bytes */" + total);
                h.put("Accept-Ranges", "bytes");
                return new WebResourceResponse("video/mp4", null, 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0]));
            }
            long len = end - start + 1;
            Map<String, String> headers = new HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("Content-Length", String.valueOf(len));
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            int status = ranged ? 206 : 200;
            if (ranged) headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
            FileInputStream fis = new FileInputStream(f);
            try { skipFully(fis, start); } catch (Throwable t) { try { fis.close(); } catch (Throwable ignored) {} return notFound(); }
            InputStream body = new BoundedInputStream(fis, len);
            return new WebResourceResponse("video/mp4", null, status, ranged ? "Partial Content" : "OK", headers, body);
        } catch (Throwable t) {
            Log.w(TAG, "serveLive error " + uid + ": " + t);
            return notFound();
        }
    }

    private static class BoundedInputStream extends java.io.FilterInputStream {
        private long remaining;
        BoundedInputStream(InputStream in, long limit) { super(in); this.remaining = limit; }
        @Override public int read() throws IOException {
            if (remaining <= 0) return -1;
            int c = super.read();
            if (c >= 0) remaining--;
            return c;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (remaining <= 0) return -1;
            int n = super.read(b, off, (int) Math.min(len, remaining));
            if (n > 0) remaining -= n;
            return n;
        }
        @Override public int available() throws IOException {
            return (int) Math.min(super.available(), remaining);
        }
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

    private boolean hasMediaLocationPermission() {
        if (Build.VERSION.SDK_INT < 29) return true;
        try {
            return checkSelfPermission(Manifest.permission.ACCESS_MEDIA_LOCATION) == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable t) {
            return false;
        }
    }

    private void notifyLocationPermission() {
        final boolean ok = hasMediaLocationPermission();
        final String js = "window.onLocationPermission && window.onLocationPermission(" + (ok ? "true" : "false") + ")";
        webView.post(new Runnable() {
            @Override public void run() {
                try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {}
            }
        });
    }

    private void doRequestLocationPermission() {
        if (!hasMediaLocationPermission()) {
            try {
                requestPermissions(new String[]{Manifest.permission.ACCESS_MEDIA_LOCATION}, REQ_LOC_PERM);
                return;
            } catch (Throwable ignored) {}
        }
        notifyLocationPermission();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERM) {
            trashEpoch.incrementAndGet();
            notifyPermission();
        } else if (requestCode == REQ_LOC_PERM) {
            notifyLocationPermission();
        }
    }

    // ---------- media query ----------

    private Cursor openMediaCursor(Uri uri, String[] fullProj, String[] baseProj, String sort, boolean[] fullOut) {
        try {
            Cursor c = getContentResolver().query(uri, fullProj, null, null, sort);
            if (c != null) {
                fullOut[0] = true;
                return c;
            }
        } catch (Throwable t) {
            Log.w(TAG, "extended media query unsupported", t);
        }
        fullOut[0] = false;
        return getContentResolver().query(uri, baseProj, null, null, sort);
    }

    private void queryImages(List<Asset> out) {
        Uri uri = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String[] baseProj = {
                MediaStore.Images.Media._ID,
                MediaStore.Images.Media.DISPLAY_NAME,
                MediaStore.Images.Media.WIDTH,
                MediaStore.Images.Media.HEIGHT,
                MediaStore.Images.Media.SIZE,
                MediaStore.Images.Media.DATE_TAKEN,
                MediaStore.Images.Media.DATE_ADDED,
                MediaStore.Images.Media.BUCKET_DISPLAY_NAME,
                MediaStore.Images.Media.BUCKET_ID,
                MediaStore.Images.Media.RELATIVE_PATH,
                MediaStore.Images.Media.MIME_TYPE,
                MediaStore.MediaColumns.IS_FAVORITE,
                MediaStore.MediaColumns.VOLUME_NAME
        };
        String[] proj = Arrays.copyOf(baseProj, baseProj.length + 3);
        proj[baseProj.length] = MediaStore.MediaColumns.DATE_MODIFIED;
        proj[baseProj.length + 1] = MediaStore.MediaColumns.GENERATION_ADDED;
        proj[baseProj.length + 2] = MediaStore.MediaColumns.GENERATION_MODIFIED;
        Cursor c = null;
        try {
            boolean[] fullCols = new boolean[1];
            c = openMediaCursor(uri, proj, baseProj, MediaStore.Images.Media.DATE_ADDED + " DESC", fullCols);
            if (!fullCols[0]) liveCacheColumnsOk = false;
            if (c == null) return;
            int iId = c.getColumnIndexOrThrow(MediaStore.Images.Media._ID);
            int iName = c.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME);
            int iW = c.getColumnIndexOrThrow(MediaStore.Images.Media.WIDTH);
            int iH = c.getColumnIndexOrThrow(MediaStore.Images.Media.HEIGHT);
            int iSize = c.getColumnIndexOrThrow(MediaStore.Images.Media.SIZE);
            int iTaken = c.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_TAKEN);
            int iAdded = c.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_ADDED);
            int iBucket = c.getColumnIndexOrThrow(MediaStore.Images.Media.BUCKET_DISPLAY_NAME);
            int iBucketId = c.getColumnIndex(MediaStore.Images.Media.BUCKET_ID);
            int iPath = c.getColumnIndexOrThrow(MediaStore.Images.Media.RELATIVE_PATH);
            int iMime = c.getColumnIndexOrThrow(MediaStore.Images.Media.MIME_TYPE);
            int iFav = c.getColumnIndex(MediaStore.MediaColumns.IS_FAVORITE);
            int iVol = c.getColumnIndex(MediaStore.MediaColumns.VOLUME_NAME);
            int iMod = c.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED);
            int iGenA = c.getColumnIndex(MediaStore.MediaColumns.GENERATION_ADDED);
            int iGenM = c.getColumnIndex(MediaStore.MediaColumns.GENERATION_MODIFIED);
            if (iMod < 0 || iGenA < 0 || iGenM < 0) liveCacheColumnsOk = false;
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
                a.takenDate = dt > 0 ? dt : 0L;
                a.date = dt > 0 ? dt : da * 1000L;
                a.modifiedSec = iMod >= 0 ? c.getLong(iMod) : 0L;
                a.addedGen = iGenA >= 0 ? c.getLong(iGenA) : 0L;
                a.modifiedGen = iGenM >= 0 ? c.getLong(iGenM) : 0L;
                String b = c.getString(iBucket);
                a.bucket = b == null ? "" : b;
                a.bucketId = iBucketId >= 0 ? c.getLong(iBucketId) : 0L;
                String p = c.getString(iPath);
                a.path = p == null ? "" : p;
                String m = c.getString(iMime);
                a.mime = m == null ? "image/*" : m;
                String vol = iVol >= 0 && !c.isNull(iVol) ? c.getString(iVol) : null;
                a.volume = vol == null ? "" : vol;
                a.favorite = iFav >= 0 && !c.isNull(iFav) && c.getInt(iFav) != 0;
                String low = (a.path + "/" + a.name).toLowerCase();
                a.screenshot = low.contains("screenshot") || low.contains("screen_shot")
                        || low.contains("screen-shot") || low.contains("截屏") || low.contains("截图");
                out.add(a);
            }
        } catch (Throwable t) {
            Log.w(TAG, "queryImages failed", t);
            throw new RuntimeException("query images failed", t);
        } finally {
            if (c != null) {
                try { c.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private void queryVideos(List<Asset> out) {
        Uri uri = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        String[] baseProj = {
                MediaStore.Video.Media._ID,
                MediaStore.Video.Media.DISPLAY_NAME,
                MediaStore.Video.Media.WIDTH,
                MediaStore.Video.Media.HEIGHT,
                MediaStore.Video.Media.SIZE,
                MediaStore.Video.Media.DATE_TAKEN,
                MediaStore.Video.Media.DATE_ADDED,
                MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
                MediaStore.Video.Media.BUCKET_ID,
                MediaStore.Video.Media.RELATIVE_PATH,
                MediaStore.Video.Media.MIME_TYPE,
                MediaStore.Video.Media.DURATION,
                MediaStore.MediaColumns.IS_FAVORITE,
                MediaStore.MediaColumns.VOLUME_NAME
        };
        String[] proj = Arrays.copyOf(baseProj, baseProj.length + 3);
        proj[baseProj.length] = MediaStore.MediaColumns.DATE_MODIFIED;
        proj[baseProj.length + 1] = MediaStore.MediaColumns.GENERATION_ADDED;
        proj[baseProj.length + 2] = MediaStore.MediaColumns.GENERATION_MODIFIED;
        Cursor c = null;
        try {
            boolean[] fullCols = new boolean[1];
            c = openMediaCursor(uri, proj, baseProj, MediaStore.Video.Media.DATE_ADDED + " DESC", fullCols);
            if (!fullCols[0]) liveCacheColumnsOk = false;
            if (c == null) return;
            int iId = c.getColumnIndexOrThrow(MediaStore.Video.Media._ID);
            int iName = c.getColumnIndexOrThrow(MediaStore.Video.Media.DISPLAY_NAME);
            int iW = c.getColumnIndexOrThrow(MediaStore.Video.Media.WIDTH);
            int iH = c.getColumnIndexOrThrow(MediaStore.Video.Media.HEIGHT);
            int iSize = c.getColumnIndexOrThrow(MediaStore.Video.Media.SIZE);
            int iTaken = c.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_TAKEN);
            int iAdded = c.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_ADDED);
            int iBucket = c.getColumnIndexOrThrow(MediaStore.Video.Media.BUCKET_DISPLAY_NAME);
            int iBucketId = c.getColumnIndex(MediaStore.Video.Media.BUCKET_ID);
            int iPath = c.getColumnIndexOrThrow(MediaStore.Video.Media.RELATIVE_PATH);
            int iMime = c.getColumnIndexOrThrow(MediaStore.Video.Media.MIME_TYPE);
            int iDur = c.getColumnIndexOrThrow(MediaStore.Video.Media.DURATION);
            int iFav = c.getColumnIndex(MediaStore.MediaColumns.IS_FAVORITE);
            int iVol = c.getColumnIndex(MediaStore.MediaColumns.VOLUME_NAME);
            int iMod = c.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED);
            int iGenA = c.getColumnIndex(MediaStore.MediaColumns.GENERATION_ADDED);
            int iGenM = c.getColumnIndex(MediaStore.MediaColumns.GENERATION_MODIFIED);
            if (iMod < 0 || iGenA < 0 || iGenM < 0) liveCacheColumnsOk = false;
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
                a.takenDate = dt > 0 ? dt : 0L;
                a.date = dt > 0 ? dt : da * 1000L;
                a.modifiedSec = iMod >= 0 ? c.getLong(iMod) : 0L;
                a.addedGen = iGenA >= 0 ? c.getLong(iGenA) : 0L;
                a.modifiedGen = iGenM >= 0 ? c.getLong(iGenM) : 0L;
                String b = c.getString(iBucket);
                a.bucket = b == null ? "" : b;
                a.bucketId = iBucketId >= 0 ? c.getLong(iBucketId) : 0L;
                String p = c.getString(iPath);
                a.path = p == null ? "" : p;
                String m = c.getString(iMime);
                a.mime = m == null ? "video/*" : m;
                String vol = iVol >= 0 && !c.isNull(iVol) ? c.getString(iVol) : null;
                a.volume = vol == null ? "" : vol;
                a.durationMs = c.getLong(iDur);
                a.favorite = iFav >= 0 && !c.isNull(iFav) && c.getInt(iFav) != 0;
                String low = (a.path + "/" + a.name).toLowerCase();
                a.screenshot = low.contains("screenshot") || low.contains("screen_shot")
                        || low.contains("screen-shot") || low.contains("截屏") || low.contains("截图");
                out.add(a);
            }
        } catch (Throwable t) {
            Log.w(TAG, "queryVideos failed", t);
            throw new RuntimeException("query videos failed", t);
        } finally {
            if (c != null) {
                try { c.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private void collectGeo(Uri uri, boolean video, JSONArray arr) {
        Cursor c = null;
        try {
            String[] proj = { "_id", "latitude", "longitude" };
            c = getContentResolver().query(uri, proj, null, null, null);
            if (c == null) return;
            int iId = c.getColumnIndexOrThrow("_id");
            int iLat = c.getColumnIndexOrThrow("latitude");
            int iLon = c.getColumnIndexOrThrow("longitude");
            while (c.moveToNext()) {
                if (c.isNull(iLat) || c.isNull(iLon)) continue;
                double lat = c.getDouble(iLat);
                double lon = c.getDouble(iLon);
                if (lat == 0.0 && lon == 0.0) continue;
                if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) continue;
                long uid = (((long) c.getInt(iId)) << 1) | (video ? 1L : 0L);
                JSONArray row = new JSONArray();
                row.put(uid);
                row.put(lat);
                row.put(lon);
                arr.put(row);
            }
        } catch (Throwable t) {
            Log.w(TAG, "collectGeo failed", t);
        } finally {
            if (c != null) {
                try { c.close(); } catch (Throwable ignored) {}
            }
        }
    }

    private String buildAssetsJson() {
        synchronized (trashIndexGate) {
            trashEpoch.incrementAndGet();
            rebuildingTrashIndex = true;
        }
        try {
            return readIndexedAssets();
        } finally {
            synchronized (trashIndexGate) {
                trashEpoch.incrementAndGet();
                rebuildingTrashIndex = false;
            }
        }
    }

    private String readIndexedAssets() {
        long cacheGen = ++liveCacheIndexGen;
        liveCacheReadyGen = -1L;
        liveCacheScanGen = -1L;
        LivePairCache.cancel();
        liveCacheScan = null;
        liveCacheHits.clear();
        liveCacheRequested.clear();
        liveCacheVolVersions.clear();
        liveCacheRows.clear();
        liveCachePairsV.clear();
        liveCachePairsI.clear();
        liveCacheColumnsOk = true;
        idToType.clear();
        idToMime.clear();
        idToPath.clear();
        idToName.clear();
        idToSize.clear();
        idToDur.clear();
        idToVol.clear();
        idToDate.clear();
        idToTaken.clear();
        idToModSec.clear();
        idToAddedGen.clear();
        idToModGen.clear();
        idToW.clear();
        idToH.clear();
        idToFav.clear();
        liveMeta.clear();
        liveHeadOk.clear();
        liveFiles.clear();
        liveVideoByImage.clear();
        liveImageByVideo.clear();
        if ("none".equals(permissionState())) {
            liveCacheReadyGen = cacheGen;
            liveCacheExecutor.execute(() -> LivePairCache.clear(getNoBackupFilesDir()));
            return "[]";
        }
        List<Asset> list = new ArrayList<>();
        queryImages(list);
        queryVideos(list);
        Collections.sort(list, (a, b) -> Long.compare(b.date, a.date));
        for (Asset a : list) {
            idToType.put(a.id, a.type);
            idToMime.put(a.id, a.mime);
            idToPath.put(a.id, a.path == null ? "" : a.path);
            idToName.put(a.id, a.name == null ? "" : a.name);
            idToSize.put(a.id, a.size);
            idToDur.put(a.id, a.durationMs);
            idToVol.put(a.id, a.volume == null ? "" : a.volume);
            idToDate.put(a.id, a.date);
            idToTaken.put(a.id, a.takenDate);
            idToModSec.put(a.id, a.modifiedSec);
            idToAddedGen.put(a.id, a.addedGen);
            idToModGen.put(a.id, a.modifiedGen);
            idToW.put(a.id, a.w);
            idToH.put(a.id, a.h);
            idToFav.put(a.id, a.favorite);
        }
        rebuildLivePairs();
        scheduleLiveCacheScan(cacheGen, list);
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
                o.put("bid", a.bucketId);
                o.put("p", a.path);
                o.put("vol", a.volume == null ? "" : a.volume);
                o.put("m", a.mime);
                o.put("sc", a.screenshot);
                o.put("fav", a.favorite);
                if (a.type == 3) {
                    Long owner = liveImageByVideo.get(a.id);
                    if (owner != null) o.put("liveOf", owner.longValue());
                } else {
                    Long liveVid = liveVideoByImage.get(a.id);
                    if (liveVid != null) o.put("liveVid", liveVid.longValue());
                }
                arr.put(o);
            }
            return arr.toString();
        } catch (Throwable t) {
            Log.w(TAG, "buildAssetsJson failed", t);
            return "ERR";
        }
    }

    private LivePairCache.Row liveRowOf(Asset a) {
        long dur = a.type == 3 ? a.durationMs : 0L;
        return new LivePairCache.Row(a.id, a.volume, a.path, a.name, a.mime,
                a.size, a.takenDate, dur, a.modifiedSec, a.addedGen, a.modifiedGen);
    }

    private static long num(Map<Long, Long> m, long k) {
        Long v = m == null ? null : m.get(k);
        return v == null ? 0L : v.longValue();
    }

    private LivePairCache.Row liveRowOfMaps(long uid) {
        long dur = (uid & 1L) == 1L ? num(idToDur, uid) : 0L;
        return new LivePairCache.Row(uid, idToVol.get(uid), idToPath.get(uid), idToName.get(uid),
                idToMime.get(uid), num(idToSize, uid), num(idToTaken, uid), dur,
                num(idToModSec, uid), num(idToAddedGen, uid), num(idToModGen, uid));
    }

    private boolean liveCachePrefEnabled() {
        boolean on = getSharedPreferences("live_cache", MODE_PRIVATE).getBoolean("enabled", false);
        liveCacheEnabledField = on;
        return on;
    }

    private void scheduleLiveCacheScan(long gen, List<Asset> list) {
        boolean enabled = liveCachePrefEnabled();
        if (!enabled || !liveCacheColumnsOk || !"full".equals(permissionState())) {
            liveCacheReadyGen = gen;
            liveCacheExecutor.execute(() -> LivePairCache.clear(getNoBackupFilesDir()));
            return;
        }
        final List<Asset> snap = new ArrayList<>(list);
        final Map<Long, Long> pairI = new HashMap<>(liveImageByVideo);
        final Map<Long, Long> pairV = new HashMap<>(liveVideoByImage);
        final String perm = permissionState();
        liveCacheExecutor.execute(() -> prepareLiveCacheScan(gen, snap, pairI, pairV, perm));
    }

    private void prepareLiveCacheScan(long gen, List<Asset> snap, Map<Long, Long> pairI,
                                      Map<Long, Long> pairV, String perm) {
        if (gen != liveCacheIndexGen) return;
        try {
            LivePairCache.Scan scan = LivePairCache.begin(getNoBackupFilesDir(), true, perm);
            Map<Long, Asset> byId = new HashMap<>();
            for (Asset a : snap) byId.put(a.id, a);
            Map<Long, LivePairCache.Row> rows = new HashMap<>();
            Map<Long, Long> snapI = new HashMap<>();
            Map<Long, Long> snapV = new HashMap<>();
            Set<String> vols = new HashSet<>();
            for (Long img : pairV.keySet()) {
                Asset imgAsset = byId.get(img);
                String vol = imgAsset == null ? null : imgAsset.volume;
                if (vol != null && !vol.isEmpty()) vols.add(vol);
            }
            Map<String, String> versions = new HashMap<>();
            for (String vol : vols) {
                String vv;
                try {
                    String v = MediaStore.getVersion(getApplicationContext(), vol);
                    if (v == null || v.isEmpty()) throw new IllegalStateException("no version");
                    vv = v;
                } catch (Throwable t) {
                    LivePairCache.cancel();
                    if (gen == liveCacheIndexGen) liveCacheReadyGen = gen;
                    return;
                }
                versions.put(vol, vv);
            }
            Map<Long, LivePairCache.Key> requested = new HashMap<>();
            Map<Long, Long> hits = new HashMap<>();
            int step = 0;
            for (Asset img : snap) {
                if ((++step & 127) == 0 && gen != liveCacheIndexGen) {
                    LivePairCache.cancel();
                    return;
                }
                if (img.type != 1) continue;
                Long vid = pairV.get(img.id);
                if (vid == null) continue;
                Asset v = byId.get(vid);
                if (v == null || v.type != 3) continue;
                String vv = versions.get(img.volume == null ? "" : img.volume);
                if (vv == null) continue;
                LivePairCache.Key key = scan.key(liveRowOf(img), liveRowOf(v), vv, pairV, pairI);
                if (key == null) continue;
                rows.put(img.id, liveRowOf(img));
                rows.put(v.id, liveRowOf(v));
                snapV.put(img.id, vid);
                Long owner = pairI.get(vid);
                if (owner != null) snapI.put(vid, owner);
                requested.put(img.id, key);
                if (scan.hit(key)) hits.put(img.id, vid);
            }
            if (gen != liveCacheIndexGen) {
                LivePairCache.cancel();
                return;
            }
            liveCacheVolVersions.clear();
            liveCacheVolVersions.putAll(versions);
            liveCacheRequested.clear();
            liveCacheRequested.putAll(requested);
            liveCachePairsV.clear();
            liveCachePairsV.putAll(snapV);
            liveCachePairsI.clear();
            liveCachePairsI.putAll(snapI);
            liveCacheRows.clear();
            liveCacheRows.putAll(rows);
            liveCacheHits.clear();
            liveCacheHits.putAll(hits);
            liveCacheScan = scan;
            liveCacheScanGen = gen;
            liveCacheReadyGen = gen;
        } catch (Throwable t) {
            LivePairCache.cancel();
            if (gen == liveCacheIndexGen) {
                liveCacheScan = null;
                liveCacheHits.clear();
                liveCacheReadyGen = gen;
            }
        }
    }

    private void scheduleLiveCacheConfirm(long photoId, long vid) {
        liveCacheExecutor.execute(() -> {
            try {
                LivePairCache.Scan scan = liveCacheScan;
                if (scan == null || liveCacheScanGen != liveCacheIndexGen) return;
                LivePairCache.Key requested = liveCacheRequested.get(photoId);
                if (requested == null) return;
                long token = liveCacheIndexGen;
                if (!Long.valueOf(vid).equals(liveVideoByImage.get(photoId))
                        || !Long.valueOf(photoId).equals(liveImageByVideo.get(vid))) return;
                String vol = idToVol.get(photoId);
                String vv = vol == null ? null : liveCacheVolVersions.get(vol);
                if (vv == null) return;
                String curVersion = MediaStore.getVersion(getApplicationContext(), vol);
                if (curVersion == null || !curVersion.equals(vv)) return;
                if (token != liveCacheIndexGen) return;
                LivePairCache.Row photo = liveRowOfMaps(photoId);
                LivePairCache.Row video = liveRowOfMaps(vid);
                LivePairCache.Key current = scan.key(photo, video, vv,
                        liveVideoByImage, liveImageByVideo);
                scan.confirm(requested, current, true, "paired", vid);
            } catch (Throwable ignored) {
            }
        });
    }

    private void finishLiveCache(long token) {
        liveCacheExecutor.execute(() -> {
            try {
                if (token != liveCacheIndexGen) return;
                LivePairCache.Scan scan = liveCacheScan;
                if (scan != null && liveCacheScanGen == token) scan.finish();
                liveCacheScan = null;
            } catch (Throwable ignored) {
                LivePairCache.cancel();
            }
        });
    }

    private String liveCacheHitsJson() {
        try {
            JSONObject o = new JSONObject();
            long idx = liveCacheIndexGen;
            boolean ready = liveCacheReadyGen == idx;
            o.put("ready", ready);
            o.put("token", idx);
            o.put("enabled", Boolean.TRUE.equals(liveCacheEnabledField));
            JSONArray hits = new JSONArray();
            if (ready) {
                for (Map.Entry<Long, Long> e : liveCacheHits.entrySet()) {
                    JSONArray p = new JSONArray();
                    p.put(e.getKey().longValue());
                    p.put(e.getValue().longValue());
                    hits.put(p);
                }
            }
            o.put("hits", hits);
            return o.toString();
        } catch (Throwable t) {
            return "{\"ready\":true,\"token\":0,\"enabled\":false,\"hits\":[]}";
        }
    }

    private void clearLiveCacheForPermission() {
        liveCacheIndexGen++;
        liveCacheReadyGen = liveCacheIndexGen;
        liveCacheScan = null;
        liveCacheHits.clear();
        liveCacheRequested.clear();
        liveCacheVolVersions.clear();
        liveCacheRows.clear();
        liveCachePairsV.clear();
        liveCachePairsI.clear();
        liveCacheExecutor.execute(() -> LivePairCache.clear(getNoBackupFilesDir()));
    }

    // vivo 等机型的实况照片是“同目录同名 jpg + mp4”成对存储（JPG 里没有 MotionPhoto 标记）。
    // 只在同一存储卷、同一相对目录、去扩展名同名、双方 DATE_TAKEN 均有效且时间接近、唯一候选时建立配对（不采用 DATE_ADDED 推断）；
    // 时长 > 0 且 <= 15 秒的短视频才当作实况视频，避免误隐藏同名普通视频或缺失时长的视频。
    private void rebuildLivePairs() {
        liveVideoByImage.clear();
        liveImageByVideo.clear();
        Map<String, List<Long>> imagesByKey = new HashMap<>();
        for (Map.Entry<Long, String> e : idToName.entrySet()) {
            long uid = e.getKey();
            if ((uid & 1L) != 0L) continue;
            String low = e.getValue() == null ? "" : e.getValue().toLowerCase(Locale.ROOT);
            int dot = low.lastIndexOf('.');
            if (dot <= 0) continue;
            String ext = low.substring(dot + 1);
            if (!ext.equals("jpg") && !ext.equals("jpeg")) continue;
            String path = idToPath.get(uid);
            path = path == null ? "" : path.trim().replace('\\', '/').toLowerCase(Locale.ROOT);
            while (path.endsWith("/")) path = path.substring(0, path.length() - 1);
            String vol = idToVol.get(uid);
            vol = vol == null ? "" : vol.trim().toLowerCase(Locale.ROOT);
            Long date = idToTaken.get(uid);
            if (path.isEmpty() || vol.isEmpty() || date == null || date.longValue() <= 0L) continue;
            String key = vol + "|" + path + "|" + low.substring(0, dot);
            List<Long> list = imagesByKey.get(key);
            if (list == null) { list = new ArrayList<>(); imagesByKey.put(key, list); }
            list.add(uid);
        }
        if (imagesByKey.isEmpty()) return;
        Map<String, List<Long>> videosByKey = new HashMap<>();
        for (Map.Entry<Long, String> e : idToName.entrySet()) {
            long uid = e.getKey();
            if ((uid & 1L) == 0L) continue;
            Long dur = idToDur.get(uid);
            if (dur == null || dur.longValue() <= 0L || dur.longValue() > 15000L) continue;
            String low = e.getValue() == null ? "" : e.getValue().toLowerCase(Locale.ROOT);
            int dot = low.lastIndexOf('.');
            if (dot <= 0) continue;
            String ext = low.substring(dot + 1);
            if (!ext.equals("mp4") && !ext.equals("mov")) continue;
            String path = idToPath.get(uid);
            path = path == null ? "" : path.trim().replace('\\', '/').toLowerCase(Locale.ROOT);
            while (path.endsWith("/")) path = path.substring(0, path.length() - 1);
            String vol = idToVol.get(uid);
            vol = vol == null ? "" : vol.trim().toLowerCase(Locale.ROOT);
            Long date = idToTaken.get(uid);
            if (path.isEmpty() || vol.isEmpty() || date == null || date.longValue() <= 0L) continue;
            String key = vol + "|" + path + "|" + low.substring(0, dot);
            List<Long> imgs = imagesByKey.get(key);
            if (imgs == null || imgs.size() != 1) continue;
            List<Long> list = videosByKey.get(key);
            if (list == null) { list = new ArrayList<>(); videosByKey.put(key, list); }
            list.add(uid);
        }
        for (Map.Entry<String, List<Long>> e : videosByKey.entrySet()) {
            List<Long> vids = e.getValue();
            if (vids == null || vids.size() != 1) continue;
            List<Long> imgs = imagesByKey.get(e.getKey());
            if (imgs == null || imgs.size() != 1) continue;
            long img = imgs.get(0).longValue();
            long vid = vids.get(0).longValue();
            Long idt = idToTaken.get(img);
            Long vdt = idToTaken.get(vid);
            if (idt == null || vdt == null) continue;
            long diff = idt.longValue() - vdt.longValue();
            if (diff < 0) diff = -diff;
            if (diff > 5000L) continue;
            liveVideoByImage.put(img, vid);
            liveImageByVideo.put(vid, img);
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

    private void showToast(final String msg) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try { Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) {}
            }
        });
    }

    private static final String[] GALLERY_PACKAGES = {
            "com.vivo.gallery", "com.android.gallery3d", "com.miui.gallery",
            "com.google.android.apps.photos", "com.coloros.gallery3d", "com.oppo.gallery3d",
            "com.sec.android.gallery3d", "com.samsung.android.gallery3d",
            "com.huawei.photos", "com.huawei.gallery", "com.oneplus.gallery"
    };

    // 打开前核对这个 id 仍然指向同一份媒体，避免媒体被删除或重建后打开到别的照片。
    private String verifyMedia(long id, Uri uri) {
        Cursor c = null;
        try {
            String[] proj = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.SIZE };
            c = getContentResolver().query(uri, proj, null, null, null);
            if (c == null) return "无法打开：无法读取这张媒体";
            if (!c.moveToFirst()) return "无法打开：这张媒体已不存在或被移动";
            String wantName = idToName.get(id);
            long wantSize = idToSize.containsKey(id) ? idToSize.get(id) : -1L;
            int iName = c.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
            int iSize = c.getColumnIndex(MediaStore.MediaColumns.SIZE);
            String gotName = iName >= 0 ? c.getString(iName) : null;
            long gotSize = iSize >= 0 && !c.isNull(iSize) ? c.getLong(iSize) : -1L;
            if (wantName != null && !wantName.isEmpty() && gotName != null && !gotName.isEmpty() && !wantName.equals(gotName)) {
                return "无法打开：媒体已变更，请返回刷新相册后重试";
            }
            if (wantSize > 0 && gotSize > 0 && wantSize != gotSize) {
                return "无法打开：媒体已变更，请返回刷新相册后重试";
            }
            return null;
        } catch (Throwable e) {
            Log.w(TAG, "verifyMedia failed", e);
            return "无法打开：无法确认这张媒体";
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
        }
    }

    // 优先直接交给系统相册；部分“图像查看”类小工具解析不到 MediaStore id 时会回退显示它自己的最新照片。
    private ResolveInfo pickSystemViewer(Intent i) {
        try {
            PackageManager pm = getPackageManager();
            List<ResolveInfo> list = pm.queryIntentActivities(i, PackageManager.MATCH_DEFAULT_ONLY);
            if (list == null || list.isEmpty()) return null;
            for (String pkg : GALLERY_PACKAGES) {
                for (ResolveInfo r : list) {
                    if (r.activityInfo != null && pkg.equals(r.activityInfo.packageName)) return r;
                }
            }
            for (ResolveInfo r : list) {
                String pn = r.activityInfo == null || r.activityInfo.packageName == null
                        ? "" : r.activityInfo.packageName.toLowerCase(Locale.ROOT);
                if (pn.contains("gallery") || pn.contains("photos")) return r;
            }
        } catch (Throwable e) {
            Log.w(TAG, "pickSystemViewer failed", e);
        }
        return null;
    }

    // ---------- trash state verification (Bug04) ----------

    private JSONObject trashItemJson(long uid, long group, boolean paired) {
        JSONObject o = new JSONObject();
        try {
            long raw = uid >> 1;
            int t = (uid & 1L) == 1L ? 3 : 1;
            Uri u = uriFor(uid);
            o.put("uid", uid);
            o.put("group", group);
            o.put("paired", paired);
            o.put("t", t);
            o.put("rawId", raw);
            o.put("s", idToSize.containsKey(uid) ? idToSize.get(uid) : 0L);
            o.put("n", idToName.containsKey(uid) ? idToName.get(uid) : "");
            o.put("p", idToPath.containsKey(uid) ? idToPath.get(uid) : "");
            o.put("v", idToVol.containsKey(uid) ? idToVol.get(uid) : "");
            o.put("uri", u == null ? "" : u.toString());
        } catch (Throwable ignored) {}
        return o;
    }

    private File dirForVolume(String vol) {
        if (vol == null || vol.isEmpty() || "external_primary".equals(vol)) {
            return Environment.getExternalStorageDirectory();
        }
        try {
            StorageManager sm = (StorageManager) getSystemService(Context.STORAGE_SERVICE);
            if (sm != null) {
                List<StorageVolume> vols = sm.getStorageVolumes();
                for (StorageVolume v : vols) {
                    if (v != null && vol.equals(v.getMediaStoreVolumeName())) {
                        File d = v.getDirectory();
                        if (d != null) return d;
                    }
                }
            }
        } catch (Throwable ignored) {}
        return Environment.getExternalStorageDirectory();
    }

    private long statFreeBytes(String vol) {
        try {
            StatFs sf = new StatFs(dirForVolume(vol).getAbsolutePath());
            return sf.getAvailableBytes();
        } catch (Throwable t) { return -1L; }
    }

    private long statTotalBytes(String vol) {
        try {
            StatFs sf = new StatFs(dirForVolume(vol).getAbsolutePath());
            return sf.getTotalBytes();
        } catch (Throwable t) { return -1L; }
    }

    private JSONObject captureFree(JSONArray items) {
        JSONObject free = new JSONObject();
        try {
            HashSet<String> vols = new HashSet<>();
            vols.add("external_primary");
            if (items != null) {
                for (int i = 0; i < items.length(); i++) {
                    String v = items.optJSONObject(i) == null ? "" : items.optJSONObject(i).optString("v", "");
                    if (!v.isEmpty()) vols.add(v);
                }
            }
            for (String v : vols) {
                JSONObject o = new JSONObject();
                o.put("before", statFreeBytes(v));
                o.put("totalBefore", statTotalBytes(v));
                free.put(v, o);
            }
        } catch (Throwable ignored) {}
        return free;
    }

    private int colIdx(Cursor c, String col) {
        try { return c.getColumnIndex(col); } catch (Throwable t) { return -1; }
    }

    private String colStr(Cursor c, String col) {
        try {
            int i = colIdx(c, col);
            if (i < 0 || c.isNull(i)) return "";
            String s = c.getString(i);
            return s == null ? "" : s;
        } catch (Throwable t) { return ""; }
    }

    private long colLong(Cursor c, String col, long def) {
        try {
            int i = colIdx(c, col);
            if (i < 0 || c.isNull(i)) return def;
            return c.getLong(i);
        } catch (Throwable t) { return def; }
    }

    private void fillProbe(JSONObject r, Cursor c) {
        try {
            String nm = colStr(c, MediaStore.MediaColumns.DISPLAY_NAME);
            if (!nm.isEmpty()) r.put("nameNow", nm);
            long sz = colLong(c, MediaStore.MediaColumns.SIZE, -1L);
            if (sz >= 0) r.put("sizeNow", sz);
            String p = colStr(c, MediaStore.MediaColumns.RELATIVE_PATH);
            if (!p.isEmpty()) r.put("pathNow", p);
            String v = colStr(c, MediaStore.MediaColumns.VOLUME_NAME);
            if (!v.isEmpty()) r.put("volumeNow", v);
            String owner = colStr(c, MediaStore.MediaColumns.OWNER_PACKAGE_NAME);
            if (!owner.isEmpty()) r.put("owner", owner);
            int iTr = colIdx(c, MediaStore.MediaColumns.IS_TRASHED);
            if (iTr >= 0 && !c.isNull(iTr)) {
                int tv = c.getInt(iTr);
                r.put("trashed", tv);
                r.put("state", tv == 1 ? "trashed" : (tv == 0 ? "exists" : "unknown"));
            }
            int iExp = colIdx(c, MediaStore.MediaColumns.DATE_EXPIRES);
            if (iExp >= 0 && !c.isNull(iExp)) r.put("expires", c.getLong(iExp));
        } catch (Throwable ignored) {}
    }

    // 逐项核对单个媒体 uri 的系统状态：trashed / exists / missing / unknown。
    private JSONObject probeUri(Uri uri) {
        JSONObject r = new JSONObject();
        Cursor c = null;
        Cursor c2 = null;
        try {
            r.put("state", "unknown");
            if (uri == null) { r.put("note", "无效的媒体地址"); return r; }
            String[] proj = {
                    MediaStore.MediaColumns._ID,
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.SIZE,
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    MediaStore.MediaColumns.VOLUME_NAME,
                    MediaStore.MediaColumns.IS_TRASHED,
                    MediaStore.MediaColumns.DATE_EXPIRES,
                    MediaStore.MediaColumns.OWNER_PACKAGE_NAME
            };
            Bundle qa = new Bundle();
            qa.putInt(MediaStore.QUERY_ARG_MATCH_TRASHED, MediaStore.MATCH_INCLUDE);
            boolean includeOk = false;
            try {
                c = getContentResolver().query(uri, proj, qa, null);
                includeOk = true;
            } catch (Throwable e1) {
                try {
                    String[] proj2 = {
                            MediaStore.MediaColumns._ID,
                            MediaStore.MediaColumns.DISPLAY_NAME,
                            MediaStore.MediaColumns.SIZE,
                            MediaStore.MediaColumns.RELATIVE_PATH,
                            MediaStore.MediaColumns.VOLUME_NAME,
                            MediaStore.MediaColumns.IS_TRASHED
                    };
                    c = getContentResolver().query(uri, proj2, qa, null);
                    includeOk = true;
                    r.put("note", "系统不支持部分字段，已用简化字段核对");
                } catch (Throwable e2) {
                    r.put("note", "回收站筛选查询失败: " + e2);
                }
            }
            if (includeOk && c != null) {
                if (c.moveToFirst()) {
                    fillProbe(r, c);
                    if (!r.has("state") || "unknown".equals(r.optString("state", "unknown"))) {
                        if (!r.has("trashed")) {
                            r.put("state", "unknown");
                            r.put("note", "系统未返回 IS_TRASHED 状态字段");
                        }
                    }
                } else {
                    r.put("state", "missing");
                    r.put("note", "包含回收站的查询也找不到该媒体");
                }
            } else {
                try {
                    String[] proj3 = {
                            MediaStore.MediaColumns._ID,
                            MediaStore.MediaColumns.DISPLAY_NAME,
                            MediaStore.MediaColumns.SIZE,
                            MediaStore.MediaColumns.RELATIVE_PATH,
                            MediaStore.MediaColumns.VOLUME_NAME
                    };
                    c2 = getContentResolver().query(uri, proj3, null, null, null);
                    if (c2 != null && c2.moveToFirst()) {
                        fillProbe(r, c2);
                        r.put("state", "exists");
                        r.put("note", "系统不支持回收站筛选，普通查询可见");
                    } else {
                        r.put("state", "unknown");
                        r.put("note", "系统不支持回收站筛选，且普通查询不可见，无法确认状态");
                    }
                } catch (Throwable e3) {
                    r.put("state", "unknown");
                    r.put("note", "核验查询失败: " + e3);
                }
            }
        } catch (Throwable t) {
            try { r.put("state", "unknown"); r.put("note", "核验异常: " + t); } catch (Throwable ignored) {}
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
            if (c2 != null) { try { c2.close(); } catch (Throwable ignored) {} }
        }
        return r;
    }

    private String verifyTrashReport(String itemsJson, String beforeJson) {
        JSONObject report = new JSONObject();
        try {
            report.put("supported", true);
            report.put("time", System.currentTimeMillis());
            report.put("method", "逐项以 MediaStore QUERY_ARG_MATCH_TRASHED=MATCH_INCLUDE 核对 IS_TRASHED；系统确认结果 RESULT_OK 仅表示确认框通过");
            JSONArray itemsIn = new JSONArray(itemsJson == null || itemsJson.isEmpty() ? "[]" : itemsJson);
            JSONArray itemsOut = new JSONArray();
            JSONObject counts = new JSONObject();
            long cTr = 0, cEx = 0, cMi = 0, cUn = 0;
            long sTr = 0, sEx = 0, sMi = 0, sUn = 0;
            for (int i = 0; i < itemsIn.length(); i++) {
                JSONObject in = itemsIn.optJSONObject(i);
                if (in == null) continue;
                JSONObject out = new JSONObject();
                out.put("uid", in.optLong("uid", 0));
                out.put("group", in.optLong("group", 0));
                out.put("paired", in.optBoolean("paired", false));
                out.put("t", in.optInt("t", 1));
                out.put("rawId", in.optLong("rawId", 0));
                out.put("n", in.optString("n", ""));
                out.put("p", in.optString("p", ""));
                out.put("v", in.optString("v", ""));
                long origSize = in.optLong("s", 0);
                out.put("s", origSize);
                JSONObject pr = probeUri(Uri.parse(in.optString("uri", "")));
                String st = pr.optString("state", "unknown");
                if (!"trashed".equals(st) && !"exists".equals(st) && !"missing".equals(st)) st = "unknown";
                out.put("state", st);
                out.put("note", pr.optString("note", ""));
                if (pr.has("expires")) out.put("expires", pr.optLong("expires", 0));
                if (pr.has("owner")) out.put("owner", pr.optString("owner", ""));
                if (pr.has("nameNow")) out.put("nameNow", pr.optString("nameNow", ""));
                if (pr.has("pathNow")) out.put("pathNow", pr.optString("pathNow", ""));
                long sz = origSize;
                if (sz <= 0 && pr.has("sizeNow")) sz = pr.optLong("sizeNow", 0);
                out.put("sizeForStats", sz);
                if ("trashed".equals(st)) { cTr++; sTr += sz; }
                else if ("exists".equals(st)) { cEx++; sEx += sz; }
                else if ("missing".equals(st)) { cMi++; sMi += sz; }
                else { cUn++; sUn += sz; }
                itemsOut.put(out);
            }
            // 按用户选择的原始项目分组（成对实况的图片+视频属于同一 group）
            LinkedHashMap<Long, JSONArray> gm = new LinkedHashMap<>();
            for (int i = 0; i < itemsOut.length(); i++) {
                JSONObject it = itemsOut.getJSONObject(i);
                long g = it.optLong("group", 0);
                JSONArray ga = gm.get(g);
                if (ga == null) { ga = new JSONArray(); gm.put(g, ga); }
                ga.put(it);
            }
            JSONArray groups = new JSONArray();
            long selectedSize = 0, gTr = 0, gEx = 0, gMi = 0, gUn = 0, gPa = 0;
            for (Map.Entry<Long, JSONArray> e : gm.entrySet()) {
                JSONArray ga = e.getValue();
                int nTr = 0, nEx = 0, nMi = 0, nUn = 0;
                long gsize = 0, gsizeAll = 0;
                for (int i = 0; i < ga.length(); i++) {
                    JSONObject it = ga.getJSONObject(i);
                    String st = it.optString("state", "unknown");
                    if ("trashed".equals(st)) nTr++;
                    else if ("exists".equals(st)) nEx++;
                    else if ("missing".equals(st)) nMi++;
                    else nUn++;
                    long sz = it.optLong("sizeForStats", 0);
                    gsizeAll += sz;
                    if (!it.optBoolean("paired", false)) gsize += sz;
                }
                if (gsize <= 0) gsize = gsizeAll;
                String gst;
                if (nTr == ga.length() && ga.length() > 0) gst = "trashed";
                else if (nEx == ga.length() && ga.length() > 0) gst = "exists";
                else if (nMi == ga.length() && ga.length() > 0) gst = "missing";
                else if (nUn == ga.length() && ga.length() > 0) gst = "unknown";
                else gst = "partial";
                if ("trashed".equals(gst)) gTr++;
                else if ("exists".equals(gst)) gEx++;
                else if ("missing".equals(gst)) gMi++;
                else if ("unknown".equals(gst)) gUn++;
                else gPa++;
                selectedSize += gsize;
                JSONObject go = new JSONObject();
                go.put("id", e.getKey());
                go.put("state", gst);
                go.put("size", gsize);
                go.put("items", ga.length());
                groups.put(go);
            }
            counts.put("items", itemsOut.length());
            counts.put("trashed", cTr);
            counts.put("exists", cEx);
            counts.put("missing", cMi);
            counts.put("unknown", cUn);
            counts.put("groups", groups.length());
            counts.put("groupsTrashed", gTr);
            counts.put("groupsExists", gEx);
            counts.put("groupsMissing", gMi);
            counts.put("groupsUnknown", gUn);
            counts.put("groupsPartial", gPa);
            report.put("counts", counts);
            report.put("groups", groups);
            report.put("items", itemsOut);
            JSONObject sizes = new JSONObject();
            sizes.put("selected", selectedSize);
            sizes.put("trashed", sTr);
            sizes.put("exists", sEx);
            sizes.put("missing", sMi);
            sizes.put("unknown", sUn);
            sizes.put("trashedStillOccupies", sTr);
            sizes.put("note", "大小按删除前记录估算；移入系统回收站的项目仍占用存储，只有系统真正删除后才释放");
            report.put("sizes", sizes);
            JSONObject free = new JSONObject();
            JSONObject beforeMap = new JSONObject(beforeJson == null || beforeJson.isEmpty() ? "{}" : beforeJson);
            java.util.Iterator<String> keys = beforeMap.keys();
            while (keys.hasNext()) {
                String vol = keys.next();
                JSONObject b = beforeMap.optJSONObject(vol);
                long bf = b == null ? -1L : b.optLong("before", -1L);
                long bt = b == null ? -1L : b.optLong("totalBefore", -1L);
                long af = statFreeBytes(vol);
                long at = statTotalBytes(vol);
                JSONObject fo = new JSONObject();
                fo.put("before", bf);
                fo.put("after", af);
                fo.put("totalBefore", bt);
                fo.put("totalAfter", at);
                if (bf >= 0 && af >= 0) fo.put("delta", af - bf); else fo.put("delta", JSONObject.NULL);
                free.put(vol, fo);
                if ("external_primary".equals(vol)) {
                    report.put("freeBefore", bf);
                    report.put("freeAfter", af);
                    if (bf >= 0 && af >= 0) report.put("freeDelta", af - bf); else report.put("freeDelta", JSONObject.NULL);
                }
            }
            report.put("free", free);
            report.put("note", "媒体库查不到的项目不等于已永久删除；标记为 missing/unknown 的项需再次核实，不能当作已释放空间。");
            return report.toString();
        } catch (Throwable t) {
            try {
                report.put("supported", false);
                report.put("error", String.valueOf(t));
            } catch (Throwable ignored) {}
            return report.toString();
        }
    }

    // DATA-002: invalidate an unsubmitted request on reload, permission change or pause.
    private final java.util.concurrent.atomic.AtomicLong trashEpoch = new java.util.concurrent.atomic.AtomicLong();
    private final java.util.concurrent.atomic.AtomicBoolean checkingTrash = new java.util.concurrent.atomic.AtomicBoolean();
    private final Object trashIndexGate = new Object();
    private volatile boolean rebuildingTrashIndex;

    private static final String[] TRASH_PROJECTION = {
            MediaStore.MediaColumns._ID, MediaStore.MediaColumns.VOLUME_NAME,
            MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.RELATIVE_PATH,
            MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.MIME_TYPE,
            MediaStore.MediaColumns.DATE_TAKEN, MediaStore.MediaColumns.DATE_ADDED,
            MediaStore.MediaColumns.IS_TRASHED, MediaStore.MediaColumns.IS_PENDING
    };

    private final class TrashTarget {
        final long uid;
        final int type;
        final String name, path, volume, mime;
        final Long size, date;
        final Uri uri;

        TrashTarget(long id) {
            uid = id;
            type = (id & 1L) == 1L ? 3 : 1;
            name = idToName.get(id);
            path = idToPath.get(id);
            volume = idToVol.get(id);
            mime = idToMime.get(id);
            size = idToSize.get(id);
            date = idToDate.get(id);
            if (uid <= 0 || uid > 9007199254740991L || name == null || name.isEmpty()
                    || path == null || volume == null || volume.isEmpty() || mime == null || mime.isEmpty()
                    || size == null || size < 0 || date == null || date <= 0 || !stillIndexed()) {
                throw new IllegalArgumentException("Unverified media identity");
            }
            Uri collection = type == 3 ? MediaStore.Video.Media.getContentUri(volume)
                    : MediaStore.Images.Media.getContentUri(volume);
            uri = ContentUris.withAppendedId(collection, uid >> 1);
        }

        boolean stillIndexed() {
            return Integer.valueOf(type).equals(idToType.get(uid))
                    && name.equals(idToName.get(uid)) && path.equals(idToPath.get(uid))
                    && volume.equals(idToVol.get(uid)) && mime.equals(idToMime.get(uid))
                    && size.equals(idToSize.get(uid)) && date.equals(idToDate.get(uid));
        }

        boolean matchesMediaStore() {
            try (Cursor c = getContentResolver().query(uri, TRASH_PROJECTION, null, null, null)) {
                if (c == null || !c.moveToFirst()) return false;
                long taken = colLong(c, MediaStore.MediaColumns.DATE_TAKEN, 0);
                long stamp = taken > 0 ? taken : colLong(c, MediaStore.MediaColumns.DATE_ADDED, -1) * 1000L;
                return colLong(c, MediaStore.MediaColumns._ID, -1) == (uid >> 1)
                        && colLong(c, MediaStore.MediaColumns.IS_TRASHED, -1) == 0
                        && colLong(c, MediaStore.MediaColumns.IS_PENDING, -1) == 0
                        && volume.equals(colStr(c, MediaStore.MediaColumns.VOLUME_NAME))
                        && name.equals(colStr(c, MediaStore.MediaColumns.DISPLAY_NAME))
                        && path.equals(colStr(c, MediaStore.MediaColumns.RELATIVE_PATH))
                        && mime.equals(colStr(c, MediaStore.MediaColumns.MIME_TYPE))
                        && size == colLong(c, MediaStore.MediaColumns.SIZE, -1)
                        && date == stamp && !c.moveToNext();
            }
        }
    }

    private boolean trashContextValid(long epoch, String permission) {
        return resumed && !isFinishing() && !isDestroyed() && !rebuildingTrashIndex
                && trashEpoch.get() == epoch && pendingTrashIds == null
                && ("full".equals(permission) || "partial".equals(permission))
                && permission.equals(permissionState());
    }

    private void rejectTrash(String ids) {
        checkingTrash.set(false);
        pendingTrashBindings = null;
        notifyTrash(false, ids, null);
    }

    private void verifyTrashSelection(String ids, long epoch, String permission) {
        try {
            JSONArray arr = new JSONArray(ids);
            if (arr.length() == 0 || !trashContextValid(epoch, permission)) {
                rejectTrash(ids);
                return;
            }
            ArrayList<TrashTarget> targets = new ArrayList<>();
            ArrayList<Uri> uris = new ArrayList<>();
            HashSet<Long> seen = new HashSet<>();
            JSONArray items = new JSONArray();
            JSONArray storyBindings = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                long id = arr.getLong(i);
                if (!seen.add(id) || trashEpoch.get() != epoch) {
                    rejectTrash(ids);
                    return;
                }
                TrashTarget target = new TrashTarget(id);
                if (!target.matchesMediaStore()) {
                    rejectTrash(ids);
                    return;
                }
                targets.add(target);
                uris.add(target.uri);
                items.put(trashItemJson(id, id, false));
                if (storyStore != null && target.type == 1) {
                    String binding = storyStore.captureBinding(target.volume, target.uid >> 1, true);
                    if (binding != null && !binding.isEmpty()) {
                        JSONObject bo = new JSONObject(binding);
                        bo.put("vol", target.volume);
                        bo.put("raw", target.uid >> 1);
                        storyBindings.put(bo);
                    }
                }
            }
            final String bindingsJson = storyBindings.toString();
            String before = captureFree(items).toString();
            String report = items.toString();
            runOnUiThread(() -> {
                try {
                    synchronized (trashIndexGate) {
                        if (!trashContextValid(epoch, permission)) {
                            rejectTrash(ids);
                            return;
                        }
                        for (TrashTarget target : targets) {
                            if (!target.stillIndexed()) {
                                rejectTrash(ids);
                                return;
                            }
                        }
                        PendingIntent pi = MediaStore.createTrashRequest(getContentResolver(), uris, true);
                        pendingTrashIds = ids;
                        pendingTrashItems = report;
                        pendingTrashBefore = before;
                        pendingTrashBindings = bindingsJson;
                        startIntentSenderForResult(pi.getIntentSender(), REQ_TRASH, null, 0, 0, 0);
                    }
                    checkingTrash.set(false);
                } catch (Exception e) {
                    pendingTrashIds = null;
                    pendingTrashItems = null;
                    pendingTrashBefore = null;
                    pendingTrashBindings = null;
                    rejectTrash(ids);
                }
            });
        } catch (Exception e) {
            rejectTrash(ids);
        }
    }

    private void doTrash(final String idsJson) {
        if (!checkingTrash.compareAndSet(false, true)) return;
        try {
            long epoch = trashEpoch.get();
            String permission = permissionState();
            if (!trashContextValid(epoch, permission)) {
                rejectTrash(idsJson);
                return;
            }
            new Thread(() -> verifyTrashSelection(idsJson, epoch, permission), "TrashCheck").start();
        } catch (Exception e) {
            rejectTrash(idsJson);
        }
    }

    private void notifyTrash(final boolean ok, final String idsJson, final String reportJson) {
        final String js = "window.onTrashResult && window.onTrashResult(" + ok + ","
                + JSONObject.quote(idsJson == null ? "[]" : idsJson) + ","
                + JSONObject.quote(reportJson == null ? "" : reportJson) + ")";
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override public void run() {
                try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {}
            }
        });
    }

    // ---------- system trash list / restore (Bug04) ----------

    private String listSystemTrashJson() {
        JSONObject res = new JSONObject();
        try {
            res.put("supported", Build.VERSION.SDK_INT >= 30);
            if (Build.VERSION.SDK_INT < 30) {
                res.put("error", "当前 Android 版本不支持回收站查询");
                res.put("items", new JSONArray());
                res.put("total", 0);
                res.put("totalSize", 0L);
                return res.toString();
            }
            JSONArray items = new JSONArray();
            long totalSize = 0;
            synchronized (purgeLock) { purgeTokens.clear(); purgeBatches.clear(); }
            List<PurgeSnapshot> eligible = new ArrayList<>();
            String[] tables = {
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI.toString(),
                    MediaStore.Video.Media.EXTERNAL_CONTENT_URI.toString()
            };
            boolean anyError = false;
            String errText = "";
            String[] proj = {
                    MediaStore.MediaColumns._ID,
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.SIZE,
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    MediaStore.MediaColumns.VOLUME_NAME,
                    MediaStore.MediaColumns.DATE_EXPIRES,
                    MediaStore.MediaColumns.IS_TRASHED,
                    MediaStore.MediaColumns.OWNER_PACKAGE_NAME,
                    MediaStore.MediaColumns.DATE_ADDED,
                    MediaStore.MediaColumns.DATE_TAKEN,
                    MediaStore.MediaColumns.MIME_TYPE,
                    MediaStore.MediaColumns.GENERATION_ADDED,
                    MediaStore.MediaColumns.GENERATION_MODIFIED
            };
            String[] proj2 = {
                    MediaStore.MediaColumns._ID,
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.SIZE,
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    MediaStore.MediaColumns.VOLUME_NAME,
                    MediaStore.MediaColumns.IS_TRASHED,
                    MediaStore.MediaColumns.DATE_ADDED,
                    MediaStore.MediaColumns.DATE_TAKEN,
                    MediaStore.MediaColumns.MIME_TYPE,
                    MediaStore.MediaColumns.GENERATION_ADDED,
                    MediaStore.MediaColumns.GENERATION_MODIFIED
            };
            String[] proj3 = {
                    MediaStore.MediaColumns._ID,
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.SIZE,
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    MediaStore.MediaColumns.VOLUME_NAME,
                    MediaStore.MediaColumns.IS_TRASHED,
                    MediaStore.MediaColumns.DATE_EXPIRES,
                    MediaStore.MediaColumns.DATE_ADDED,
                    MediaStore.MediaColumns.DATE_TAKEN,
                    MediaStore.MediaColumns.MIME_TYPE
            };
            String[] proj4 = {
                    MediaStore.MediaColumns._ID,
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.SIZE,
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    MediaStore.MediaColumns.VOLUME_NAME,
                    MediaStore.MediaColumns.IS_TRASHED,
                    MediaStore.MediaColumns.DATE_ADDED,
                    MediaStore.MediaColumns.DATE_TAKEN,
                    MediaStore.MediaColumns.MIME_TYPE
            };
            for (int ti = 0; ti < 2; ti++) {
                boolean video = ti == 1;
                Uri base = Uri.parse(tables[ti]);
                Cursor c = null;
                try {
                    Bundle qa = new Bundle();
                    qa.putInt(MediaStore.QUERY_ARG_MATCH_TRASHED, MediaStore.MATCH_ONLY);
                    try {
                        c = getContentResolver().query(base, proj, qa, null);
                    } catch (Throwable e1) {
                        try {
                            c = getContentResolver().query(base, proj2, qa, null);
                        } catch (Throwable e2) {
                            try {
                                c = getContentResolver().query(base, proj3, qa, null);
                            } catch (Throwable e3) {
                                c = getContentResolver().query(base, proj4, qa, null);
                            }
                        }
                    }
                    if (c == null) { anyError = true; errText = "系统媒体库没有返回数据"; continue; }
                    while (c.moveToNext()) {
                        int iTr = colIdx(c, MediaStore.MediaColumns.IS_TRASHED);
                        int trashed = (iTr >= 0 && !c.isNull(iTr)) ? c.getInt(iTr) : -1;
                        if (trashed == 0) continue;
                        long rawId = colLong(c, MediaStore.MediaColumns._ID, -1L);
                        if (rawId < 0) continue;
                        long sizeKnown = colLong(c, MediaStore.MediaColumns.SIZE, -1L);
                        long size = sizeKnown < 0 ? 0L : sizeKnown;
                        String name = colStr(c, MediaStore.MediaColumns.DISPLAY_NAME);
                        String volume = colStr(c, MediaStore.MediaColumns.VOLUME_NAME);
                        String mime = colStr(c, MediaStore.MediaColumns.MIME_TYPE);
                        long genAdded = colLong(c, MediaStore.MediaColumns.GENERATION_ADDED, -1L);
                        long genModified = colLong(c, MediaStore.MediaColumns.GENERATION_MODIFIED, -1L);
                        String volumeVersion = volumeVersionFor(volume);
                        String rel = colStr(c, MediaStore.MediaColumns.RELATIVE_PATH);
                        String owner = colStr(c, MediaStore.MediaColumns.OWNER_PACKAGE_NAME);
                        long uid = (rawId << 1) | (video ? 1L : 0L);
                        JSONObject o = new JSONObject();
                        o.put("uid", uid);
                        o.put("t", video ? 3 : 1);
                        o.put("rawId", rawId);
                        o.put("n", name);
                        o.put("s", size);
                        o.put("p", rel);
                        o.put("v", volume);
                        o.put("owner", owner);
                        o.put("m", mime);
                        o.put("expires", colLong(c, MediaStore.MediaColumns.DATE_EXPIRES, 0L));
                        long da = colLong(c, MediaStore.MediaColumns.DATE_ADDED, 0L);
                        long dt = colLong(c, MediaStore.MediaColumns.DATE_TAKEN, 0L);
                        o.put("d", dt > 0 ? dt : da * 1000L);
                        // 只有身份快照完整时才下发一次性彻底删除标记（tk）。
                        if (trashed == 1 && sizeKnown >= 0 && genAdded >= 0 && genModified >= 0
                                && !volumeVersion.isEmpty() && !name.isEmpty() && !volume.isEmpty() && !mime.isEmpty()) {
                            String tk = newPurgeToken();
                            PurgeSnapshot sn = new PurgeSnapshot(tk, uid, rawId, video, volume, name, sizeKnown, mime,
                                    genAdded, genModified, volumeVersion, rel, dt, da);
                            synchronized (purgeLock) { purgeTokens.put(tk, sn); }
                            eligible.add(sn);
                            o.put("tk", tk);
                        }
                        items.put(o);
                        totalSize += size;
                    }
                } catch (Throwable e) {
                    anyError = true;
                    errText = String.valueOf(e);
                    Log.w(TAG, "listSystemTrash query failed", e);
                } finally {
                    if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
                }
            }
            // 一键批量仅在图片、视频两表均完整读取且行身份完整时下发；查询异常或降级投影不下发。
            if (!anyError && !eligible.isEmpty()) {
                String batchTk = newPurgeToken();
                synchronized (purgeLock) { purgeBatches.put(batchTk, eligible); }
                res.put("batchTk", batchTk);
                res.put("batchCount", eligible.size());
            }
            res.put("supported", !anyError || items.length() > 0 || errText.isEmpty());
            if (anyError) res.put("warning", errText);
            res.put("items", items);
            res.put("total", items.length());
            res.put("totalSize", totalSize);
            res.put("package", getPackageName());
            res.put("note", "这里只列出系统媒体库允许本应用看到的已回收媒体（可能包括本应用提交的项，也可能不包含其他应用或系统相册放入回收站的内容）。回收站中的项目仍占用存储空间。");
            return res.toString();
        } catch (Throwable t) {
            try {
                res.put("supported", false);
                res.put("error", String.valueOf(t));
                res.put("items", new JSONArray());
                res.put("total", 0);
                res.put("totalSize", 0L);
            } catch (Throwable ignored) {}
            return res.toString();
        }
    }

    // ---------- permanent delete from system trash (single item) ----------
    private static final class PurgeSnapshot {
        final String token;
        final long uid;
        final long rawId;
        final boolean video;
        final String volume;
        final String name;
        final long size;
        final String mime;
        final long generationAdded;
        final long generationModified;
        final String volumeVersion;
        final String relPath;
        final long dateTaken;
        final long dateAdded;
        volatile String storyRid = "";
        volatile long storyRev = -1L;

        PurgeSnapshot(String token, long uid, long rawId, boolean video, String volume, String name, long size, String mime,
                      long generationAdded, long generationModified, String volumeVersion,
                      String relPath, long dateTaken, long dateAdded) {
            this.token = token;
            this.uid = uid;
            this.rawId = rawId;
            this.video = video;
            this.volume = volume;
            this.name = name;
            this.size = size;
            this.mime = mime;
            this.generationAdded = generationAdded;
            this.generationModified = generationModified;
            this.volumeVersion = volumeVersion == null ? "" : volumeVersion;
            this.relPath = relPath == null ? "" : relPath;
            this.dateTaken = dateTaken;
            this.dateAdded = dateAdded;
        }
    }

    private String newPurgeToken() {
        byte[] b = new byte[16];
        purgeRandom.nextBytes(b);
        StringBuilder sb = new StringBuilder(32);
        for (int i = 0; i < b.length; i++) sb.append(String.format(Locale.US, "%02x", b[i] & 0xFF));
        return sb.toString();
    }

    private Uri purgeRowUri(PurgeSnapshot sn) {
        Uri collection = sn.video ? MediaStore.Video.Media.getContentUri(sn.volume) : MediaStore.Images.Media.getContentUri(sn.volume);
        return ContentUris.withAppendedId(collection, sn.rawId);
    }

    // 申请系统彻底删除前重读逐项身份与回收标记；返回空串表示通过，否则为拒绝原因。
    private String verifyPurgeSnapshot(PurgeSnapshot sn) {
        Cursor c = null;
        try {
            if (sn == null) return "缺少这一项的核对信息，未执行删除";
            if (sn.rawId < 0 || sn.size < 0 || sn.generationAdded < 0 || sn.generationModified < 0
                    || sn.volumeVersion == null || sn.volumeVersion.isEmpty()
                    || sn.name == null || sn.name.isEmpty()
                    || sn.volume == null || sn.volume.isEmpty()
                    || sn.mime == null || sn.mime.isEmpty()) {
                return "这一项缺少可核对的信息，未执行删除";
            }
            Uri row = purgeRowUri(sn);
            String[] proj = {
                    MediaStore.MediaColumns._ID,
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.SIZE,
                    MediaStore.MediaColumns.VOLUME_NAME,
                    MediaStore.MediaColumns.IS_TRASHED,
                    MediaStore.MediaColumns.GENERATION_ADDED,
                    MediaStore.MediaColumns.GENERATION_MODIFIED,
                    MediaStore.MediaColumns.MIME_TYPE
            };
            Bundle qa = new Bundle();
            qa.putInt(MediaStore.QUERY_ARG_MATCH_TRASHED, MediaStore.MATCH_INCLUDE);
            c = getContentResolver().query(row, proj, qa, null);
            if (c == null) return "无法重新核对这一项的状态，未执行删除";
            if (!c.moveToFirst()) return "这一项已不在系统回收站中，未执行删除";
            int iTr = colIdx(c, MediaStore.MediaColumns.IS_TRASHED);
            if (iTr < 0 || c.isNull(iTr) || c.getInt(iTr) != 1) return "这一项已不在系统回收站中，未执行删除";
            if (colLong(c, MediaStore.MediaColumns._ID, -1L) != sn.rawId) return "媒体标识已变化，未执行删除";
            if (!sn.name.equals(colStr(c, MediaStore.MediaColumns.DISPLAY_NAME))) return "文件名已变化，未执行删除";
            if (colLong(c, MediaStore.MediaColumns.SIZE, -1L) != sn.size) return "文件大小已变化，未执行删除";
            if (!sn.volume.equals(colStr(c, MediaStore.MediaColumns.VOLUME_NAME))) return "存储卷已变化，未执行删除";
            if (colLong(c, MediaStore.MediaColumns.GENERATION_ADDED, -1L) != sn.generationAdded) return "媒体版本已变化，未执行删除";
            if (colLong(c, MediaStore.MediaColumns.GENERATION_MODIFIED, -1L) != sn.generationModified) return "媒体版本已变化，未执行删除";
            if (!sn.volumeVersion.equals(volumeVersionFor(sn.volume))) return "媒体库版本已变化，未执行删除";
            if (!sn.mime.equals(colStr(c, MediaStore.MediaColumns.MIME_TYPE))) return "媒体类型已变化，未执行删除";
            return "";
        } catch (Throwable t) {
            Log.w(TAG, "verifyPurgeSnapshot failed", t);
            return "无法重新核对这一项的状态，未执行删除";
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
        }
    }

    // 系统确认后重查同一媒体记录：仅将「MATCH_INCLUDE 查询成功且已无记录」判为 deleted。
    private String verifyAfterPurge(PurgeSnapshot sn) {
        Cursor c = null;
        try {
            Uri row = purgeRowUri(sn);
            String[] proj = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.IS_TRASHED };
            Bundle qa = new Bundle();
            qa.putInt(MediaStore.QUERY_ARG_MATCH_TRASHED, MediaStore.MATCH_INCLUDE);
            c = getContentResolver().query(row, proj, qa, null);
            if (c == null) return "unknown";
            if (!c.moveToFirst()) return "deleted";
            int iTr = colIdx(c, MediaStore.MediaColumns.IS_TRASHED);
            if (iTr < 0 || c.isNull(iTr)) return "unknown";
            int tv = c.getInt(iTr);
            if (tv == 1) return "stillTrashed";
            if (tv == 0) return "exists";
            return "unknown";
        } catch (Throwable t) {
            Log.w(TAG, "verifyAfterPurge failed", t);
            return "unknown";
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
        }
    }

    private void doPurge(String token) {
        final String tk = token == null ? "" : token;
        final PurgeSnapshot sn;
        synchronized (purgeLock) {
            sn = purgeTokens.remove(tk);
            if (sn == null) {
                notifyPurge("stale", tk, null, "列表已更新或该确认已失效，请重新读取后再试");
                return;
            }
            if (pendingPurge != null || pendingBatch != null) {
                notifyPurge("blocked", tk, sn, "上一条彻底删除请求尚未结束，本次未执行");
                return;
            }
            pendingPurge = sn;
        }
        final String why = verifyPurgeSnapshot(sn);
        if (!why.isEmpty()) {
            synchronized (purgeLock) { if (pendingPurge == sn) pendingPurge = null; }
            notifyPurge("blocked", tk, sn, why);
            return;
        }
        bindStoryForPurge(sn);
        final Uri rowUri;
        try {
            rowUri = purgeRowUri(sn);
        } catch (Throwable t) {
            Log.e(TAG, "purge uri failed", t);
            synchronized (purgeLock) { if (pendingPurge == sn) pendingPurge = null; }
            notifyPurge("error", tk, sn, "无法定位这一项，未执行删除");
            return;
        }
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (!resumed || isFinishing() || isDestroyed()) {
                    synchronized (purgeLock) { if (pendingPurge == sn) pendingPurge = null; }
                    notifyPurge("blocked", tk, sn, "应用不在前台，未执行彻底删除");
                    return;
                }
                try {
                    PendingIntent pi = MediaStore.createDeleteRequest(getContentResolver(), Collections.singletonList(rowUri));
                    startIntentSenderForResult(pi.getIntentSender(), REQ_PURGE, null, 0, 0, 0);
                } catch (Throwable e) {
                    Log.e(TAG, "purge request failed", e);
                    synchronized (purgeLock) { if (pendingPurge == sn) pendingPurge = null; }
                    notifyPurge("error", tk, sn, "未能发起彻底删除请求");
                }
            }
        });
    }

    // 一键彻底删除：只使用列表读取时生成的一批快照；整批任一项目身份或状态变化即整批拒绝。
    private void doPurgeBatch(String token) {
        final String bt = token == null ? "" : token;
        final List<PurgeSnapshot> batch;
        synchronized (purgeLock) {
            batch = purgeBatches.remove(bt);
            if (batch == null || batch.isEmpty()) {
                notifyPurgeBatchState("stale", bt, "列表已更新或该确认已失效，请重新读取后再试");
                return;
            }
            if (pendingPurge != null || pendingBatch != null) {
                notifyPurgeBatchState("blocked", bt, "上一条彻底删除请求尚未结束，本次未执行");
                return;
            }
            if (batch.size() > 2000) {
                notifyPurgeBatchState("blocked", bt, "单次最多彻底删除 2000 项，本次未执行");
                return;
            }
            pendingBatch = batch;
            pendingBatchToken = bt;
        }
        new Thread(new Runnable() {
            @Override public void run() {
                final ArrayList<Uri> uris = new ArrayList<>();
                try {
                    for (int i = 0; i < batch.size(); i++) {
                        PurgeSnapshot sn = batch.get(i);
                        String why = verifyPurgeSnapshot(sn);
                        if (!why.isEmpty()) {
                            synchronized (purgeLock) {
                                if (pendingBatch == batch) { pendingBatch = null; pendingBatchToken = ""; }
                            }
                            notifyPurgeBatchState("blocked", bt, "列表中有项目已变化，未执行任何彻底删除：" + why);
                            return;
                        }
                        bindStoryForPurge(sn);
                        uris.add(purgeRowUri(sn));
                    }
                } catch (Throwable t) {
                    Log.e(TAG, "purge batch verify failed", t);
                    synchronized (purgeLock) {
                        if (pendingBatch == batch) { pendingBatch = null; pendingBatchToken = ""; }
                    }
                    notifyPurgeBatchState("error", bt, "无法核对列表中的项目，未执行彻底删除");
                    return;
                }
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        if (!resumed || isFinishing() || isDestroyed()) {
                            synchronized (purgeLock) {
                                if (pendingBatch == batch) { pendingBatch = null; pendingBatchToken = ""; }
                            }
                            notifyPurgeBatchState("blocked", bt, "应用不在前台，未执行彻底删除");
                            return;
                        }
                        try {
                            PendingIntent pi = MediaStore.createDeleteRequest(getContentResolver(), uris);
                            startIntentSenderForResult(pi.getIntentSender(), REQ_PURGE_BATCH, null, 0, 0, 0);
                        } catch (Throwable e) {
                            Log.e(TAG, "purge batch request failed", e);
                            synchronized (purgeLock) {
                                if (pendingBatch == batch) { pendingBatch = null; pendingBatchToken = ""; }
                            }
                            notifyPurgeBatchState("error", bt, "未能发起彻底删除请求");
                        }
                    }
                });
            }
        }, "PurgeBatchVerify").start();
    }

    private void notifyPurgeBatchState(String state, String token, String note) {
        JSONObject report = new JSONObject();
        try {
            if (note != null && !note.isEmpty()) report.put("note", note);
        } catch (Throwable ignored) {}
        notifyPurgeBatch(state, token, report);
    }

    private void notifyPurgeBatch(String state, String token, JSONObject report) {
        if (report == null) report = new JSONObject();
        try {
            report.put("state", state == null ? "unknown" : state);
            report.put("time", System.currentTimeMillis());
        } catch (Throwable ignored) {}
        final String js = "window.onPurgeBatchResult && window.onPurgeBatchResult(" + JSONObject.quote(state == null ? "unknown" : state) + ","
                + JSONObject.quote(token == null ? "" : token) + ","
                + JSONObject.quote(report.toString()) + ")";
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override public void run() {
                try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {}
            }
        });
    }

    private void notifyPurge(String state, String token, PurgeSnapshot sn, String note) {
        JSONObject report = new JSONObject();
        try {
            report.put("state", state == null ? "unknown" : state);
            report.put("time", System.currentTimeMillis());
            if (sn != null) {
                report.put("uid", sn.uid);
                report.put("n", sn.name);
                report.put("s", sn.size);
            }
            if (note != null && !note.isEmpty()) report.put("note", note);
        } catch (Throwable ignored) {}
        final String js = "window.onPurgeResult && window.onPurgeResult(" + JSONObject.quote(state == null ? "unknown" : state) + ","
                + JSONObject.quote(token == null ? "" : token) + ","
                + JSONObject.quote(report.toString()) + ")";
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override public void run() {
                try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {}
            }
        });
    }

    private void doRestore(final String idsJson) {
        try {
            JSONArray arr = new JSONArray(idsJson);
            final ArrayList<Uri> uris = new ArrayList<>();
            HashSet<Long> seen = new HashSet<>();
            JSONArray items = new JSONArray();
            JSONArray storyBindings = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                long id = arr.getLong(i);
                if (!seen.add(id)) continue;
                Uri u = uriFor(id);
                if (u == null) continue;
                uris.add(u);
                items.put(trashItemJson(id, id, false));
                if (storyStore != null && (id & 1L) == 0L) {
                    String vol = idToVol.get(id);
                    if (vol != null && !vol.isEmpty()) {
                        String binding = storyStore.captureBinding(vol, id >> 1, false);
                        if (binding != null && !binding.isEmpty()) {
                            JSONObject bo = new JSONObject(binding);
                            bo.put("vol", vol);
                            bo.put("raw", id >> 1);
                            storyBindings.put(bo);
                        }
                    }
                }
            }
            if (uris.isEmpty()) {
                notifyRestore(false, idsJson, null);
                return;
            }
            final String bindingsJson = storyBindings.toString();
            pendingRestoreIds = idsJson;
            pendingRestoreItems = items.toString();
            pendingRestoreBindings = bindingsJson;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        PendingIntent pi = MediaStore.createTrashRequest(getContentResolver(), uris, false);
                        startIntentSenderForResult(pi.getIntentSender(), REQ_RESTORE, null, 0, 0, 0);
                    } catch (Throwable e) {
                        Log.e(TAG, "restore request failed", e);
                        pendingRestoreIds = null;
                        pendingRestoreItems = null;
                        pendingRestoreBindings = null;
                        notifyRestore(false, idsJson, null);
                    }
                }
            });
        } catch (Throwable e) {
            Log.e(TAG, "restore parse failed", e);
            notifyRestore(false, idsJson, null);
        }
    }

    private String verifyRestoreReport(String itemsJson) {
        JSONObject report = new JSONObject();
        try {
            report.put("supported", true);
            report.put("time", System.currentTimeMillis());
            JSONArray itemsIn = new JSONArray(itemsJson == null || itemsJson.isEmpty() ? "[]" : itemsJson);
            JSONArray itemsOut = new JSONArray();
            long cOk = 0, cStill = 0, cMiss = 0, cUn = 0;
            long sOk = 0, sStill = 0, sUn = 0;
            for (int i = 0; i < itemsIn.length(); i++) {
                JSONObject in = itemsIn.optJSONObject(i);
                if (in == null) continue;
                JSONObject out = new JSONObject();
                out.put("uid", in.optLong("uid", 0));
                out.put("t", in.optInt("t", 1));
                out.put("n", in.optString("n", ""));
                out.put("p", in.optString("p", ""));
                out.put("s", in.optLong("s", 0));
                JSONObject pr = probeUri(Uri.parse(in.optString("uri", "")));
                String st = pr.optString("state", "unknown");
                String cls;
                if ("exists".equals(st)) cls = "restored";
                else if ("trashed".equals(st)) cls = "stillTrashed";
                else if ("missing".equals(st)) cls = "missing";
                else cls = "unknown";
                out.put("state", cls);
                out.put("note", pr.optString("note", ""));
                long sz = in.optLong("s", 0);
                if (sz <= 0 && pr.has("sizeNow")) sz = pr.optLong("sizeNow", 0);
                if (pr.has("sizeNow")) out.put("sizeNow", pr.optLong("sizeNow", 0));
                if (pr.has("nameNow")) out.put("nameNow", pr.optString("nameNow", ""));
                out.put("sizeForStats", sz);
                if ("restored".equals(cls)) { cOk++; sOk += sz; }
                else if ("stillTrashed".equals(cls)) { cStill++; sStill += sz; }
                else if ("missing".equals(cls)) { cMiss++; }
                else { cUn++; sUn += sz; }
                itemsOut.put(out);
            }
            JSONObject counts = new JSONObject();
            counts.put("restored", cOk);
            counts.put("stillTrashed", cStill);
            counts.put("missing", cMiss);
            counts.put("unknown", cUn);
            report.put("counts", counts);
            report.put("sizes", new JSONObject()
                    .put("restored", sOk)
                    .put("stillTrashed", sStill)
                    .put("unknown", sUn));
            report.put("items", itemsOut);
            report.put("note", "恢复后的项目会重新出现在相册并正常占用空间；stillTrashed 表示仍在回收站，missing/unknown 表示状态待核实。");
            return report.toString();
        } catch (Throwable t) {
            try { report.put("supported", false); report.put("error", String.valueOf(t)); } catch (Throwable ignored) {}
            return report.toString();
        }
    }

    private String volumeVersionFor(String volume) {
        if (volume == null || volume.isEmpty()) return "";
        try {
            String v = MediaStore.getVersion(this, volume);
            return v == null ? "" : v;
        } catch (Throwable t) {
            return "";
        }
    }

    private void applyStoryBindings(String bindingsJson) {
        if (bindingsJson == null || bindingsJson.isEmpty() || storyStore == null) return;
        try {
            JSONArray arr = new JSONArray(bindingsJson);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                storyStore.syncAfterMediaStateChange(o.toString(), o.optString("vol", ""), o.optLong("raw", -1L));
            }
        } catch (Throwable ignored) {}
    }

    private void bindStoryForPurge(PurgeSnapshot sn) {
        if (sn == null || sn.video || storyStore == null) return;
        String bound = storyStore.bindForPurge(sn.volume, sn.rawId, sn.relPath, sn.name, sn.size,
                sn.dateTaken, sn.dateAdded, sn.mime, sn.generationAdded, sn.generationModified, sn.volumeVersion);
        if (bound == null || bound.isEmpty()) return;
        int nl = bound.indexOf('\n');
        if (nl <= 0 || nl == bound.length() - 1) return;
        sn.storyRid = bound.substring(0, nl);
        try {
            sn.storyRev = Long.parseLong(bound.substring(nl + 1));
        } catch (Throwable t) {
            sn.storyRid = "";
            sn.storyRev = -1L;
        }
    }

    private void notifyRestore(final boolean ok, final String idsJson, final String reportJson) {
        final String js = "window.onRestoreResult && window.onRestoreResult(" + ok + ","
                + JSONObject.quote(idsJson == null ? "[]" : idsJson) + ","
                + JSONObject.quote(reportJson == null ? "" : reportJson) + ")";
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override public void run() {
                try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {}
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

    private String sanitizeTarget(String raw) {
        if (raw == null) return "";
        String s = raw.trim().replace('\\', '/');
        while (s.startsWith("/")) s = s.substring(1);
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        String[] parts = s.split("/");
        StringBuilder out = new StringBuilder();
        for (String p : parts) {
            String seg = sanitizeAlbum(p);
            if (seg.isEmpty() || seg.equals(".") || seg.equals("..")) continue;
            if (out.length() > 0) out.append('/');
            out.append(seg);
            if (out.length() > 120) break;
        }
        return out.toString();
    }

    private void doMove(final String idsJson, final String album) {
        try {
            JSONArray arr = new JSONArray(idsJson);
            final ArrayList<Uri> uris = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                long id = arr.getLong(i);
                Uri u = uriFor(id);
                if (u != null) uris.add(u);
            }
            final String safe = sanitizeTarget(album);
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
                String rawTarget = sanitizeTarget(album);
                String target = !rawTarget.isEmpty() && rawTarget.contains("/")
                        ? rawTarget
                        : (video ? "Movies/" : "Pictures/") + rawTarget + "/";
                if (target.endsWith("/")) target = target.substring(0, target.length() - 1);
                String rootName = target.startsWith("Movies/") ? Environment.DIRECTORY_MOVIES
                        : (target.startsWith("Pictures/") ? Environment.DIRECTORY_PICTURES : (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES));
                String sub = target;
                if (target.startsWith("Movies/")) sub = target.substring("Movies/".length());
                else if (target.startsWith("Pictures/")) sub = target.substring("Pictures/".length());
                target = (target.startsWith("Movies/") ? "Movies/" : (target.startsWith("Pictures/") ? "Pictures/" : (video ? "Movies/" : "Pictures/"))) + sub + "/";
                try {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(rootName), sub);
                    if (!dir.exists()) {
                        boolean ok = dir.mkdirs();
                        Log.d(TAG, "mkdirs " + dir + " -> " + ok);
                    }
                } catch (Throwable ignored) {}
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, target);
                try {
                    int n = getContentResolver().update(uri, cv, null, null);
                    if (n > 0) {
                        moved++;
                    }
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
        if (requestCode == REQ_INSTALL_PERM) {
            boolean waiting = updateWaitingPermission;
            updateWaitingPermission = false;
            if (waiting) {
                boolean allowed = false;
                try { allowed = getPackageManager().canRequestPackageInstalls(); } catch (Throwable ignored) {}
                if (allowed) {
                    launchUpdateInstaller(updateVersion);
                } else {
                    notifyUpdateDownload("permission_denied", "未允许安装未知应用，无法完成更新；可稍后重新点击检查更新", updateVersion);
                }
            }
            return;
        }
        if (requestCode == REQ_TRASH) {
            final String ids = pendingTrashIds;
            final String items = pendingTrashItems;
            final String before = pendingTrashBefore;
            final String bindings = pendingTrashBindings;
            pendingTrashIds = null;
            pendingTrashItems = null;
            pendingTrashBefore = null;
            pendingTrashBindings = null;
            if (resultCode != RESULT_OK) {
                notifyTrash(false, ids == null ? "[]" : ids, null);
            } else {
                new Thread(new Runnable() {
                    @Override public void run() {
                        String report = verifyTrashReport(items, before);
                        applyStoryBindings(bindings);
                        notifyTrash(true, ids == null ? "[]" : ids, report);
                    }
                }, "TrashVerify").start();
            }
        } else if (requestCode == REQ_RESTORE) {
            final String ids = pendingRestoreIds;
            final String items = pendingRestoreItems;
            final String bindings = pendingRestoreBindings;
            pendingRestoreIds = null;
            pendingRestoreItems = null;
            pendingRestoreBindings = null;
            if (resultCode != RESULT_OK) {
                notifyRestore(false, ids == null ? "[]" : ids, null);
            } else {
                new Thread(new Runnable() {
                    @Override public void run() {
                        String report = verifyRestoreReport(items);
                        applyStoryBindings(bindings);
                        notifyRestore(true, ids == null ? "[]" : ids, report);
                    }
                }, "RestoreVerify").start();
            }
        } else if (requestCode == REQ_PURGE) {
            final PurgeSnapshot sn;
            synchronized (purgeLock) {
                sn = pendingPurge;
                pendingPurge = null;
            }
            if (sn == null) {
                notifyPurge("unknown", "", null, "应用状态已变化，无法确认彻底删除结果，请重新读取系统回收站核对");
            } else if (resultCode != RESULT_OK) {
                notifyPurge("cancelled", sn.token, sn, "系统未允许或已取消，未执行彻底删除");
            } else {
                new Thread(new Runnable() {
                    @Override public void run() {
                        String state = verifyAfterPurge(sn);
                        if ("deleted".equals(state) && !sn.video && storyStore != null) {
                            storyStore.forgetDeleted(sn.volume, sn.rawId, sn.relPath, sn.name, sn.size,
                                    sn.dateTaken, sn.dateAdded, sn.mime, sn.generationAdded,
                                    sn.generationModified, sn.volumeVersion,
                                    sn.storyRid == null ? "" : sn.storyRid, sn.storyRev);
                        }
                        String note;
                        if ("deleted".equals(state)) note = "系统已确认请求，媒体库当前查不到这一项";
                        else if ("stillTrashed".equals(state)) note = "系统已返回，但这一项仍在系统回收站";
                        else if ("exists".equals(state)) note = "系统已返回，但这一项仍在相册中";
                        else note = "已收到系统返回，但无法核对当前状态，请重新读取系统回收站核对";
                        notifyPurge(state, sn.token, sn, note);
                    }
                }, "PurgeVerify").start();
            }
        } else if (requestCode == REQ_PURGE_BATCH) {
            final List<PurgeSnapshot> batch;
            final String bt;
            synchronized (purgeLock) {
                batch = pendingBatch;
                bt = pendingBatchToken;
                pendingBatch = null;
                pendingBatchToken = "";
            }
            if (batch == null || batch.isEmpty()) {
                notifyPurgeBatchState("unknown", bt, "应用状态已变化，无法确认彻底删除结果，请重新读取系统回收站核对");
            } else if (resultCode != RESULT_OK) {
                notifyPurgeBatchState("cancelled", bt, "系统未允许或已取消，未执行彻底删除");
            } else {
                new Thread(new Runnable() {
                    @Override public void run() {
                        int deleted = 0, still = 0, exists = 0, unknown = 0;
                        JSONArray rows = new JSONArray();
                        for (int i = 0; i < batch.size(); i++) {
                            PurgeSnapshot sn = batch.get(i);
                            String st = verifyAfterPurge(sn);
                            if ("deleted".equals(st)) {
                                deleted++;
                                if (!sn.video && storyStore != null) storyStore.forgetDeleted(sn.volume, sn.rawId,
                                        sn.relPath, sn.name, sn.size, sn.dateTaken, sn.dateAdded, sn.mime,
                                        sn.generationAdded, sn.generationModified, sn.volumeVersion,
                                        sn.storyRid == null ? "" : sn.storyRid, sn.storyRev);
                            }
                            else if ("stillTrashed".equals(st)) still++;
                            else if ("exists".equals(st)) exists++;
                            else unknown++;
                            try {
                                JSONObject o = new JSONObject();
                                o.put("uid", sn.uid);
                                o.put("n", sn.name);
                                o.put("s", sn.size);
                                o.put("state", st);
                                rows.put(o);
                            } catch (Throwable ignored) {}
                        }
                        JSONObject report = new JSONObject();
                        try {
                            report.put("total", batch.size());
                            report.put("deleted", deleted);
                            report.put("stillTrashed", still);
                            report.put("exists", exists);
                            report.put("unknown", unknown);
                            report.put("items", rows);
                            report.put("note", "系统已返回；按媒体库重查结果统计，不代表已释放空间");
                        } catch (Throwable ignored) {}
                        notifyPurgeBatch("completed", bt, report);
                    }
                }, "PurgeBatchVerify").start();
            }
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

    private void startSimilarScan(final String idsJson, final boolean force, final int taskId) {
        synchronized (scanLock) {
            scanCancel = true;
            if (taskId > scanTask) scanTask = taskId;
            scanRunning = true;
            scanCancel = false;
        }
        Thread t = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    runSimilarScan(idsJson, force, taskId);
                } catch (Throwable e) {
                    Log.w(TAG, "similar scan failed", e);
                    notifySimilarDone("[]", taskId);
                } finally {
                    synchronized (scanLock) { if (scanTask == taskId) scanRunning = false; }
                }
            }
        }, "SimilarScan");
        t.start();
    }

    private boolean isScanCurrent(int taskId) {
        synchronized (scanLock) { return scanTask == taskId && !scanCancel; }
    }

    private void runSimilarScan(String idsJson, boolean force, int taskId) {
        JSONArray ids;
        try {
            ids = new JSONArray(idsJson == null ? "[]" : idsJson);
        } catch (Throwable e) {
            notifySimilarDone("[]", taskId);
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
            if (!isScanCurrent(taskId)) {
                saveHashCache(cacheFile, cache, dirty > 0);
                notifySimilarCanceled(taskId);
                return;
            }
            long uid = ids.optLong(i, 0);
            if (uid == 0) continue;
            String key = Long.toString(uid);
            JSONArray v = cache.optJSONArray(key);
            if (v != null && (uid & 1L) == 1L && v.length() < 7) v = null;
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
                notifySimilarProgress(i + 1, total, taskId);
            }
            if (dirty >= 800) {
                saveHashCache(cacheFile, cache, true);
                dirty = 0;
            }
            if ((i & 31) == 0) Thread.yield();
        }
        saveHashCache(cacheFile, cache, dirty > 0);
        if (!isScanCurrent(taskId)) {
            notifySimilarCanceled(taskId);
            return;
        }
        notifySimilarProgress(total, total, taskId);
        notifySimilarDone(out.toString(), taskId);
    }

    // ---------- deep clean scan (stage 3) ----------

    private void startDeepScan(final String idsJson, final boolean force, final int taskId) {
        synchronized (deepLock) {
            deepCancel = true;
            if (taskId > deepTask) deepTask = taskId;
            deepRunning = true;
            deepCancel = false;
        }
        Thread t = new Thread(new Runnable() {
            @Override public void run() {
                try { runDeepScan(idsJson, force, taskId); }
                catch (Throwable e) {
                    Log.w(TAG, "deep scan failed", e);
                    notifyDeepDone(0, taskId);
                } finally {
                    synchronized (deepLock) { if (deepTask == taskId) deepRunning = false; }
                }
            }
        }, "DeepScan");
        t.start();
    }

    private boolean isDeepCurrent(int taskId) {
        synchronized (deepLock) { return deepTask == taskId && !deepCancel; }
    }

    private void runDeepScan(String idsJson, boolean force, int taskId) {
        JSONArray ids;
        try { ids = new JSONArray(idsJson == null ? "[]" : idsJson); }
        catch (Throwable e) { notifyDeepDone(0, taskId); return; }
        int total = ids.length();
        File cacheFile = new File(getFilesDir(), "deep_scan_v1.json");
        JSONObject cache = new JSONObject();
        if (!force && cacheFile.exists()) {
            try {
                cache = new JSONObject(new String(Files.readAllBytes(cacheFile.toPath()), StandardCharsets.UTF_8));
            } catch (Throwable ignored) {}
        }
        JSONObject nextCache = new JSONObject();
        JSONArray chunk = new JSONArray();
        long lastNotify = 0;
        int added = 0;
        int cachedCount = 0;
        long lastSave = 0;
        for (int i = 0; i < total; i++) {
            if (!isDeepCurrent(taskId)) {
                try { saveDeepCache(cacheFile, nextCache); } catch (Throwable ignored) {}
                notifyDeepCanceled(taskId);
                return;
            }
            long uid = ids.optLong(i, 0);
            if (uid == 0) continue;
            long size = idToSize.containsKey(uid) ? idToSize.get(uid) : 0L;
            long date = idToDate.containsKey(uid) ? idToDate.get(uid) : 0L;
            String sig = uid + "|" + size + "|" + date;
            JSONArray row = cache.optJSONArray(sig);
            if (row != null && row.length() < 12) row = null;
            if (row == null) {
                row = computeDeepRow(uid);
                if (row != null) added++;
            } else cachedCount++;
            if (row != null) {
                try {
                    nextCache.put(sig, row);
                    chunk.put(row);
                } catch (Throwable ignored) {}
            }
            if (chunk.length() >= 1000) {
                notifyDeepChunk(chunk.toString(), taskId);
                chunk = new JSONArray();
            }
            long now = SystemClock.uptimeMillis();
            if (now - lastNotify > 240 || i == total - 1) {
                lastNotify = now;
                notifyDeepProgress(i + 1, total, taskId);
            }
            if (added > 0 && now - lastSave > 2500) {
                lastSave = now;
                try { saveDeepCache(cacheFile, nextCache); } catch (Throwable ignored) {}
            }
            if ((i & 15) == 0) Thread.yield();
        }
        try { saveDeepCache(cacheFile, nextCache); } catch (Throwable ignored) {}
        if (!isDeepCurrent(taskId)) { notifyDeepCanceled(taskId); return; }
        if (chunk.length() > 0) notifyDeepChunk(chunk.toString(), taskId);
        notifyDeepProgress(total, total, taskId);
        notifyDeepDone(added + cachedCount, taskId);
    }

    private void saveDeepCache(File file, JSONObject cache) {
        try { Files.write(file.toPath(), cache.toString().getBytes(StandardCharsets.UTF_8)); }
        catch (Throwable e) { Log.w(TAG, "save deep cache failed", e); }
    }

    private JSONArray computeDeepRow(long uid) {
        Uri uri = uriFor(uid);
        if (uri == null) return null;
        if ((uid & 1L) == 1L) {
            JSONArray v = computeVideoHash(uri);
            if (v == null) return null;
            try {
                JSONArray row = new JSONArray();
                row.put(uid);
                for (int i = 0; i < v.length(); i++) row.put(v.get(i));
                row.put(-1.0); row.put(-1.0); row.put(-1.0); row.put(-1.0);
                return row;
            } catch (Throwable ignored) { return null; }
        }
        Bitmap bm = null, q = null, small = null;
        try {
            bm = getContentResolver().loadThumbnail(uri, new Size(128, 128), null);
            if (bm == null) return null;
            bm = toSoftware(bm);
            if (bm == null) return null;
            if (bm.hasAlpha()) bm = flatten(bm);
            small = Bitmap.createScaledBitmap(bm, 9, 8, true);
            if (small == null) return null;
            int[] sp = new int[72];
            small.getPixels(sp, 0, 9, 0, 0, 9, 8);
            long hash = 0L;
            long sr = 0, sg = 0, sb = 0;
            for (int i = 0; i < 72; i++) {
                int c = sp[i];
                sr += (c >> 16) & 0xFF; sg += (c >> 8) & 0xFF; sb += c & 0xFF;
            }
            for (int y = 0; y < 8; y++) {
                for (int x = 0; x < 8; x++) {
                    int c1 = sp[y * 9 + x], c2 = sp[y * 9 + x + 1];
                    int l1 = 299 * ((c1 >> 16) & 0xFF) + 587 * ((c1 >> 8) & 0xFF) + 114 * (c1 & 0xFF);
                    int l2 = 299 * ((c2 >> 16) & 0xFF) + 587 * ((c2 >> 8) & 0xFF) + 114 * (c2 & 0xFF);
                    if (l2 > l1) hash |= (1L << (y * 8 + x));
                }
            }
            q = Bitmap.createScaledBitmap(bm, 64, 64, true);
            if (q == null) return null;
            int[] px = new int[64 * 64];
            q.getPixels(px, 0, 64, 0, 0, 64, 64);
            int[] gray = new int[64 * 64];
            double sum = 0; int dark = 0, bright = 0;
            for (int i = 0; i < gray.length; i++) {
                int c = px[i];
                int l = (299 * ((c >> 16) & 0xFF) + 587 * ((c >> 8) & 0xFF) + 114 * (c & 0xFF)) / 1000;
                gray[i] = l; sum += l;
                if (l < 40) dark++;
                if (l > 235) bright++;
            }
            double mean = sum / gray.length;
            double lapSum = 0, lapSq = 0; int cnt = 0;
            for (int y = 1; y < 63; y++) {
                for (int x = 1; x < 63; x++) {
                    int idx = y * 64 + x;
                    double lap = 4.0 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - 64] - gray[idx + 64];
                    lapSum += lap; lapSq += lap * lap; cnt++;
                }
            }
            double lapMean = cnt > 0 ? lapSum / cnt : 0;
            double sharp = cnt > 0 ? Math.max(0, lapSq / cnt - lapMean * lapMean) : 0;
            JSONArray row = new JSONArray();
            row.put(uid);
            row.put(String.format(Locale.US, "%016x", hash));
            row.put((int) (sr / 72)); row.put((int) (sg / 72)); row.put((int) (sb / 72));
            row.put(0L);
            row.put(String.format(Locale.US, "%016x", hash));
            row.put(String.format(Locale.US, "%016x", hash));
            row.put(Math.round(mean * 10.0) / 10.0);
            row.put(Math.round(dark * 1000.0 / gray.length) / 1000.0);
            row.put(Math.round(bright * 1000.0 / gray.length) / 1000.0);
            row.put(Math.round(sharp * 100.0) / 100.0);
            return row;
        } catch (Throwable e) {
            Log.w(TAG, "deep row failed " + uid, e);
            return null;
        } finally {
            try { if (small != null && small != bm) small.recycle(); } catch (Throwable ignored) {}
            try { if (q != null && q != bm) q.recycle(); } catch (Throwable ignored) {}
            try { if (bm != null) bm.recycle(); } catch (Throwable ignored) {}
        }
    }

    private void notifyDeepProgress(final int done, final int total, final int taskId) {
        final String js = "window.onDeepProgress && window.onDeepProgress(" + done + "," + total + "," + taskId + ")";
        webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {} } });
    }
    private void notifyDeepChunk(final String json, final int taskId) {
        final String js = "window.onDeepChunk && window.onDeepChunk(" + JSONObject.quote(json == null ? "[]" : json) + "," + taskId + ")";
        webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {} } });
    }
    private void notifyDeepCanceled(final int taskId) {
        final String js = "window.onDeepCanceled && window.onDeepCanceled(" + taskId + ")";
        webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {} } });
    }
    private void notifyDeepDone(final int count, final int taskId) {
        final String js = "window.onDeepDone && window.onDeepDone(" + count + "," + taskId + ")";
        webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {} } });
    }

    // ---------- exact duplicate verification ----------

    private void startDuplicateVerify(final String groupsJson, final int taskId) {
        synchronized (dupLock) {
            dupCancel = true;
            if (taskId > dupTask) dupTask = taskId;
            dupRunning = true;
            dupCancel = false;
        }
        new Thread(new Runnable() {
            @Override public void run() {
                JSONArray result = new JSONArray();
                try {
                    JSONArray groups = new JSONArray(groupsJson == null ? "[]" : groupsJson);
                    int total = groups.length();
                    for (int gi = 0; gi < total; gi++) {
                        synchronized (dupLock) { if (dupTask != taskId || dupCancel) break; }
                        JSONArray g = groups.optJSONArray(gi);
                        if (g == null) continue;
                        LinkedHashMap<String, JSONArray> byDigest = new LinkedHashMap<>();
                        for (int i = 0; i < g.length(); i++) {
                            long uid = g.optLong(i, 0);
                            if (uid == 0) continue;
                            String digest = sha256ForUid(uid);
                            if (digest == null || digest.isEmpty()) continue;
                            JSONArray arr = byDigest.get(digest);
                            if (arr == null) { arr = new JSONArray(); byDigest.put(digest, arr); }
                            arr.put(uid);
                        }
                        for (JSONArray arr : byDigest.values()) if (arr.length() >= 2) result.put(arr);
                        notifyDupProgress(gi + 1, total, taskId);
                    }
                } catch (Throwable e) {
                    Log.w(TAG, "duplicate verify failed", e);
                } finally {
                    synchronized (dupLock) { if (dupTask == taskId) dupRunning = false; }
                }
                final String js = "window.onDupResult && window.onDupResult(" + JSONObject.quote(result.toString()) + "," + taskId + ")";
                final boolean canceled;
                synchronized (dupLock) { canceled = dupCancel || dupTask != taskId; }
                if (canceled) return;
                webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {} } });
            }
        }, "DupVerify").start();
    }

    private void notifyDupProgress(final int done, final int total, final int taskId) {
        final String js = "window.onDupProgress && window.onDupProgress(" + done + "," + total + "," + taskId + ")";
        webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {} } });
    }

    private String sha256ForUid(long uid) {
        InputStream in = null;
        try {
            Uri uri = uriFor(uid);
            if (uri == null) return "";
            in = getContentResolver().openInputStream(uri);
            if (in == null) return "";
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[1 << 20];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            byte[] d = md.digest();
            StringBuilder sb = new StringBuilder();
            for (byte b : d) sb.append(String.format(Locale.US, "%02x", b & 0xFF));
            return sb.toString();
        } catch (Throwable e) {
            Log.w(TAG, "sha256 failed " + uid, e);
            return "";
        } finally {
            if (in != null) { try { in.close(); } catch (Throwable ignored) {} }
        }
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
            if ((uid & 1L) == 1L) return computeVideoHash(uri);
            bm = getContentResolver().loadThumbnail(uri, new Size(72, 72), null);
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

    private JSONArray frameHash(Bitmap src) {
        Bitmap bm = null, small = null;
        try {
            if (src == null) return null;
            bm = toSoftware(src);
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
        } catch (Throwable t) {
            return null;
        } finally {
            try { if (small != null && small != bm) small.recycle(); } catch (Throwable ignored) {}
            if (bm != null && bm != src) { try { bm.recycle(); } catch (Throwable ignored) {} }
        }
    }

    private JSONArray computeVideoHash(Uri uri) {
        MediaMetadataRetriever mmr = null;
        try {
            mmr = new MediaMetadataRetriever();
            mmr.setDataSource(MainActivity.this, uri);
            long durMs = metaInt(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            JSONArray v = new JSONArray();
            JSONArray f1 = null;
            long[] pts = {25, 50, 75};
            for (int k = 0; k < pts.length; k++) {
                long us = durMs > 0 ? durMs * 1000L * pts[k] / 100L : -1L;
                Bitmap frame = null;
                try { frame = mmr.getScaledFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 72, 72); } catch (Throwable ignored) {}
                if (frame == null) { try { frame = mmr.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC); } catch (Throwable ignored) {} }
                JSONArray h = frameHash(frame);
                if (frame != null) { try { frame.recycle(); } catch (Throwable ignored) {} }
                if (k == 0) {
                    if (h == null) return null;
                    f1 = h;
                    v.put(h.getString(0));
                    v.put(h.getInt(1));
                    v.put(h.getInt(2));
                    v.put(h.getInt(3));
                    v.put(durMs);
                } else {
                    v.put(h != null ? h.getString(0) : f1.getString(0));
                }
            }
            return v;
        } catch (Throwable t) {
            Log.w(TAG, "video hash failed: " + t);
            return null;
        } finally {
            if (mmr != null) { try { mmr.release(); } catch (Throwable ignored) {} }
        }
    }

    private static String geoOpt(JSONObject o, String key) {
        if (o == null) return "";
        String v = o.optString(key, "");
        return v == null ? "" : v.trim();
    }

    private static String joinPlace(String city, String district) {
        city = city == null ? "" : city.trim();
        district = district == null ? "" : district.trim();
        if (district.equals(city)) district = "";
        if (city.isEmpty()) return district;
        if (district.isEmpty()) return city;
        return city + "·" + district;
    }

    private String httpGetText(String urlStr, int timeoutMs) {
        HttpURLConnection c = null;
        java.io.InputStream in = null;
        try {
            URL u = new URL(urlStr);
            c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(timeoutMs);
            c.setReadTimeout(Math.max(4000, timeoutMs));
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9");
            c.setRequestProperty("User-Agent", "AlbumCleaner/1.8 (Android; personal photo organizer)");
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) return "";
            in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 262144) break;
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Throwable t) {
            return "";
        } finally {
            if (in != null) { try { in.close(); } catch (Throwable ignored) {} }
            if (c != null) c.disconnect();
        }
    }

    private static String normalizeUpdateVersion(String raw) {
        if (raw == null) return "";
        String s = raw.trim();
        if (s.startsWith("v") || s.startsWith("V")) s = s.substring(1);
        return s;
    }

    private static int[] updateVersionParts(String raw) {
        String s = normalizeUpdateVersion(raw);
        if (s.isEmpty() || !s.matches("\\d+(\\.\\d+)*")) return null;
        String[] ps = s.split("\\.");
        int[] out = new int[ps.length];
        try {
            for (int i = 0; i < ps.length; i++) out[i] = Integer.parseInt(ps[i]);
        } catch (Throwable t) {
            return null;
        }
        return out;
    }

    private static int compareUpdateVersions(String a, String b) {
        int[] x = updateVersionParts(a), y = updateVersionParts(b);
        if (x == null || y == null) return 0;
        int n = Math.max(x.length, y.length);
        for (int i = 0; i < n; i++) {
            int xi = i < x.length ? x[i] : 0;
            int yi = i < y.length ? y[i] : 0;
            if (xi != yi) return xi < yi ? -1 : 1;
        }
        return 0;
    }

    private String currentVersionName() {
        try {
            String v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            return v == null ? "" : v;
        } catch (Throwable t) {
            return "";
        }
    }

    private static boolean updateUrlAllowed(String url, boolean initial) {
        if (url == null) return false;
        if (initial) return url.startsWith(UPDATE_DOWNLOAD_PREFIX);
        try {
            URL u = new URL(url);
            if (!"https".equalsIgnoreCase(u.getProtocol())) return false;
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.US);
            return host.equals("github.com") || host.endsWith(".github.com")
                    || host.endsWith(".githubusercontent.com");
        } catch (Throwable t) {
            return false;
        }
    }

    private static String normalizeUpdateSha(String raw) {
        if (raw == null) return "";
        String s = raw.trim().toLowerCase(Locale.US);
        if (s.startsWith("sha256:")) s = s.substring(7);
        if (s.length() != 64) return "";
        for (int i = 0; i < 64; i++) {
            char c = s.charAt(i);
            if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return "";
        }
        return s;
    }

    private static String sha256Hex(File file) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (FileInputStream in = new FileInputStream(file)) {
                byte[] buf = new byte[16 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            }
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(String.format(Locale.US, "%02x", b & 0xff));
            return sb.toString();
        } catch (Throwable t) {
            return "";
        }
    }

    private void notifyUpdateDownload(final String state, final String message, final String version, final int percent) {
        try {
            JSONObject o = new JSONObject();
            o.put("state", state == null ? "" : state);
            o.put("message", message == null ? "" : message);
            o.put("version", version == null ? "" : version);
            if (percent >= 0) o.put("percent", percent);
            final String js = "window.onUpdateDownload && window.onUpdateDownload(" + JSONObject.quote(o.toString()) + ")";
            final WebView wv = webView;
            if (wv == null) return;
            wv.post(new Runnable() {
                @Override public void run() {
                    try { if (webView != null) webView.evaluateJavascript(js, null); } catch (Throwable ignored) {}
                }
            });
        } catch (Throwable ignored) {}
    }

    private void notifyUpdateDownload(String state, String message, String version) {
        notifyUpdateDownload(state, message, version, -1);
    }

    private String updateSignerDigest(PackageInfo pi) {
        try {
            if (pi == null || pi.signingInfo == null) return "";
            Signature[] sigs = pi.signingInfo.getApkContentsSigners();
            if (sigs == null || sigs.length == 0) return "";
            ArrayList<String> hexes = new ArrayList<>();
            for (Signature sig : sigs) {
                if (sig == null) continue;
                byte[] md = MessageDigest.getInstance("SHA-256").digest(sig.toByteArray());
                StringBuilder sb = new StringBuilder();
                for (byte b : md) sb.append(String.format(Locale.US, "%02x", b & 0xff));
                hexes.add(sb.toString());
            }
            Collections.sort(hexes);
            return String.join(",", hexes);
        } catch (Throwable t) {
            return "";
        }
    }

    private String verifyUpdateApk(File apk, String expectedVersion) {
        if (apk == null || !apk.exists() || apk.length() <= 0) return "安装包文件不存在";
        try {
            PackageManager pm = getPackageManager();
            PackageInfo cur = pm.getPackageInfo(getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            PackageInfo arc = pm.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (arc == null) return "安装包无法解析";
            if (!getPackageName().equals(arc.packageName)) return "安装包不是本应用";
            if (arc.getLongVersionCode() <= cur.getLongVersionCode()) return "安装包版本不高于当前版本";
            String expected = normalizeUpdateVersion(expectedVersion);
            if (!expected.isEmpty() && !expected.equals(normalizeUpdateVersion(arc.versionName))) return "安装包版本与更新信息不一致";
            String a = updateSignerDigest(cur), b = updateSignerDigest(arc);
            if (a.isEmpty() || b.isEmpty() || !a.equals(b)) return "安装包签名与当前应用不一致，无法覆盖安装";
            return "";
        } catch (Throwable t) {
            return "安装包校验失败";
        }
    }

    private void launchUpdateInstaller(final String ver) {
        final String version = ver == null ? "" : ver;
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    if (!getPackageManager().canRequestPackageInstalls()) {
                        updateWaitingPermission = true;
                        updateInstallLaunched = false;
                        notifyUpdateDownload("permission", "请在系统设置中允许“遇影”安装未知应用，返回后将继续", version);
                        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                        startActivityForResult(i, REQ_INSTALL_PERM);
                        return;
                    }
                    if (!version.equals(updateVerifiedVersion) || updateApkFile == null
                            || !updateApkFile.isFile() || updateApkFile.length() <= 0) {
                        notifyUpdateDownload("error", "安装包状态已失效，请重新检查更新", version);
                        return;
                    }
                    Uri uri = UpdateApkProvider.apkUri();
                    Intent install = new Intent(Intent.ACTION_VIEW);
                    install.setDataAndType(uri, UPDATE_APK_MIME);
                    install.setClipData(ClipData.newRawUri("apk", uri));
                    install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(install);
                    updateWaitingPermission = false;
                    updateInstallLaunched = true;
                    notifyUpdateDownload("installing", "已打开系统安装界面，请点击“安装”完成更新", version);
                } catch (Throwable t) {
                    updateWaitingPermission = false;
                    notifyUpdateDownload("error", "无法打开系统安装界面，请尝试手动安装", version);
                }
            }
        });
    }

    private String reverseGeocodeBigData(double lat, double lng) {
        try {
            String url = String.format(Locale.US,
                    "https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=%.6f&longitude=%.6f&localityLanguage=zh-Hans",
                    lat, lng);
            String body = httpGetText(url, 6000);
            if (body.isEmpty()) return "";
            JSONObject o = new JSONObject(body);
            String city = geoOpt(o, "city");
            if (city.isEmpty()) city = geoOpt(o, "principalSubdivision");
            String district = geoOpt(o, "locality");
            if (district.isEmpty()) district = geoOpt(o, "principalSubdivision");
            if (district.equals(city)) district = "";
            return joinPlace(city, district);
        } catch (Throwable t) {
            return "";
        }
    }

    private String reverseGeocodeNominatim(double lat, double lng) {
        try {
            String url = String.format(Locale.US,
                    "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=%.6f&lon=%.6f&accept-language=zh-CN",
                    lat, lng);
            String body = httpGetText(url, 7000);
            if (body.isEmpty()) return "";
            JSONObject o = new JSONObject(body);
            JSONObject a = o.optJSONObject("address");
            if (a == null) return "";
            String state = geoOpt(a, "state");
            String region = geoOpt(a, "region");
            String city = geoOpt(a, "city");
            String county = geoOpt(a, "county");
            String district = geoOpt(a, "city_district");
            if (district.isEmpty()) district = geoOpt(a, "district");
            String cityLabel;
            String districtLabel;
            if (city.endsWith("市") || city.endsWith("自治州") || city.endsWith("地区") || city.endsWith("盟")) {
                cityLabel = city;
                districtLabel = county.isEmpty() ? district : county;
            } else if (!region.isEmpty()) {
                cityLabel = region;
                districtLabel = city.isEmpty() ? county : city;
            } else {
                cityLabel = city.isEmpty() ? state : city;
                districtLabel = county.isEmpty() ? district : county;
            }
            if (districtLabel.isEmpty()) districtLabel = district;
            if (districtLabel.isEmpty()) districtLabel = county;
            return joinPlace(cityLabel, districtLabel);
        } catch (Throwable t) {
            return "";
        }
    }

    private String reverseGeocode(double lat, double lng) {
        if (!validGeo(lat, lng)) return "";
        String key = String.format(Locale.US, "%.3f,%.3f", lat, lng);
        String hit = geoCache.get(key);
        if (hit != null) return hit;
        String r = reverseGeocodeBigData(lat, lng);
        if (r.isEmpty()) r = reverseGeocodeNominatim(lat, lng);
        if (!r.isEmpty()) geoCache.put(key, r);
        return r;
    }

    private static boolean validGeo(double lat, double lng) {
        if (!Double.isFinite(lat) || !Double.isFinite(lng)) return false;
        if (lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) return false;
        if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return false;
        return true;
    }

    private String locationFromExif(ExifInterface ex) {
        if (ex == null) return "";
        try {
            float[] latlng = new float[2];
            if (ex.getLatLong(latlng) && validGeo(latlng[0], latlng[1])) {
                return reverseGeocode(latlng[0], latlng[1]);
            }
        } catch (Throwable ignored) {}
        return "";
    }

    private String locationFromContent(long id, boolean requireOriginal) {
        java.io.InputStream in = null;
        try {
            Uri uri = uriFor(id);
            if (uri == null) return "";
            if (requireOriginal) {
                try { uri = MediaStore.setRequireOriginal(uri); } catch (Throwable ignored) {}
            }
            in = getContentResolver().openInputStream(uri);
            if (in == null) return "";
            return locationFromExif(new ExifInterface(in));
        } catch (Throwable ignored) {
            return "";
        } finally {
            if (in != null) { try { in.close(); } catch (Throwable ignored) {} }
        }
    }

    private String locationFromFile(long id) {
        try {
            String rel = idToPath.get(id);
            String name = idToName.get(id);
            if (rel == null || name == null || name.isEmpty()) return "";
            File f = new File(Environment.getExternalStorageDirectory(), rel + name);
            if (!f.isFile() || !f.canRead()) return "";
            return locationFromExif(new ExifInterface(f.getAbsolutePath()));
        } catch (Throwable ignored) {
            return "";
        }
    }

    private void notifySimilarProgress(final int done, final int total, final int taskId) {
        final String js = "window.onSimilarProgress && window.onSimilarProgress(" + done + "," + total + "," + taskId + ")";
        webView.post(new Runnable() {
            @Override public void run() { webView.evaluateJavascript(js, null); }
        });
    }

    private void notifySimilarCanceled(final int taskId) {
        webView.post(new Runnable() {
            @Override public void run() { webView.evaluateJavascript("window.onSimilarCanceled && window.onSimilarCanceled(" + taskId + ")", null); }
        });
    }

    private void notifySimilarDone(final String json, final int taskId) {
        final String js = "window.onSimilarDone && window.onSimilarDone(" + JSONObject.quote(json == null ? "[]" : json) + "," + taskId + ")";
        webView.post(new Runnable() {
            @Override public void run() { webView.evaluateJavascript(js, null); }
        });
    }

    private static String fmtClock(int ms) {
        if (ms < 0) ms = 0;
        int total = ms / 1000;
        int m = total / 60;
        int s = total % 60;
        return String.format(Locale.ROOT, "%d:%02d", m, s);
    }

    // 返回键统一入口：只关闭播放器，绝不把同一次返回继续传给 WebView，避免一次返回连跳两层。
    private void handleVideoBack(Dialog d) {
        if (d == null || d != videoDialog) return;
        lastVideoBackUp = SystemClock.uptimeMillis();
        try { d.dismiss(); } catch (Throwable ignored) { if (videoDialog == d) videoDialog = null; }
    }

    private void videoLog(long id, String msg) {
        try {
            File dir = getExternalFilesDir("debug");
            if (dir != null) {
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, "video.log");
                FileOutputStream fos = new FileOutputStream(f, true);
                String ts = new java.text.SimpleDateFormat("HH:mm:ss.SSS", Locale.US).format(new java.util.Date());
                fos.write(("[" + ts + "] id=" + id + " " + msg + "\n").getBytes("UTF-8"));
                fos.close();
            }
        } catch (Throwable ignored) {}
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
                    Dialog prev = videoDialog;
                    videoDialog = null;
                    if (prev != null) {
                        try { prev.dismiss(); } catch (Throwable ignored) {}
                    }

                    final float density = getResources().getDisplayMetrics().density;
                    final boolean[] playing = {false};
                    final boolean[] seeking = {false};
                    final boolean[] prepared = {false};
                    final boolean[] closed = {false};
                    final float[] speed = {1f};
                    final float[] appliedSpeed = {1f};
                    final MediaPlayer[] mpRef = {null};
                    final Handler handler = new Handler(Looper.getMainLooper());
                    final StringBuilder dbgBuf = new StringBuilder();
                    final TextView dbgView = new TextView(MainActivity.this);
                    dbgView.setTextColor(0xFFFFE082);
                    dbgView.setTextSize(10f);
                    dbgView.setPadding((int) (6 * density), 4, (int) (6 * density), 4);
                    dbgView.setBackgroundColor(0x99000000);
                    dbgView.setMaxLines(8);
                    dbgBuf.append("id=").append(id).append(" ").append(uri).append(" mime=").append(idToMime.get(id)).append(" size=").append(idToSize.get(id));
                    dbgView.setText(dbgBuf.toString());
                    videoLog(id, "open uri=" + uri + " mime=" + idToMime.get(id) + " size=" + idToSize.get(id) + " sdk=" + Build.VERSION.SDK_INT);

                    FrameLayout root = new FrameLayout(MainActivity.this);
                    root.setBackgroundColor(Color.BLACK);

                    LinearLayout column = new LinearLayout(MainActivity.this);
                    column.setOrientation(LinearLayout.VERTICAL);
                    column.setBackgroundColor(Color.BLACK);
                    root.addView(column, new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

                    // 顶部返回条：独立占位，不覆盖视频画面
                    LinearLayout topBar = new LinearLayout(MainActivity.this);
                    topBar.setOrientation(LinearLayout.HORIZONTAL);
                    topBar.setGravity(Gravity.CENTER_VERTICAL);
                    topBar.setBackgroundColor(0xCC000000);
                    final TextView backBtn = new TextView(MainActivity.this);
                    backBtn.setText("‹ 返回");
                    backBtn.setTextColor(Color.WHITE);
                    backBtn.setTextSize(16f);
                    backBtn.setPadding((int) (14 * density), (int) (10 * density), (int) (14 * density), (int) (10 * density));
                    topBar.addView(backBtn, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                    topBar.addView(dbgView, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                    final TextView sysBtn = new TextView(MainActivity.this);
                    sysBtn.setText("系统播放");
                    sysBtn.setTextColor(Color.WHITE);
                    sysBtn.setTextSize(13f);
                    sysBtn.setPadding((int) (10 * density), (int) (10 * density), (int) (10 * density), (int) (10 * density));
                    topBar.addView(sysBtn, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                    column.addView(topBar, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

                    // 视频区域：VideoView 单独占一行，控制条放在它下方，不叠在画面之上
                    final VideoView vv = new VideoView(MainActivity.this);
                    vv.setBackgroundColor(Color.BLACK);
                    column.addView(vv, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

                    LinearLayout bar = new LinearLayout(MainActivity.this);
                    bar.setOrientation(LinearLayout.VERTICAL);
                    bar.setGravity(Gravity.BOTTOM);
                    bar.setBackgroundColor(0xEE000000);
                    bar.setPadding((int) (10 * density), (int) (6 * density), (int) (10 * density), (int) (8 * density));

                    LinearLayout topRow = new LinearLayout(MainActivity.this);
                    topRow.setOrientation(LinearLayout.HORIZONTAL);
                    topRow.setGravity(Gravity.CENTER_VERTICAL);

                    final TextView skipBackBtn = new TextView(MainActivity.this);
                    skipBackBtn.setText("-10秒");
                    skipBackBtn.setTextColor(Color.WHITE);
                    skipBackBtn.setTextSize(14f);
                    skipBackBtn.setGravity(Gravity.CENTER);
                    skipBackBtn.setPadding((int) (8 * density), (int) (10 * density), (int) (8 * density), (int) (10 * density));
                    topRow.addView(skipBackBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                    final TextView playBtn = new TextView(MainActivity.this);
                    playBtn.setText("暂停");
                    playBtn.setTextColor(Color.WHITE);
                    playBtn.setTextSize(15f);
                    playBtn.setGravity(Gravity.CENTER);
                    playBtn.setPadding((int) (10 * density), (int) (10 * density), (int) (10 * density), (int) (10 * density));
                    topRow.addView(playBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                    final TextView skipFwdBtn = new TextView(MainActivity.this);
                    skipFwdBtn.setText("+10秒");
                    skipFwdBtn.setTextColor(Color.WHITE);
                    skipFwdBtn.setTextSize(14f);
                    skipFwdBtn.setGravity(Gravity.CENTER);
                    skipFwdBtn.setPadding((int) (8 * density), (int) (10 * density), (int) (8 * density), (int) (10 * density));
                    topRow.addView(skipFwdBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                    final TextView speedBtn = new TextView(MainActivity.this);
                    speedBtn.setText("1.0×");
                    speedBtn.setTextColor(Color.WHITE);
                    speedBtn.setTextSize(14f);
                    speedBtn.setGravity(Gravity.CENTER);
                    speedBtn.setPadding((int) (8 * density), (int) (10 * density), (int) (8 * density), (int) (10 * density));
                    topRow.addView(speedBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                    bar.addView(topRow, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

                    LinearLayout bottomRow = new LinearLayout(MainActivity.this);
                    bottomRow.setOrientation(LinearLayout.HORIZONTAL);
                    bottomRow.setGravity(Gravity.CENTER_VERTICAL);

                    final SeekBar seek = new SeekBar(MainActivity.this);
                    bottomRow.addView(seek, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                    final TextView time = new TextView(MainActivity.this);
                    time.setText("0:00 / 0:00");
                    time.setTextColor(Color.WHITE);
                    time.setTextSize(12f);
                    time.setPadding((int) (8 * density), 0, (int) (4 * density), 0);
                    bottomRow.addView(time, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                    bar.addView(bottomRow, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                    column.addView(bar, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

                    final Dialog d = new Dialog(MainActivity.this, android.R.style.Theme_Black_NoTitleBar_Fullscreen) {
                        @Override public void onBackPressed() { handleVideoBack(this); }
                        @Override public boolean dispatchKeyEvent(KeyEvent event) {
                            if (event != null && event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
                                if (event.getAction() == KeyEvent.ACTION_UP) handleVideoBack(this);
                                return true;
                            }
                            return super.dispatchKeyEvent(event);
                        }
                    };

                    final Runnable applySpeed = new Runnable() {
                        @Override public void run() {
                            try {
                                MediaPlayer p = mpRef[0];
                                if (closed[0] || p == null || !vv.isPlaying()) return;
                                p.setPlaybackParams(p.getPlaybackParams().setSpeed(speed[0]));
                                appliedSpeed[0] = speed[0];
                            } catch (Throwable ignored) {}
                        }
                    };

                    backBtn.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) { handleVideoBack(d); }
                    });
                    sysBtn.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            try {
                                String mime = idToMime.get(id);
                                Uri u = uriFor(id);
                                Intent i = new Intent(Intent.ACTION_VIEW);
                                i.setDataAndType(u, mime != null ? mime : "video/*");
                                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                                videoLog(id, "external player " + u + " " + mime);
                                startActivity(Intent.createChooser(i, "用系统播放器打开"));
                                handleVideoBack(d);
                            } catch (Throwable t) {
                                Toast.makeText(MainActivity.this, "无法打开系统播放器", Toast.LENGTH_SHORT).show();
                            }
                        }
                    });
                    playBtn.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            if (!prepared[0] || closed[0]) return;
                            try {
                                if (vv.isPlaying()) {
                                    vv.pause();
                                    playing[0] = false;
                                    playBtn.setText("播放");
                                } else {
                                    if ("关闭".equals(String.valueOf(playBtn.getText()))) { handleVideoBack(d); return; }
                                    vv.start();
                                    playing[0] = true;
                                    playBtn.setText("暂停");
                                    if (speed[0] != appliedSpeed[0]) applySpeed.run();
                                }
                            } catch (Throwable ignored) {}
                        }
                    });
                    skipBackBtn.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            if (!prepared[0] || closed[0]) return;
                            try {
                                int dur = Math.max(0, vv.getDuration());
                                int target = Math.max(0, Math.min(dur, vv.getCurrentPosition() - 10000));
                                vv.seekTo(target);
                                seek.setProgress(target);
                                time.setText(fmtClock(target) + " / " + fmtClock(dur));
                            } catch (Throwable ignored) {}
                        }
                    });
                    skipFwdBtn.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            if (!prepared[0] || closed[0]) return;
                            try {
                                int dur = Math.max(0, vv.getDuration());
                                int target = Math.max(0, Math.min(dur, vv.getCurrentPosition() + 10000));
                                vv.seekTo(target);
                                seek.setProgress(target);
                                time.setText(fmtClock(target) + " / " + fmtClock(dur));
                            } catch (Throwable ignored) {}
                        }
                    });
                    speedBtn.setOnClickListener(new View.OnClickListener() {
                        @Override public void onClick(View v) {
                            if (!prepared[0] || closed[0]) return;
                            if (speed[0] < 1.25f) speed[0] = 1.5f;
                            else if (speed[0] < 1.75f) speed[0] = 2f;
                            else speed[0] = 1f;
                            speedBtn.setText(String.format(Locale.US, "%.1f×", speed[0]));
                            try {
                                if (vv.isPlaying()) applySpeed.run();
                            } catch (Throwable ignored) {}
                        }
                    });
                    seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                        @Override public void onProgressChanged(SeekBar sb, int progress, boolean fromUser) {
                            if (fromUser) {
                                int dur = seek.getMax();
                                time.setText(fmtClock(progress) + " / " + fmtClock(dur));
                            }
                        }
                        @Override public void onStartTrackingTouch(SeekBar sb) {
                            seeking[0] = true;
                        }
                        @Override public void onStopTrackingTouch(SeekBar sb) {
                            seeking[0] = false;
                            try { vv.seekTo(sb.getProgress()); } catch (Throwable ignored) {}
                        }
                    });

                    final Runnable tick = new Runnable() {
                        @Override public void run() {
                            if (closed[0]) return;
                            try {
                                if (prepared[0]) {
                                    int dur = vv.getDuration();
                                    int pos = vv.getCurrentPosition();
                                    if (dur > 0) {
                                        if (seek.getMax() != dur) seek.setMax(dur);
                                        if (!seeking[0]) {
                                            seek.setProgress(Math.max(0, Math.min(pos, dur)));
                                            time.setText(fmtClock(pos) + " / " + fmtClock(dur));
                                        }
                                    }
                                    boolean isp = vv.isPlaying();
                                    if (isp != playing[0]) {
                                        playing[0] = isp;
                                        playBtn.setText(isp ? "暂停" : "播放");
                                    }
                                    String st = "\npos=" + pos + "/" + dur + " pl=" + (isp ? 1 : 0)
                                            + " vw=" + vv.getWidth() + "x" + vv.getHeight()
                                            + " sh=" + (vv.isShown() ? 1 : 0) + " win=" + vv.getWindowVisibility();
                                    if (dbgBuf.length() > 600) dbgBuf.setLength(0);
                                    dbgBuf.append(st);
                                    dbgView.setText(dbgBuf.toString());
                                }
                            } catch (Throwable ignored) {}
                            handler.postDelayed(this, 500);
                        }
                    };

                    vv.setOnInfoListener(new MediaPlayer.OnInfoListener() {
                        @Override public boolean onInfo(MediaPlayer mp, int what, int extra) {
                            dbgBuf.append("\ninfo w=").append(what).append(" e=").append(extra);
                            dbgView.setText(dbgBuf.toString());
                            videoLog(id, "info w=" + what + " e=" + extra);
                            return false;
                        }
                    });
                    vv.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                        @Override public void onPrepared(MediaPlayer mp) {
                            if (closed[0]) return;
                            try {
                                dbgBuf.append("\nprep dur=").append(vv.getDuration()).append(" mp=").append(mp.getVideoWidth()).append("x").append(mp.getVideoHeight());
                                dbgView.setText(dbgBuf.toString());
                                videoLog(id, "prepared dur=" + vv.getDuration() + " mp=" + mp.getVideoWidth() + "x" + mp.getVideoHeight());
                                prepared[0] = true;
                                mpRef[0] = mp;
                                mp.setLooping(false);
                                int dur = vv.getDuration();
                                if (dur > 0) {
                                    seek.setMax(dur);
                                    time.setText("0:00 / " + fmtClock(dur));
                                }
                                appliedSpeed[0] = 1f;
                                vv.start();
                                playing[0] = true;
                                playBtn.setText("暂停");
                                handler.post(tick);
                            } catch (Throwable ignored) {}
                        }
                    });
                    vv.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                        @Override public boolean onError(MediaPlayer mp, int what, int extra) {
                            if (closed[0]) return true;
                            dbgBuf.append("\nERROR w=").append(what).append(" e=").append(extra);
                            dbgView.setText(dbgBuf.toString());
                            videoLog(id, "ERROR what=" + what + " extra=" + extra + " uri=" + uri);
                            Toast.makeText(MainActivity.this, "无法播放这个视频 (" + what + "/" + extra + ")", Toast.LENGTH_LONG).show();
                            playBtn.setText("关闭");
                            return true;
                        }
                    });
                    vv.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                        @Override public void onCompletion(MediaPlayer mp) {
                            playing[0] = false;
                            playBtn.setText("播放");
                        }
                    });

                    // 与 v1.4 相同的顺序：先 setVideoURI，再设置内容、显示
                    vv.setVideoURI(uri);

                    d.setContentView(root);
                    Window w = d.getWindow();
                    if (w != null) {
                        w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
                        w.setBackgroundDrawable(new ColorDrawable(Color.BLACK));
                        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        w.clearFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
                    }
                    d.setCancelable(true);
                    d.setCanceledOnTouchOutside(false);
                    d.setOnDismissListener(new DialogInterface.OnDismissListener() {
                        @Override public void onDismiss(DialogInterface di) {
                            closed[0] = true;
                            handler.removeCallbacksAndMessages(null);
                            try { vv.setOnPreparedListener(null); } catch (Throwable ignored) {}
                            try { vv.setOnErrorListener(null); } catch (Throwable ignored) {}
                            try { vv.stopPlayback(); } catch (Throwable ignored) {}
                            try { setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT); } catch (Throwable ignored) {}
                            if (videoDialog == d) videoDialog = null;
                        }
                    });
                    videoDialog = d;
                    try { setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR); } catch (Throwable ignored) {}
                    d.show();
                    handler.postDelayed(new Runnable() {
                        @Override public void run() {
                            if (closed[0] || prepared[0]) return;
                            dbgBuf.append("\nNO-PREP 6s vw=").append(vv.getWidth()).append("x").append(vv.getHeight()).append(" shown=").append(vv.isShown());
                            dbgView.setText(dbgBuf.toString());
                            videoLog(id, "NO-PREP 6s view=" + vv.getWidth() + "x" + vv.getHeight() + " shown=" + vv.isShown());
                        }
                    }, 6000);
                } catch (Throwable t) {
                    videoDialog = null;
                    Toast.makeText(MainActivity.this, "无法播放这个视频", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    // ---------- postcard ----------

    private WebResourceResponse servePostcardPreview(Uri uri) {
        try {
            java.util.List<String> segs = uri.getPathSegments();
            if (segs == null || segs.size() != 2 || !"pc".equals(segs.get(0))) return notFound();
            long token = Long.parseLong(segs.get(1));
            File file;
            synchronized (postcardLock) {
                if (postcardTicket == null || postcardTicket.token != token || postcardFile == null) return notFound();
                if (!postcardGuard.isCurrent(postcardTicket)) return notFound();
                file = postcardFile;
            }
            if (!file.isFile() || !PostcardFiles.isOwnFileName(file.getName())) return notFound();
            java.io.FileInputStream in = new java.io.FileInputStream(file);
            WebResourceResponse resp = new WebResourceResponse("image/jpeg", null, in);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("X-Content-Type-Options", "nosniff");
            resp.setResponseHeaders(headers);
            return resp;
        } catch (Throwable t) {
            return notFound();
        }
    }

    private void deliverPostcardResult(final String json) {
        if (webView == null) return;
        final String js = "window.onPostcardResult && window.onPostcardResult(" + JSONObject.quote(json) + ")";
        webView.post(new Runnable() {
            @Override public void run() {
                try { if (webView != null) webView.evaluateJavascript(js, null); }
                catch (Throwable ignored) {}
            }
        });
    }

    private String postcardIdentity(long id) {
        String vol = idToVol.get(id);
        String path = idToPath.get(id);
        String name = idToName.get(id);
        Long size = idToSize.get(id);
        Long date = idToDate.get(id);
        Integer type = idToType.get(id);
        String mime = idToMime.get(id);
        return id + "|" + (vol == null ? "" : vol) + "|" + (path == null ? "" : path)
                + "|" + (name == null ? "" : name) + "|" + (size == null ? -1L : size.longValue())
                + "|" + (date == null ? -1L : date.longValue())
                + "|" + (type == null ? "" : type.toString())
                + "|" + (mime == null ? "" : mime);
    }

    private Uri postcardSourceUri(long id) {
        if (id <= 0L || (id & 1L) != 0L) return null;
        Integer type = idToType.get(id);
        String mime = idToMime.get(id);
        String vol = idToVol.get(id);
        if (type == null || type.intValue() != 1 || mime == null || !mime.startsWith("image/")) return null;
        // 模块只允许 external 卷的图片 URI；其他卷明确拒绝，避免用错 ID 取到另一卷的照片。
        if (vol == null || !(vol.equals("external") || vol.equals("external_primary"))) return null;
        if (!idToVol.containsKey(id) || !idToPath.containsKey(id) || !idToName.containsKey(id)
                || !idToSize.containsKey(id) || !idToDate.containsKey(id)) return null;
        Uri uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id >> 1);
        return PostcardPhotos.isAllowedUri(uri) ? uri : null;
    }

    private void postcardFail(String callbackId, long pageGen, String code, String message, long token) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("callbackId", callbackId == null ? "" : callbackId);
            o.put("pageGen", pageGen);
            o.put("token", token);
            o.put("code", code == null ? "postcard_error" : code);
            o.put("message", message == null ? "明信片生成失败，请重试" : message);
            deliverPostcardResult(o.toString());
        } catch (Throwable ignored) {}
    }

    private void postcardPrepare(final long assetId, final String payloadJson, final String callbackId, final long pageGen) {
        try {
            if (pageGen <= 0L) { postcardFail(callbackId, pageGen, "bad_spec", "明信片请求已失效", 0L); return; }
            final Uri uri = postcardSourceUri(assetId);
            if (uri == null) { postcardFail(callbackId, pageGen, "bad_source", "照片不在可用索引中，请返回相册刷新", 0L); return; }
            JSONObject req = new JSONObject(payloadJson == null ? "" : payloadJson);
            PostcardTemplate tpl = PostcardTemplate.fromId(req.optString("template", "today"));
            if (tpl == null) { postcardFail(callbackId, pageGen, "bad_spec", "不支持的明信片样式", 0L); return; }
            final PostcardSpec spec = PostcardSpec.builder(tpl)
                    .caption(req.optString("caption", ""))
                    .year(req.optString("year", ""))
                    .showYear(req.optBoolean("showYear", true))
                    .fullDate(req.optString("fullDate", ""))
                    .sourceLabel(req.optString("sourceLabel", "那年今日"))
                    .city(req.optString("city", ""))
                    .showLocation(req.optBoolean("showLocation", false))
                    .time(req.optString("time", ""))
                    .build();
            final String identity = postcardIdentity(assetId);
            final PostcardJobGuard.Ticket ticket;
            final File out;
            synchronized (postcardLock) {
                if (postcardGuard.isBusy()) {
                    postcardFail(callbackId, pageGen, "busy", "正在生成，请稍候", 0L);
                    return;
                }
                ticket = postcardGuard.begin(pageGen, identity, PostcardTemplate.VERSION);
                if (ticket == null) {
                    postcardFail(callbackId, pageGen, "busy", "正在生成，请稍候", 0L);
                    return;
                }
                try {
                    out = PostcardFiles.newTempFile(getCacheDir(), PostcardFiles.Format.JPEG);
                } catch (PostcardException e) {
                    postcardGuard.finish(ticket);
                    postcardFail(callbackId, pageGen, e.code, e.getMessage(), 0L);
                    return;
                }
                postcardTicket = ticket;
                postcardFile = out;
                postcardAssetId = assetId;
            }
            new Thread(new Runnable() {
                @Override public void run() {
                    Bitmap photo = null;
                    Bitmap card = null;
                    try {
                        photo = PostcardPhotos.decode(getContentResolver(), uri);
                        if (!postcardGuard.isCurrent(ticket)) return;
                        card = PostcardRenderer.render(spec, photo);
                        if (!postcardGuard.isCurrent(ticket)) return;
                        PostcardFiles.encode(card, out, PostcardFiles.Format.JPEG);
                        if (!postcardGuard.isCurrent(ticket)) {
                            PostcardFiles.discard(getCacheDir(), out);
                            return;
                        }
                        JSONObject o = new JSONObject();
                        o.put("ok", true);
                        o.put("op", "prepare");
                        o.put("callbackId", callbackId == null ? "" : callbackId);
                        o.put("pageGen", pageGen);
                        o.put("token", ticket.token);
                        o.put("assetId", assetId);
                        o.put("tokenValue", ticket.token);
                        o.put("url", "https://postcard.local/pc/" + ticket.token);
                        o.put("width", card.getWidth());
                        o.put("height", card.getHeight());
                        deliverPostcardResult(o.toString());
                    } catch (PostcardException e) {
                        synchronized (postcardLock) {
                            if (postcardTicket == ticket) {
                                postcardGuard.finish(ticket);
                                postcardTicket = null;
                                postcardFile = null;
                            }
                            PostcardFiles.discard(getCacheDir(), out);
                        }
                        postcardFail(callbackId, pageGen, e.code, e.getMessage(), 0L);
                    } catch (Throwable t) {
                        synchronized (postcardLock) {
                            if (postcardTicket == ticket) {
                                postcardGuard.finish(ticket);
                                postcardTicket = null;
                                postcardFile = null;
                            }
                            PostcardFiles.discard(getCacheDir(), out);
                        }
                        postcardFail(callbackId, pageGen, "render_failed", "明信片生成失败，请重试", 0L);
                    } finally {
                        if (card != null) card.recycle();
                        if (photo != null) photo.recycle();
                    }
                }
            }, "postcard-render").start();
        } catch (PostcardException e) {
            postcardFail(callbackId, pageGen, e.code, e.getMessage(), 0L);
        } catch (Throwable t) {
            postcardFail(callbackId, pageGen, "bad_spec", "明信片内容格式有误", 0L);
        }
    }

    private void postcardShare(final long token, final String callbackId, final long pageGen) {
        final PostcardJobGuard.Ticket ticket;
        final File file;
        final Intent chooser;
        synchronized (postcardLock) {
            if (postcardTicket == null || postcardTicket.token != token || postcardFile == null
                    || !postcardGuard.isCurrent(postcardTicket)) {
                postcardFail(callbackId, pageGen, "stale", "明信片已失效，请重新生成", 0L);
                return;
            }
            ticket = postcardTicket;
            file = postcardFile;
        }
        try {
            chooser = PostcardSharer.buildChooser(file);
        } catch (PostcardException e) {
            postcardFail(callbackId, pageGen, e.code, e.getMessage(), 0L);
            return;
        } catch (Throwable t) {
            postcardFail(callbackId, pageGen, "share_failed", "暂时无法打开系统分享", 0L);
            return;
        }
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    startActivity(chooser);
                    synchronized (postcardLock) {
                        if (postcardTicket == ticket) {
                            postcardGuard.finish(ticket);
                            postcardTicket = null;
                            postcardFile = null;
                        }
                    }
                    try {
                        JSONObject o = new JSONObject();
                        o.put("ok", true);
                        o.put("op", "share");
                        o.put("callbackId", callbackId == null ? "" : callbackId);
                        o.put("pageGen", pageGen);
                        o.put("token", token);
                        deliverPostcardResult(o.toString());
                    } catch (Throwable ignored) {}
                } catch (Throwable t) {
                    postcardFail(callbackId, pageGen, "share_failed", "暂时无法打开系统分享", 0L);
                }
            }
        });
    }

    private void postcardCancel(long token) {
        synchronized (postcardLock) {
            if (postcardTicket == null) return;
            if (token > 0L && postcardTicket.token != token) return;
            PostcardJobGuard.Ticket t = postcardTicket;
            File f = postcardFile;
            postcardTicket = null;
            postcardFile = null;
            postcardAssetId = 0L;
            postcardGuard.cancel();
            if (t != null && f != null) PostcardFiles.discard(getCacheDir(), f);
        }
    }

    private void deliverStoryResult(final String json) {
        if (webView == null) return;
        final String js = "window.onStoryResult && window.onStoryResult(" + JSONObject.quote(json) + ")";
        webView.post(new Runnable() {
            @Override public void run() {
                try { if (webView != null) webView.evaluateJavascript(js, null); }
                catch (Throwable ignored) {}
            }
        });
    }

    private boolean storyTargetInIndex(JSONObject req) {
        try {
            long id = req.optLong("id", 0L);
            if (id <= 0 || (id & 1L) != 0) return false;
            if (!idToVol.containsKey(id) || !idToPath.containsKey(id)
                    || !idToName.containsKey(id) || !idToSize.containsKey(id)
                    || !idToDate.containsKey(id)) return false;
            Long size = idToSize.get(id);
            Long date = idToDate.get(id);
            if (size == null || date == null) return false;
            String vol = idToVol.get(id);
            String path = idToPath.get(id);
            String name = idToName.get(id);
            if (vol == null || path == null || name == null) return false;
            return vol.equals(req.optString("vol", ""))
                    && path.equals(req.optString("p", ""))
                    && name.equals(req.optString("n", ""))
                    && size.longValue() == req.optLong("s", -1L)
                    && date.longValue() == req.optLong("d", -1L);
        } catch (Throwable t) {
            return false;
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String postcardTemplates() {
            try {
                JSONArray arr = new JSONArray();
                for (PostcardTemplate t : PostcardTemplate.values()) {
                    JSONObject o = new JSONObject();
                    o.put("id", t.id);
                    o.put("name", t.displayName);
                    o.put("version", PostcardTemplate.VERSION);
                    arr.put(o);
                }
                return arr.toString();
            } catch (Throwable t) {
                return "[]";
            }
        }

        @JavascriptInterface
        public void postcardPrepare(long assetId, String payloadJson, String callbackId, long pageGen) {
            MainActivity.this.postcardPrepare(assetId, payloadJson, callbackId, pageGen);
        }

        @JavascriptInterface
        public void postcardShare(long token, String callbackId, long pageGen) {
            MainActivity.this.postcardShare(token, callbackId, pageGen);
        }

        @JavascriptInterface
        public void postcardCancel(long token) {
            MainActivity.this.postcardCancel(token);
        }

        @JavascriptInterface
        public void storyRequest(String requestJson) {
            if (storyStore == null) return;
            JSONObject req = null;
            try { req = new JSONObject(requestJson == null ? "" : requestJson); }
            catch (Throwable ignored) {}
            if (req == null || !storyTargetInIndex(req)) {
                try {
                    JSONObject res = new JSONObject();
                    if (req != null) {
                        res.put("reqId", req.optString("reqId", ""));
                        res.put("op", req.optString("op", ""));
                        res.put("id", req.optLong("id", 0L));
                        res.put("gen", req.optLong("gen", 0L));
                    }
                    res.put("ok", false);
                    res.put("status", "unavailable");
                    res.put("message", "照片已不在当前索引中，请刷新相册后重试");
                    deliverStoryResult(res.toString());
                } catch (Throwable ignored) {}
                return;
            }
            storyStore.handleAsync(requestJson, new StoryStore.Callback() {
                @Override public void onResult(final String json) {
                    deliverStoryResult(json);
                }
            });
        }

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
        public boolean hasLocationPermission() {
            return hasMediaLocationPermission();
        }

        @JavascriptInterface
        public void requestLocationPermission() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    doRequestLocationPermission();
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
        public String geoIndex() {
            try {
                if (!hasMediaLocationPermission()) return "[]";
                JSONArray arr = new JSONArray();
                collectGeo(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, false, arr);
                collectGeo(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true, arr);
                return arr.toString();
            } catch (Throwable t) {
                Log.w(TAG, "geoIndex failed", t);
                return "[]";
            }
        }

        @JavascriptInterface
        public String liveInfo(long id) {
            try {
                String meta = liveMetaFor(id);
                if (meta == null || meta.isEmpty()) return "";
                JSONObject o = new JSONObject();
                o.put("live", true);
                if (meta.startsWith("vid:")) {
                    long vid;
                    try { vid = Long.parseLong(meta.substring(4)); } catch (Throwable t) { return ""; }
                    boolean headOk = Boolean.TRUE.equals(liveHeadOk.get(id));
                    if (headOk) scheduleLiveCacheConfirm(id, vid);
                    Long sz = idToSize.get(vid);
                    o.put("size", sz == null ? 0L : sz.longValue());
                    o.put("source", "paired");
                    o.put("companionId", vid);
                } else {
                    String[] p = meta.split(":");
                    if (p.length != 2) return "";
                    o.put("size", Long.parseLong(p[1]));
                    o.put("source", "embedded");
                }
                return o.toString();
            } catch (Throwable t) {
                return "";
            }
        }

        @JavascriptInterface
        public void setLiveCacheEnabled(boolean on) {
            getSharedPreferences("live_cache", MODE_PRIVATE).edit().putBoolean("enabled", on).apply();
            liveCacheEnabledField = on;
            if (!on) clearLiveCacheForPermission();
        }

        @JavascriptInterface
        public String liveCacheHits() {
            return liveCacheHitsJson();
        }

        @JavascriptInterface
        public void liveCacheFinish(long token) {
            finishLiveCache(token);
        }

        @JavascriptInterface
        public String liveFileUrl(long id) {
            try {
                File f = extractedLive(id);
                if (f == null) return "";
                return "file://" + f.getAbsolutePath();
            } catch (Throwable t) { return ""; }
        }

        @JavascriptInterface
        public String liveDebug(long id) {
            try {
                File f = extractedLive(id);
                String d = liveDbg.get(id);
                if (d == null) d = f != null ? ("file:" + f.length()) : String.valueOf(liveMetaFor(id));
                return d;
            } catch (Throwable t) {
                return "exc:" + t;
            }
        }

        @JavascriptInterface
        public void trashAssets(String idsJson) {
            doTrash(idsJson);
        }

        @JavascriptInterface
        public String listSystemTrash() {
            return listSystemTrashJson();
        }

        @JavascriptInterface
        public void restoreTrash(String idsJson) {
            doRestore(idsJson);
        }

        @JavascriptInterface
        public void deleteTrash(String token) {
            doPurge(token);
        }

        @JavascriptInterface
        public void deleteTrashBatch(String token) {
            doPurgeBatch(token);
        }

        @JavascriptInterface
        public void moveToAlbum(String idsJson, String album) {
            doMove(idsJson, album);
        }

        @JavascriptInterface
        public void openAsset(final long id) {
            final Uri uri = uriFor(id);
            if (uri == null) {
                showToast("无法打开：媒体地址无效");
                return;
            }
            final String mime = idToMime.get(id);
            final int t = (id & 1L) == 1L ? 3 : 1;
            final String m = mime != null ? mime : (t == 3 ? "video/*" : "image/*");
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    String err = verifyMedia(id, uri);
                    if (err != null) {
                        showToast(err);
                        return;
                    }
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(uri, m);
                        i.setClipData(ClipData.newRawUri("", uri));
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        ResolveInfo viewer = pickSystemViewer(i);
                        if (viewer != null && viewer.activityInfo != null) {
                            i.setComponent(new ComponentName(viewer.activityInfo.packageName, viewer.activityInfo.name));
                            startActivity(i);
                        } else {
                            startActivity(Intent.createChooser(i, "打开"));
                        }
                    } catch (Throwable e) {
                        Log.w(TAG, "openAsset failed", e);
                        showToast("无法打开：没有可用的查看器，或目标已不可访问");
                    }
                }
            });
        }


        @JavascriptInterface
        public void playVideo(final long id) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(MainActivity.this, PlayerActivity.class);
                        i.putExtra("id", id);
                        startActivity(i);
                    } catch (Throwable t) {
                        Toast.makeText(MainActivity.this, "无法打开视频播放器", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        // 网页返回分发前先问原生：播放器开着就只关播放器，一次返回不会连跳预览和卡牌。
        @JavascriptInterface
        public boolean closeVideoIfOpen() {
            final Dialog vd = videoDialog;
            if (vd == null || !vd.isShowing()) return false;
            lastVideoBackUp = SystemClock.uptimeMillis();
            runOnUiThread(new Runnable() {
                @Override public void run() { handleVideoBack(vd); }
            });
            return true;
        }

        @JavascriptInterface
        public void scanSimilar(String idsJson, boolean force, int taskId) {
            if (idsJson == null) return;
            startSimilarScan(idsJson, force, taskId);
        }

        @JavascriptInterface
        public void cancelSimilarScan() {
            synchronized (scanLock) { scanCancel = true; scanTask++; }
        }

        @JavascriptInterface
        public void scanDeep(String idsJson, boolean force, int taskId) {
            if (idsJson == null) return;
            startDeepScan(idsJson, force, taskId);
        }

        @JavascriptInterface
        public void cancelDeepScan() {
            synchronized (deepLock) { deepCancel = true; deepTask++; }
        }

        @JavascriptInterface
        public void verifyDuplicates(String groupsJson, int taskId) {
            if (groupsJson == null) return;
            startDuplicateVerify(groupsJson, taskId);
        }

        @JavascriptInterface
        public void cancelDuplicates() {
            synchronized (dupLock) { dupCancel = true; dupTask++; }
        }

        @JavascriptInterface
        public String deepCache() {
            try {
                File f = new File(getFilesDir(), "deep_scan_v1.json");
                if (!f.exists()) return "{}";
                return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
            } catch (Throwable e) {
                Log.w(TAG, "read deep cache failed", e);
                return "{}";
            }
        }

        @JavascriptInterface
        public String powerStatus() {
            try {
                IntentFilter f = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
                Intent b = registerReceiver(null, f);
                if (b == null) return "{\"charging\":true,\"level\":-1}";
                int status = b.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL;
                int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                int pct = (level >= 0 && scale > 0) ? Math.round(level * 100f / scale) : -1;
                return "{\"charging\":" + charging + ",\"level\":" + pct + "}";
            } catch (Throwable e) {
                return "{\"charging\":true,\"level\":-1}";
            }
        }

        @JavascriptInterface
        public String appVersion() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Throwable t) { return ""; }
        }

        private void notifyUpdateCheck(JSONObject res) {
            try {
                final String js = "window.onUpdateCheck && window.onUpdateCheck(" + JSONObject.quote(res.toString()) + ")";
                if (webView == null) return;
                webView.post(new Runnable() {
                    @Override public void run() {
                        try { if (webView != null) webView.evaluateJavascript(js, null); } catch (Throwable ignored) {}
                    }
                });
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public void checkUpdate(final boolean manual) {
            new Thread(new Runnable() {
                @Override public void run() {
                    JSONObject res = new JSONObject();
                    try {
                        String cur = currentVersionName();
                        res.put("ok", false);
                        res.put("current", cur);
                        res.put("manual", manual);
                        if (updateChecking) {
                            res.put("error", "正在检查更新，请稍候");
                            notifyUpdateCheck(res);
                            return;
                        }
                        updateChecking = true;
                        try {
                            String body = httpGetText(UPDATE_RELEASES_API, 10000);
                            if (body == null || body.isEmpty()) {
                                res.put("error", "无法连接更新服务器，请检查网络后重试");
                                notifyUpdateCheck(res);
                                return;
                            }
                            JSONArray arr = new JSONArray(body);
                            String bestVer = "", bestUrl = "";
                            long bestSize = 0;
                            String bestNotes = "", bestPublished = "";
                            String bestSha = "";
                            for (int i = 0; i < arr.length(); i++) {
                                JSONObject rel = arr.optJSONObject(i);
                                if (rel == null || rel.optBoolean("draft", false) || rel.optBoolean("prerelease", false)) continue;
                                String tag = rel.optString("tag_name", "").trim();
                                String ver = normalizeUpdateVersion(tag);
                                if (updateVersionParts(ver) == null) continue;
                                JSONArray assets = rel.optJSONArray("assets");
                                if (assets == null) continue;
                                JSONObject chosen = null, only = null;
                                int apkCount = 0;
                                String verLower = ver.toLowerCase(Locale.US);
                                for (int j = 0; j < assets.length(); j++) {
                                    JSONObject a = assets.optJSONObject(j);
                                    if (a == null) continue;
                                    String name = a.optString("name", "");
                                    if (!name.toLowerCase(Locale.US).endsWith(".apk")) continue;
                                    apkCount++;
                                    only = a;
                                    if (name.toLowerCase(Locale.US).contains("v" + verLower)) {
                                        chosen = a;
                                        break;
                                    }
                                }
                                if (chosen == null && apkCount == 1) chosen = only;
                                if (chosen == null) continue;
                                String url = chosen.optString("browser_download_url", "");
                                if (!url.startsWith(UPDATE_DOWNLOAD_PREFIX)) continue;
                                if (bestVer.isEmpty() || compareUpdateVersions(ver, bestVer) > 0) {
                                    bestVer = ver;
                                    bestUrl = url;
                                    bestSize = chosen.optLong("size", 0);
                                    bestNotes = rel.isNull("body") ? "" : rel.optString("body", "");
                                    bestPublished = rel.isNull("published_at") ? "" : rel.optString("published_at", "");
                                    bestSha = normalizeUpdateSha(chosen.optString("digest", ""));
                                }
                            }
                            if (bestVer.isEmpty()) {
                                res.put("ok", true);
                                res.put("available", false);
                                res.put("latest", "");
                                notifyUpdateCheck(res);
                                return;
                            }
                            boolean available = compareUpdateVersions(bestVer, cur) > 0;
                            res.put("ok", true);
                            res.put("available", available);
                            res.put("latest", bestVer);
                            res.put("notes", bestNotes.length() > 4000 ? bestNotes.substring(0, 4000) : bestNotes);
                            res.put("published", bestPublished);
                            if (available) {
                                res.put("version", bestVer);
                                res.put("size", bestSize);
                                updateVersion = bestVer;
                                updateApkUrl = bestUrl;
                                updateAssetSize = bestSize;
                                updateSha256 = bestSha;
                            }
                            notifyUpdateCheck(res);
                        } finally {
                            updateChecking = false;
                        }
                    } catch (Throwable t) {
                        updateChecking = false;
                        try {
                            res.put("ok", false);
                            res.put("error", "更新信息解析失败，请稍后重试");
                            notifyUpdateCheck(res);
                        } catch (Throwable ignored) {}
                    }
                }
            }, "UpdateCheck").start();
        }

        @JavascriptInterface
        public void downloadUpdate() {
            final String ver = updateVersion;
            final String url = updateApkUrl;
            final String cur = currentVersionName();
            final long assetSize = updateAssetSize;
            final String assetSha = updateSha256 == null ? "" : updateSha256;
            if (ver == null || ver.isEmpty() || url == null || !url.startsWith(UPDATE_DOWNLOAD_PREFIX) || compareUpdateVersions(ver, cur) <= 0) {
                notifyUpdateDownload("error", "更新信息已失效，请重新检查更新", "");
                return;
            }
            if (updateDownloading) return;
            File verifiedFile = UpdateApkProvider.apkFile(MainActivity.this);
            if (ver.equals(updateVerifiedVersion) && verifiedFile.isFile() && verifiedFile.length() > 0
                    && (assetSha.isEmpty() || assetSha.equals(sha256Hex(verifiedFile)))
                    && verifyUpdateApk(verifiedFile, ver).isEmpty()) {
                updateApkFile = verifiedFile;
                launchUpdateInstaller(ver);
                return;
            }
            updateDownloading = true;
            updateVerifiedVersion = "";
            updateInstallLaunched = false;
            updateWaitingPermission = false;
            updateApkFile = null;
            notifyUpdateDownload("downloading", "正在下载更新…", ver, -1);
            new Thread(new Runnable() {
                @Override public void run() {
                    File part = null;
                    HttpURLConnection active = null;
                    try {
                        File dir = new File(getFilesDir(), "updates");
                        if (!dir.exists() && !dir.mkdirs()) {
                            notifyUpdateDownload("error", "无法创建更新目录", ver);
                            return;
                        }
                        File outFile = new File(dir, UpdateApkProvider.APK_NAME);
                        part = new File(dir, UpdateApkProvider.APK_NAME + ".part");
                        if (part.exists()) part.delete();
                        long need = assetSize > 0 ? assetSize : 0L;
                        if (need > 0 && dir.getUsableSpace() > 0 && dir.getUsableSpace() < need + 4L * 1024L * 1024L) {
                            notifyUpdateDownload("error", "存储空间不足，无法下载更新", ver);
                            return;
                        }
                        String current = url;
                        int hops = 0;
                        while (true) {
                            if (!updateUrlAllowed(current, hops == 0)) {
                                notifyUpdateDownload("error", "更新下载地址不安全，已取消", ver);
                                return;
                            }
                            URL u = new URL(current);
                            HttpURLConnection c = (HttpURLConnection) u.openConnection();
                            active = c;
                            c.setInstanceFollowRedirects(false);
                            c.setConnectTimeout(15000);
                            c.setReadTimeout(25000);
                            c.setUseCaches(false);
                            c.setRequestProperty("Accept", "application/octet-stream");
                            c.setRequestProperty("Accept-Encoding", "identity");
                            c.setRequestProperty("User-Agent", "YuyingUpdater/" + cur);
                            int code = c.getResponseCode();
                            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                                String loc = c.getHeaderField("Location");
                                c.disconnect();
                                active = null;
                                if (loc == null || loc.isEmpty() || hops >= 5) {
                                    notifyUpdateDownload("error", "下载跳转异常，请稍后重试", ver);
                                    return;
                                }
                                hops++;
                                current = new URL(u, loc).toString();
                                continue;
                            }
                            if (code != 200) {
                                c.disconnect();
                                active = null;
                                notifyUpdateDownload("error", "下载地址返回错误（" + code + "）", ver);
                                return;
                            }
                            long cl = -1L;
                            try { cl = c.getContentLengthLong(); } catch (Throwable ignored) {}
                            if (assetSize > 0 && cl > 0 && cl != assetSize) {
                                c.disconnect();
                                active = null;
                                notifyUpdateDownload("error", "安装包大小与发布信息不一致", ver);
                                return;
                            }
                            long total = cl > 0 ? cl : (assetSize > 0 ? assetSize : -1L);
                            long written = 0L;
                            int lastPct = -1;
                            long lastEmit = 0L;
                            long startAt = SystemClock.uptimeMillis();
                            try (InputStream in = c.getInputStream();
                                 OutputStream os = new FileOutputStream(part)) {
                                byte[] buf = new byte[16 * 1024];
                                int n;
                                while ((n = in.read(buf)) != -1) {
                                    if (n == 0) continue;
                                    os.write(buf, 0, n);
                                    written += n;
                                    long now = SystemClock.uptimeMillis();
                                    if (written > 200L * 1024L * 1024L || (total > 0 && written > total)) {
                                        notifyUpdateDownload("error", "下载内容超过预期大小，已取消", ver);
                                        return;
                                    }
                                    if (now - startAt > 10L * 60L * 1000L) {
                                        notifyUpdateDownload("error", "下载超时，请检查网络后重试", ver);
                                        return;
                                    }
                                    if (total > 0) {
                                        int pct = (int) Math.min(100L, written * 100L / total);
                                        if (pct != lastPct && (now - lastEmit >= 120L || pct == 100)) {
                                            lastPct = pct;
                                            lastEmit = now;
                                            notifyUpdateDownload("downloading", "正在下载更新 " + pct + "%", ver, pct);
                                        }
                                    } else if (now - lastEmit >= 800L) {
                                        lastEmit = now;
                                        notifyUpdateDownload("downloading", "正在下载更新…已下载 " + (written / 1024L) + " KB", ver, -1);
                                    }
                                }
                                os.flush();
                            } finally {
                                c.disconnect();
                                active = null;
                            }
                            if (written <= 0) {
                                notifyUpdateDownload("error", "下载内容为空，请稍后重试", ver);
                                return;
                            }
                            if (total > 0 && written != total) {
                                notifyUpdateDownload("error", "下载未完成，请检查网络后重试", ver);
                                return;
                            }
                            break;
                        }
                        notifyUpdateDownload("verifying", "下载完成，正在校验安装包…", ver);
                        if (part.length() <= 0 || (assetSize > 0 && part.length() != assetSize)) {
                            notifyUpdateDownload("error", "安装包大小校验失败，请重新下载", ver);
                            return;
                        }
                        if (!assetSha.isEmpty()) {
                            String actual = sha256Hex(part);
                            if (!assetSha.equals(actual)) {
                                notifyUpdateDownload("error", "安装包完整性校验失败，请重新下载", ver);
                                return;
                            }
                        }
                        if (outFile.exists()) outFile.delete();
                        if (!part.renameTo(outFile)) {
                            notifyUpdateDownload("error", "无法保存安装包，请重试", ver);
                            return;
                        }
                        String bad = verifyUpdateApk(outFile, ver);
                        if (!bad.isEmpty()) {
                            try { outFile.delete(); } catch (Throwable ignored) {}
                            notifyUpdateDownload("error", bad, ver);
                            return;
                        }
                        updateApkFile = outFile;
                        updateVerifiedVersion = ver;
                        launchUpdateInstaller(ver);
                    } catch (Throwable t) {
                        try { if (active != null) active.disconnect(); } catch (Throwable ignored) {}
                        notifyUpdateDownload("error", "更新下载失败，请检查网络后重试", ver);
                    } finally {
                        if (part != null && part.exists()) {
                            try { part.delete(); } catch (Throwable ignored) {}
                        }
                        updateDownloading = false;
                    }
                }
            }, "UpdateDownload").start();
        }

        @JavascriptInterface
        public void setKeepAwake(final boolean on) {
            keepAwake = on;
            runOnUiThread(new Runnable() {
                @Override public void run() { applyKeepAwake(); }
            });
        }

        @JavascriptInterface
        public void assetLocation(final long id, final boolean allowNetwork) {
            new Thread(new Runnable() {
                @Override public void run() {
                    String text = "";
                    try {
                        if (allowNetwork) {
                            boolean canLoc = hasMediaLocationPermission();
                            if (canLoc) text = locationFromContent(id, true);
                            if (text.isEmpty()) text = locationFromFile(id);
                            if (text.isEmpty()) text = locationFromContent(id, false);
                        }
                    } catch (Throwable ignored) {}
                    final String js = "window.onLocationResult && window.onLocationResult(" + id + "," + JSONObject.quote(text) + ")";
                    webView.post(new Runnable() {
                        @Override public void run() { try { webView.evaluateJavascript(js, null); } catch (Throwable ignored) {} }
                    });
                }
            }, "AssetLocation").start();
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
         public boolean copyText(final String text) {
             if (text == null) return false;
             final String value = text;
             final boolean[] ok = { false };
             final Runnable write = new Runnable() {
                 @Override public void run() {
                     try {
                         ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                         if (cm != null) {
                             cm.setPrimaryClip(ClipData.newPlainText("遇影", value));
                             ok[0] = true;
                         }
                     } catch (Throwable ignored) {}
                 }
             };
             try {
                 if (Looper.myLooper() == Looper.getMainLooper()) {
                     write.run();
                 } else {
                     final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
                     runOnUiThread(new Runnable() {
                         @Override public void run() {
                             try { write.run(); } finally { latch.countDown(); }
                         }
                     });
                     latch.await(1500, java.util.concurrent.TimeUnit.MILLISECONDS);
                 }
             } catch (Throwable ignored) {}
             return ok[0];
         }

         @JavascriptInterface
         public void openExternalUrl(final String url) {
             if (url == null) return;
             final String u = url.trim();
             if (!u.equals("https://github.com/woodennelly-pixel/album-cleaner") && !u.equals("https://github.com/woodennelly-pixel/album-cleaner/")) return;
             runOnUiThread(new Runnable() {
                 @Override public void run() {
                     try {
                         Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(u));
                         i.addCategory(Intent.CATEGORY_BROWSABLE);
                         i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                         startActivity(i);
                     } catch (Throwable t) {
                         Toast.makeText(MainActivity.this, "无法打开链接，请稍后重试", Toast.LENGTH_SHORT).show();
                     }
                 }
             });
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

    private void applyKeepAwake() {
        try {
            if (keepAwake && resumed) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        applyKeepAwake();
        if (updateWaitingPermission && !updateInstallLaunched) {
            try {
                if (getPackageManager().canRequestPackageInstalls()) {
                    updateWaitingPermission = false;
                    launchUpdateInstaller(updateVersion);
                }
            } catch (Throwable ignored) {}
        }
        try {
            if (webView != null) webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript("window.onAppResume && window.onAppResume()", null); } catch (Throwable ignored) {} } });
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onPause() {
        resumed = false;
        trashEpoch.incrementAndGet();
        lastVideoBackUp = 0;
        Dialog vd = videoDialog;
        if (vd != null) {
            videoDialog = null;
            try { vd.dismiss(); } catch (Throwable ignored) {}
        }
        applyKeepAwake();
        try {
            if (webView != null) webView.post(new Runnable() { @Override public void run() { try { webView.evaluateJavascript("window.onAppPause && window.onAppPause()", null); } catch (Throwable ignored) {} } });
        } catch (Throwable ignored) {}
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        Dialog vd = videoDialog;
        if (vd != null && vd.isShowing()) {
            handleVideoBack(vd);
            return;
        }
        if (SystemClock.uptimeMillis() - lastVideoBackUp < 150L) return;
        if (backIntercept) {
            webView.evaluateJavascript("window.handleBack && window.handleBack()", null);
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        scanCancel = true;
        if (storyStore != null) storyStore.shutdown();
        try {
            liveCacheExecutor.execute(LivePairCache::cancel);
            liveCacheExecutor.shutdown();
        } catch (Throwable ignored) {}
        Dialog vd = videoDialog;
        videoDialog = null;
        if (vd != null) {
            try { vd.dismiss(); } catch (Throwable ignored) {}
        }
        try {
            if (webView != null) {
                webView.removeJavascriptInterface("bridge");
                webView.destroy();
            }
        } catch (Throwable ignored) {}
        super.onDestroy();
    }
}
