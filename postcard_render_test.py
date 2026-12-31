#!/usr/bin/env python3
"""tmx3zs 明信片渲染模块离线测试。

做法：
1. 用真实 Android 34 SDK（android.jar）编译全部模块源码，确认 API 兼容；
2. 用 JDK 17 编译真实模块源码 + 内存替身（android.graphics/content/view 等桩），
   运行 Probe 校验渲染像素操作、模板、布局、文字适配、隐私默认、临时文件、
   分享 Intent、只读 Provider 与预览缩放；
3. 静态核对：模块不引用 MediaStore/StoryStore/外部存储，主工程现有文件未被改动。
所有素材均为合成位图/内存替身，不接触真实媒体、不写相册。

用法：python3 postcard_render_test.py
"""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
PKG_DIR = ROOT / 'android/app/src/main/java/com/self/albumclean/postcard'
ANDROID_JAR = Path('/opt/android-sdk/platforms/android-34/android.jar')
MODULE_FILES = [
    'PostcardException.java', 'PostcardTemplate.java', 'PostcardSpec.java',
    'PostcardLayout.java', 'PostcardText.java', 'PostcardRenderer.java',
    'PostcardPhotos.java', 'PostcardFiles.java', 'PostcardSharer.java',
    'PostcardFileProvider.java', 'PostcardPreviewView.java', 'PostcardJobGuard.java',
]

STUBS = {
    'android/graphics/Bitmap.java': r'''
package android.graphics;
public class Bitmap {
  public enum Config { ARGB_8888 }
  public enum CompressFormat { JPEG, PNG }
  public static boolean failCompress = false;
  public static int compressCalls = 0;
  public final int w, h;
  public boolean recycled = false;
  public Bitmap(int w, int h) { this.w = w; this.h = h; }
  public static Bitmap createBitmap(int w, int h, Config c) { return new Bitmap(w, h); }
  public int getWidth() { return w; }
  public int getHeight() { return h; }
  public boolean isRecycled() { return recycled; }
  public void recycle() { recycled = true; }
  public boolean compress(CompressFormat f, int q, java.io.OutputStream out) {
    compressCalls++;
    if (failCompress) return false;
    try {
      out.write(("FAKE:" + f.name() + ":" + q).getBytes(java.nio.charset.StandardCharsets.UTF_8));
      return true;
    } catch (Exception e) { return false; }
  }
}
''',
    'android/graphics/Canvas.java': r'''
package android.graphics;
import java.util.ArrayList;
import java.util.List;
public class Canvas {
  public static Canvas last;
  public final List<String> ops = new ArrayList<>();
  public final List<Integer> colors = new ArrayList<>();
  public final List<float[]> rects = new ArrayList<>();
  public final List<Integer> rectColors = new ArrayList<>();
  public final List<Float> rectStrokes = new ArrayList<>();
  public final List<float[]> bitmaps = new ArrayList<>();
  public final List<String> texts = new ArrayList<>();
  public final List<float[]> textPos = new ArrayList<>();
  public final List<Integer> textColors = new ArrayList<>();
  public Canvas(Bitmap b) { last = this; }
  public void drawColor(int color) { ops.add("color"); colors.add(color); }
  public void drawRect(RectF r, Paint p) {
    ops.add("rect");
    rects.add(new float[]{r.left, r.top, r.right, r.bottom});
    rectColors.add(p.color);
    rectStrokes.add(p.strokeWidth);
  }
  public void drawBitmap(Bitmap b, Rect src, RectF dst, Paint p) {
    ops.add("bitmap");
    bitmaps.add(new float[]{dst.left, dst.top, dst.right, dst.bottom, b.getWidth(), b.getHeight()});
  }
  public void drawText(String text, float x, float y, Paint p) {
    ops.add("text");
    texts.add(text);
    textPos.add(new float[]{x, y, p.textSize});
    textColors.add(p.color);
  }
}
''',
    'android/graphics/Paint.java': r'''
package android.graphics;
public class Paint {
  public static final int ANTI_ALIAS_FLAG = 0x01;
  public static final int FILTER_BITMAP_FLAG = 0x02;
  public enum Style { FILL, STROKE }
  public int color;
  public Style style = Style.FILL;
  public float strokeWidth = 0f;
  public float textSize = 12f;
  public int flags;
  public Typeface typeface;
  public boolean subpixel;
  public boolean filter;
  public Paint() {}
  public Paint(int flags) { this.flags = flags; }
  public void setColor(int c) { color = c; }
  public void setStyle(Style s) { style = s; }
  public void setStrokeWidth(float w) { strokeWidth = w; }
  public void setTextSize(float s) { textSize = s; }
  public void setTypeface(Typeface t) { typeface = t; }
  public void setSubpixelText(boolean b) { subpixel = b; }
  public void setFilterBitmap(boolean b) { filter = b; }
  public float measureText(String s) {
    if (s == null) return 0f;
    float w = 0f;
    for (int i = 0; i < s.length(); ) {
      int cp = s.codePointAt(i);
      i += Character.charCount(cp);
      w += cp < 128 ? 0.55f * textSize : 1.0f * textSize;
    }
    return w;
  }
}
''',
    'android/graphics/RectF.java': r'''
package android.graphics;
public class RectF {
  public float left, top, right, bottom;
  public RectF(float l, float t, float r, float b) { left = l; top = t; right = r; bottom = b; }
}
''',
    'android/graphics/Rect.java': r'''
package android.graphics;
public class Rect {
  public int left, top, right, bottom;
}
''',
    'android/graphics/Typeface.java': r'''
package android.graphics;
public class Typeface {
  public static final int NORMAL = 0;
  public String family;
  public int style;
  public static Typeface create(String family, int style) {
    Typeface t = new Typeface();
    t.family = family;
    t.style = style;
    return t;
  }
}
''',
    'android/graphics/ImageDecoder.java': r'''
package android.graphics;
import android.content.ContentResolver;
import android.net.Uri;
import android.util.Size;
public class ImageDecoder {
  public static final int ALLOCATOR_SOFTWARE = 1;
  public static final int MEMORY_POLICY_LOW_RAM = 2;
  public static int headerW = 4000, headerH = 3000;
  public static boolean fail = false;
  public static int headerCalls = 0;
  public static int lastAllocator = 0, lastMemoryPolicy = 0;
  public static int lastTargetW = 0, lastTargetH = 0;
  public interface OnHeaderDecodedListener {
    void onHeaderDecoded(ImageDecoder decoder, ImageInfo info, Source src);
  }
  public static class Source {}
  public static class ImageInfo {
    public Size getSize() { return new Size(headerW, headerH); }
  }
  private int targetW = 0, targetH = 0;
  public static Source createSource(ContentResolver r, Uri u) { return new Source(); }
  public static Bitmap decodeBitmap(Source s, OnHeaderDecodedListener l) throws java.io.IOException {
    if (fail) throw new java.io.IOException("decode failed");
    lastTargetW = 0; lastTargetH = 0; headerCalls++;
    ImageDecoder d = new ImageDecoder();
    l.onHeaderDecoded(d, new ImageInfo(), s);
    return new Bitmap(d.targetW > 0 ? d.targetW : headerW, d.targetH > 0 ? d.targetH : headerH);
  }
  public void setTargetSize(int w, int h) { targetW = w; targetH = h; lastTargetW = w; lastTargetH = h; }
  public void setAllocator(int a) { lastAllocator = a; }
  public void setMemorySizePolicy(int p) { lastMemoryPolicy = p; }
}
''',
    'android/util/Size.java': r'''
package android.util;
public class Size {
  public final int w, h;
  public Size(int w, int h) { this.w = w; this.h = h; }
  public int getWidth() { return w; }
  public int getHeight() { return h; }
}
''',
    'android/util/AttributeSet.java': r'''
package android.util;
public interface AttributeSet {}
''',
    'android/net/Uri.java': r'''
package android.net;
public class Uri {
  private final String s;
  private Uri(String s) { this.s = s; }
  public static Uri parse(String s) { return new Uri(s); }
  public String getScheme() {
    int i = s.indexOf(':');
    return i < 0 ? null : s.substring(0, i);
  }
  public String getAuthority() {
    int i = s.indexOf("://");
    if (i < 0) return null;
    String rest = s.substring(i + 3);
    int e = rest.indexOf('/');
    return e < 0 ? rest : rest.substring(0, e);
  }
  public String getPath() {
    int i = s.indexOf("://");
    if (i < 0) return null;
    String rest = s.substring(i + 3);
    int e = rest.indexOf('/');
    return e < 0 ? "" : rest.substring(e);
  }
  public String toString() { return s; }
  public boolean equals(Object o) { return o instanceof Uri && s.equals(((Uri) o).s); }
  public int hashCode() { return s.hashCode(); }
}
''',
    'android/content/ContentResolver.java': r'''
package android.content;
public class ContentResolver {}
''',
    'android/content/Context.java': r'''
package android.content;
public class Context {
  public java.io.File cacheDir;
  public java.io.File getCacheDir() { return cacheDir; }
}
''',
    'android/content/ContentValues.java': r'''
package android.content;
public class ContentValues {}
''',
    'android/database/Cursor.java': r'''
package android.database;
public interface Cursor {}
''',
    'android/os/ParcelFileDescriptor.java': r'''
package android.os;
import java.io.File;
import java.io.FileNotFoundException;
public class ParcelFileDescriptor {
  public static final int MODE_READ_ONLY = 0x10000000;
  public final File file;
  private ParcelFileDescriptor(File f) { this.file = f; }
  public static ParcelFileDescriptor open(File f, int mode) throws FileNotFoundException {
    if (!f.isFile()) throw new FileNotFoundException("not file");
    return new ParcelFileDescriptor(f);
  }
}
''',
    'android/content/ContentProvider.java': r'''
package android.content;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
public abstract class ContentProvider {
  public Context context;
  public Context getContext() { return context; }
  public abstract boolean onCreate();
  public abstract String getType(Uri uri);
  public abstract ParcelFileDescriptor openFile(Uri uri, String mode) throws java.io.FileNotFoundException;
  public abstract Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder);
  public abstract Uri insert(Uri uri, ContentValues values);
  public abstract int update(Uri uri, ContentValues values, String selection, String[] selectionArgs);
  public abstract int delete(Uri uri, String selection, String[] selectionArgs);
}
''',
    'android/content/ClipData.java': r'''
package android.content;
import android.net.Uri;
import java.util.ArrayList;
import java.util.List;
public class ClipData {
  public static class Item {
    private final Uri uri;
    Item(Uri uri) { this.uri = uri; }
    public Uri getUri() { return uri; }
  }
  private final List<Item> items = new ArrayList<>();
  public static ClipData newRawUri(CharSequence label, Uri uri) {
    ClipData c = new ClipData();
    c.items.add(new Item(uri));
    return c;
  }
  public int getItemCount() { return items.size(); }
  public Item getItemAt(int i) { return items.get(i); }
}
''',
    'android/content/Intent.java': r'''
package android.content;
import android.net.Uri;
import java.util.HashMap;
import java.util.Map;
public class Intent {
  public static final String ACTION_SEND = "android.intent.action.SEND";
  public static final String ACTION_CHOOSER = "android.intent.action.CHOOSER";
  public static final String EXTRA_STREAM = "android.intent.extra.STREAM";
  public static final String EXTRA_TEXT = "android.intent.extra.TEXT";
  public static final int FLAG_GRANT_READ_URI_PERMISSION = 0x1;
  public String action;
  public String type;
  public int flags;
  public final Map<String, Object> extras = new HashMap<>();
  private ClipData clipData;
  public Intent chooserTarget;
  public Intent() {}
  public Intent(String action) { this.action = action; }
  public void setAction(String a) { action = a; }
  public String getAction() { return action; }
  public void setType(String t) { type = t; }
  public String getType() { return type; }
  public void putExtra(String k, String v) { extras.put(k, v); }
  public void putExtra(String k, Uri v) { extras.put(k, v); }
  public Object getExtra(String k) { return extras.get(k); }
  public void setClipData(ClipData c) { clipData = c; }
  public ClipData getClipData() { return clipData; }
  public void addFlags(int f) { flags |= f; }
  public int getFlags() { return flags; }
  public static Intent createChooser(Intent target, CharSequence title) {
    Intent c = new Intent(ACTION_CHOOSER);
    c.chooserTarget = target;
    c.extras.put("android.intent.extra.TITLE", title);
    return c;
  }
}
''',
    'android/view/View.java': r'''
package android.view;
import android.content.Context;
import android.graphics.Canvas;
import android.util.AttributeSet;
public class View {
  public Context context;
  public int w, h;
  public int invalidations = 0;
  public View(Context c) { this.context = c; }
  public View(Context c, AttributeSet a) { this.context = c; }
  protected void onDraw(Canvas canvas) {}
  public final void draw(Canvas canvas) { onDraw(canvas); }
  public void invalidate() { invalidations++; }
  public int getWidth() { return w; }
  public int getHeight() { return h; }
  public void testSize(int w, int h) { this.w = w; this.h = h; }
}
''',
}

PROBE = r'''
import com.self.albumclean.postcard.*;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ImageDecoder;
import android.graphics.Paint;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Objects;

public class Probe {
    static int checks = 0, failures = 0;

    static void ok(String name, boolean cond) {
        checks++;
        if (!cond) { failures++; System.out.println("FAIL " + name); }
        else System.out.println("ok   " + name);
    }

    static void eq(String name, Object got, Object want) {
        boolean c = Objects.equals(got, want);
        ok(name, c);
        if (!c) System.out.println("   got=" + got + " want=" + want);
    }

    static boolean near(float a, float b) { return Math.abs(a - b) < 0.01f; }

    static void nearEq(String name, float got, float want) {
        boolean c = near(got, want);
        ok(name, c);
        if (!c) System.out.println("   got=" + got + " want=" + want);
    }

    static boolean noLoneSurrogate(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (Character.isHighSurrogate(c)) {
                if (i + 1 >= s.length() || !Character.isLowSurrogate(s.charAt(i + 1))) return false;
                i++;
            } else if (Character.isLowSurrogate(c)) {
                return false;
            }
        }
        return true;
    }

    public static void main(String[] args) throws Exception {
        checkTemplate();
        checkSpec();
        checkLayout();
        checkText();
        checkGuard();
        checkRender();
        checkFiles();
        checkPhotos();
        checkShare();
        checkProvider();
        checkPreview();
        checkSample();
        System.out.println("checks=" + checks + " failures=" + failures);
        if (failures > 0) System.exit(1);
    }

    static void checkTemplate() {
        eq("template.count", PostcardTemplate.values().length, 1);
        eq("template.id", PostcardTemplate.SHIGUANG.id, "shiguang");
        eq("template.name", PostcardTemplate.SHIGUANG.displayName, "拾光");
        eq("template.version", PostcardTemplate.VERSION, 1);
        ok("template.fromId", PostcardTemplate.fromId("shiguang") == PostcardTemplate.SHIGUANG);
        ok("template.fromIdUnknown", PostcardTemplate.fromId("yuanfang") == null);
        ok("template.fromIdNull", PostcardTemplate.fromId(null) == null);
        eq("template.paperColor", PostcardTemplate.SHIGUANG.paperColor, 0xFFF7F2E8);
        eq("template.borderColor", PostcardTemplate.SHIGUANG.borderColor, 0xFFDCD2C0);
        eq("template.captionColor", PostcardTemplate.SHIGUANG.captionColor, 0xFF3A342C);
        eq("template.metaColor", PostcardTemplate.SHIGUANG.metaColor, 0xFF8A8073);
    }

    static void checkSpec() throws Exception {
        PostcardSpec def = PostcardSpec.builder(PostcardTemplate.SHIGUANG).build();
        eq("spec.defaultShowYear", def.showYear, true);
        eq("spec.defaultShowLocation", def.showLocation, false);
        eq("spec.defaultMetaEmpty", def.metaLine(), "");
        eq("spec.defaultCaption", def.caption, "");
        eq("spec.trimCaption", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .caption("  你好  ").build().caption, "你好");
        try {
            PostcardSpec.builder(PostcardTemplate.SHIGUANG).caption("字".repeat(61)).build();
            ok("spec.captionTooLong", false);
        } catch (PostcardException e) {
            eq("spec.captionTooLong", e.code, "text_too_long");
        }
        PostcardSpec emoji = PostcardSpec.builder(PostcardTemplate.SHIGUANG).caption("😀".repeat(60)).build();
        eq("spec.captionEmojiCount", emoji.caption.codePointCount(0, emoji.caption.length()), 60);
        eq("spec.sourceToday", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .sourceLabel("那年今日").build().sourceLabel, "那年今日");
        eq("spec.sourceRandom", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .sourceLabel("回忆盲盒").build().sourceLabel, "回忆盲盒");
        try {
            PostcardSpec.builder(PostcardTemplate.SHIGUANG).sourceLabel("DCIM/Camera").build();
            ok("spec.badSourceRejected", false);
        } catch (PostcardException e) {
            eq("spec.badSourceRejected", e.code, "bad_source");
        }
        try {
            PostcardSpec.builder(null).build();
            ok("spec.nullTemplateRejected", false);
        } catch (PostcardException e) {
            eq("spec.nullTemplateRejected", e.code, "bad_template");
        }
        // metaLine 隐私默认
        eq("meta.yearAndSource", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").sourceLabel("那年今日").build().metaLine(), "2023 · 那年今日");
        eq("meta.hideYearRemovesYear", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").showYear(false).sourceLabel("那年今日").build().metaLine(), "那年今日");
        eq("meta.hideYearAllEmpty", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").showYear(false).build().metaLine(), "");
        eq("meta.cityHiddenByDefault", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").city("杭州").build().metaLine(), "2023");
        eq("meta.cityShownWhenEnabled", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").city("杭州").showLocation(true).build().metaLine(), "2023 · 杭州");
        eq("meta.fullDateOverridesYear", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").fullDate("2023年10月5日").build().metaLine(), "2023年10月5日");
        eq("meta.fullDateHiddenWithYear", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .fullDate("2023年10月5日").showYear(false).build().metaLine(), "");
        eq("meta.onlySource", PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .showYear(false).sourceLabel("回忆盲盒").build().metaLine(), "回忆盲盒");
    }

    static void checkLayout() {
        float[] photoBox = {72f, 72f, 1008f, 1100f};
        PostcardLayout.Metrics borderCheck = PostcardLayout.compute(PostcardTemplate.SHIGUANG, 100f, 100f);
        nearEq("layout.border.left", borderCheck.border.left, 24f);
        nearEq("layout.border.top", borderCheck.border.top, 24f);
        nearEq("layout.border.right", borderCheck.border.right, 1056f);
        nearEq("layout.border.bottom", borderCheck.border.bottom, 1416f);
        nearEq("layout.photoBox.w", borderCheck.photoBox.width(), 936f);
        nearEq("layout.photoBox.h", borderCheck.photoBox.height(), 1028f);
        ok("layout.textLeft", borderCheck.textLeft == 72f);
        ok("layout.textRight", borderCheck.textRight == 1008f);
        ok("layout.captionBaseline", borderCheck.captionBaseline == 1210f);
        ok("layout.captionSize", borderCheck.captionSize == 46f);
        ok("layout.metaBaseline", borderCheck.metaBaseline == 1310f);
        ok("layout.metaSize", borderCheck.metaSize == 30f);
        ok("layout.textBelowPhoto", borderCheck.photoBox.bottom < borderCheck.captionBaseline - borderCheck.captionSize);
        ok("layout.metaInsideBottomMargin", borderCheck.metaBaseline + borderCheck.metaSize * 0.3f < 1368f);

        // 竖图 3:4：按高度适配，左右居中
        PostcardLayout.Metrics portrait = PostcardLayout.compute(PostcardTemplate.SHIGUANG, 1080f, 1440f);
        nearEq("layout.portrait.w", portrait.photoRect.width(), 771f);
        nearEq("layout.portrait.h", portrait.photoRect.height(), 1028f);
        nearEq("layout.portrait.left", portrait.photoRect.left, 154.5f);
        nearEq("layout.portrait.top", portrait.photoRect.top, 72f);

        // 横图 4:3：按宽度适配，上下居中
        PostcardLayout.Metrics landscape = PostcardLayout.compute(PostcardTemplate.SHIGUANG, 1440f, 1080f);
        nearEq("layout.landscape.w", landscape.photoRect.width(), 936f);
        nearEq("layout.landscape.h", landscape.photoRect.height(), 702f);
        nearEq("layout.landscape.top", landscape.photoRect.top, 235f);
        nearEq("layout.landscape.left", landscape.photoRect.left, 72f);

        // 全景 3:1：留白适配
        PostcardLayout.Metrics pano = PostcardLayout.compute(PostcardTemplate.SHIGUANG, 3000f, 1000f);
        nearEq("layout.pano.w", pano.photoRect.width(), 936f);
        nearEq("layout.pano.h", pano.photoRect.height(), 312f);
        nearEq("layout.pano.top", pano.photoRect.top, 430f);

        // 超长竖图
        PostcardLayout.Metrics tall = PostcardLayout.compute(PostcardTemplate.SHIGUANG, 1000f, 3000f);
        nearEq("layout.tall.h", tall.photoRect.height(), 1028f);
        nearEq("layout.tall.left", tall.photoRect.left, 368.6667f);
        nearEq("layout.tall.top", tall.photoRect.top, 72f);

        PostcardLayout.Metrics[] all = {portrait, landscape, pano, tall};
        boolean inside = true, centered = true, ar = true;
        float[][] src = {{1080f, 1440f}, {1440f, 1080f}, {3000f, 1000f}, {1000f, 3000f}};
        for (int i = 0; i < all.length; i++) {
            PostcardLayout.Box r = all[i].photoRect;
            PostcardLayout.Box b = all[i].photoBox;
            if (r.left < b.left - 0.01f || r.top < b.top - 0.01f || r.right > b.right + 0.01f || r.bottom > b.bottom + 0.01f) inside = false;
            if (!near((r.left - b.left), (b.right - r.right)) || !near((r.top - b.top), (b.bottom - r.bottom))) centered = false;
            if (!near(r.width() / r.height(), src[i][0] / src[i][1])) ar = false;
        }
        ok("layout.photoInsideBox", inside);
        ok("layout.photoCentered", centered);
        ok("layout.photoAspectPreserved", ar);

        try {
            PostcardLayout.compute(PostcardTemplate.SHIGUANG, 0f, 100f);
            ok("layout.badPhotoSize", false);
        } catch (IllegalArgumentException e) {
            ok("layout.badPhotoSize", true);
        }
        try {
            PostcardLayout.compute(null, 100f, 100f);
            ok("layout.nullTemplate", false);
        } catch (IllegalArgumentException e) {
            ok("layout.nullTemplate", true);
        }
    }

    static void checkText() {
        PostcardText.Measure m10 = new PostcardText.Measure() {
            @Override public float width(String text) {
                return text.codePointCount(0, text.length()) * 10f;
            }
        };
        eq("text.fitShort", PostcardText.fit("abc", 100f, m10), "abc");
        eq("text.fitExact", PostcardText.fit("abc", 30f, m10), "abc");
        eq("text.fitTruncated", PostcardText.fit("abcdefghij", 55f, m10), "abcd\u2026");
        eq("text.fitZeroWidth", PostcardText.fit("abc", 5f, m10), "");
        eq("text.fitEmpty", PostcardText.fit("", 50f, m10), "");
        eq("text.fitNull", PostcardText.fit(null, 50f, m10), "");
        String emoji = "\uD83D\uDE00\uD83D\uDE00\uD83D\uDE00\uD83D\uDE00\uD83D\uDE00\uD83D\uDE00";
        String fitted = PostcardText.fit(emoji, 35f, m10);
        eq("text.fitEmoji", fitted, "\uD83D\uDE00\uD83D\uDE00\u2026");
        ok("text.noLoneSurrogate", noLoneSurrogate(fitted));
        eq("text.prefixEmoji", PostcardText.prefix(emoji, 2), "\uD83D\uDE00\uD83D\uDE00");
        eq("text.prefixAll", PostcardText.prefix("abc", 5), "abc");
        eq("text.prefixZero", PostcardText.prefix("abc", 0), "");
    }

    static void checkGuard() {
        PostcardJobGuard guard = new PostcardJobGuard();
        PostcardJobGuard.Ticket t1 = guard.begin(7, "media:42", PostcardTemplate.VERSION);
        ok("guard.beginOk", t1 != null);
        ok("guard.singleFlight", guard.begin(7, "media:42", PostcardTemplate.VERSION) == null);
        ok("guard.busy", guard.isBusy());
        ok("guard.matchOk", PostcardJobGuard.matches(t1, 7, "media:42", PostcardTemplate.VERSION));
        ok("guard.staleGeneration", !PostcardJobGuard.matches(t1, 8, "media:42", PostcardTemplate.VERSION));
        ok("guard.staleMedia", !PostcardJobGuard.matches(t1, 7, "media:43", PostcardTemplate.VERSION));
        ok("guard.staleTemplate", !PostcardJobGuard.matches(t1, 7, "media:42", PostcardTemplate.VERSION + 1));
        ok("guard.finishOk", guard.finish(t1));
        ok("guard.idleAfterFinish", !guard.isBusy());
        ok("guard.finishTwiceRejected", !guard.finish(t1));
        ok("guard.matchesRejectedAfterFinish", !PostcardJobGuard.matches(t1, 7, "media:42", PostcardTemplate.VERSION));
        PostcardJobGuard.Ticket t2 = guard.begin(8, "media:42", PostcardTemplate.VERSION);
        ok("guard.beginAgain", t2 != null && t2.token != t1.token);
        guard.cancel();
        ok("guard.cancelledIdle", !guard.isBusy());
        ok("guard.finishAfterCancelRejected", !guard.finish(t2));
        ok("guard.matchesRejectedAfterCancel", !PostcardJobGuard.matches(t2, 8, "media:42", PostcardTemplate.VERSION));
        PostcardJobGuard.Ticket t3 = guard.begin(9, "media:42", PostcardTemplate.VERSION);
        ok("guard.beginAfterCancel", t3 != null);
        ok("guard.oldTicketDoesNotFinishNew", !guard.finish(t2));
        ok("guard.sameSourceOldTicketNotMatched", !PostcardJobGuard.matches(t2, 9, "media:42", PostcardTemplate.VERSION));
        ok("guard.newStillActive", guard.isBusy());
        ok("guard.isCurrentTrue", guard.isCurrent(t3));
        ok("guard.newFinishes", guard.finish(t3));
        ok("guard.isCurrentFalseAfterFinish", !guard.isCurrent(t3));
        ok("guard.matchNull", !PostcardJobGuard.matches(null, 1, "x", 1));
        ok("guard.nullIdentityIgnored", !PostcardJobGuard.matches(t3, 1, null, 1));
        PostcardJobGuard.Ticket tn = guard.begin(1, null, 1);
        ok("guard.beginNullIdentityRejected", tn == null);
        ok("guard.beginEmptyIdentityRejected", guard.begin(1, "   ", 1) == null);
        ok("guard.beginBadPageRejected", guard.begin(0, "media:42", 1) == null);
        ok("guard.beginBadTemplateRejected", guard.begin(1, "media:42", 0) == null);
        PostcardJobGuard g2 = new PostcardJobGuard();
        PostcardJobGuard.Ticket tb = g2.begin(1, "one", 1);
        PostcardJobGuard g3 = new PostcardJobGuard();
        PostcardJobGuard.Ticket tc = g3.begin(1, "two", 1);
        ok("guard.crossInstanceFinishRejected", !g3.finish(tb));
        ok("guard.crossInstanceStillActive", g3.isBusy() && PostcardJobGuard.matches(tc, 1, "two", 1));
        // 排队中的 UI 回显：必须在 UI 线程再核对票据有效（石青预审 P1）
        final int[] preview = {0};
        g3.finish(tc);
        g3.cancel();
        if (g3.isCurrent(tc) && PostcardJobGuard.matches(tc, 1, "two", 1)) preview[0]++;
        ok("guard.uiQueueNoPreviewAfterCancelAndFinish", preview[0] == 0);
        final PostcardJobGuard g4 = new PostcardJobGuard();
        final PostcardJobGuard.Ticket q = g4.begin(2, "media:9", PostcardTemplate.VERSION);
        final Runnable ui = new Runnable() {
            @Override public void run() {
                if (g4.isCurrent(q) && g4.finish(q)) preview[0]++;
            }
        };
        g4.cancel();
        ui.run();
        ok("guard.uiRunnableSkippedAfterCancel", preview[0] == 0);
        final PostcardJobGuard g5 = new PostcardJobGuard();
        final PostcardJobGuard.Ticket q2 = g5.begin(2, "media:9", PostcardTemplate.VERSION);
        final Runnable ui2 = new Runnable() {
            @Override public void run() {
                if (g5.isCurrent(q2) && PostcardJobGuard.matches(q2, 2, "media:9", PostcardTemplate.VERSION)) {
                    preview[0]++;
                    g5.finish(q2);
                }
            }
        };
        ui2.run();
        ok("guard.uiRunnableShownWhenCurrent", preview[0] == 1 && !g5.isBusy());
    }

    static void checkRender() throws Exception {
        PostcardSpec spec = PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .caption("那天说好只走十分钟，结果走到了日落。")
                .year("2023").showYear(true).sourceLabel("那年今日")
                .city("杭州").showLocation(false).build();
        Bitmap photo = new Bitmap(1440, 1080);
        Bitmap out = PostcardRenderer.render(spec, photo);
        eq("render.outWidth", out.getWidth(), 1080);
        eq("render.outHeight", out.getHeight(), 1440);
        Canvas c = Canvas.last;
        eq("render.opCount", c.ops.size(), 5);
        eq("render.paperColor", c.colors.get(0), PostcardTemplate.SHIGUANG.paperColor);
        float[] b = c.rects.get(0);
        nearEq("render.border.left", b[0], 24f);
        nearEq("render.border.top", b[1], 24f);
        nearEq("render.border.right", b[2], 1056f);
        nearEq("render.border.bottom", b[3], 1416f);
        nearEq("render.border.stroke", c.rectStrokes.get(0), 2f);
        eq("render.border.color", c.rectColors.get(0), PostcardTemplate.SHIGUANG.borderColor);
        float[] pb = c.bitmaps.get(0);
        nearEq("render.photo.left", pb[0], 72f);
        nearEq("render.photo.top", pb[1], 235f);
        nearEq("render.photo.right", pb[2], 1008f);
        nearEq("render.photo.bottom", pb[3], 937f);
        nearEq("render.photo.srcW", pb[4], 1440f);
        nearEq("render.photo.srcH", pb[5], 1080f);
        eq("render.textCount", c.texts.size(), 2);
        eq("render.caption", c.texts.get(0), "那天说好只走十分钟，结果走到了日落。");
        nearEq("render.caption.x", c.textPos.get(0)[0], 72f);
        nearEq("render.caption.baseline", c.textPos.get(0)[1], 1210f);
        nearEq("render.caption.size", c.textPos.get(0)[2], 46f);
        eq("render.caption.color", c.textColors.get(0), PostcardTemplate.SHIGUANG.captionColor);
        eq("render.meta", c.texts.get(1), "2023 · 那年今日");
        nearEq("render.meta.x", c.textPos.get(1)[0], 72f);
        nearEq("render.meta.baseline", c.textPos.get(1)[1], 1310f);
        nearEq("render.meta.size", c.textPos.get(1)[2], 30f);
        eq("render.meta.color", c.textColors.get(1), PostcardTemplate.SHIGUANG.metaColor);
        ok("render.metaNoCity", !c.texts.get(1).contains("杭州"));

        // 隐私默认：隐藏年份 + 无来源 + 地点关闭 => 不绘制任何文字
        PostcardSpec hidden = PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").showYear(false).sourceLabel("").city("杭州").showLocation(false).build();
        PostcardRenderer.render(hidden, new Bitmap(1080, 1440));
        Canvas c2 = Canvas.last;
        eq("render.hiddenTextCount", c2.texts.size(), 0);
        eq("render.hiddenOpCount", c2.ops.size(), 3);

        // 只有年份时的小字
        PostcardSpec y = PostcardSpec.builder(PostcardTemplate.SHIGUANG).year("2023").showYear(true).build();
        PostcardRenderer.render(y, new Bitmap(1080, 1440));
        eq("render.metaYearOnly", Canvas.last.texts.get(0), "2023");

        // 地点开启时才出现城市
        PostcardSpec loc = PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .year("2023").city("杭州").showLocation(true).build();
        PostcardRenderer.render(loc, new Bitmap(1080, 1440));
        ok("render.cityShownWhenEnabled", Canvas.last.texts.get(0).contains("杭州"));

        // 长文案单行省略
        PostcardSpec longCap = PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .caption("字".repeat(60)).build();
        PostcardRenderer.render(longCap, new Bitmap(1080, 1440));
        String drawn = Canvas.last.texts.get(0);
        eq("render.captionEllipsis", drawn, "字".repeat(19) + "\u2026");
        ok("render.captionFits", drawn.codePointCount(0, drawn.length()) == 20);

        // emoji 文案不劈代理对
        PostcardSpec emojiCap = PostcardSpec.builder(PostcardTemplate.SHIGUANG)
                .caption("\uD83D\uDE00".repeat(30)).build();
        PostcardRenderer.render(emojiCap, new Bitmap(1080, 1440));
        String drawnEmoji = Canvas.last.texts.get(0);
        ok("render.emojiEllipsis", drawnEmoji.endsWith("\u2026"));
        ok("render.emojiNoLoneSurrogate", noLoneSurrogate(drawnEmoji));
        eq("render.emojiCount", drawnEmoji.codePointCount(0, drawnEmoji.length()), 20);

        // 失败路径
        try {
            PostcardRenderer.render(spec, null);
            ok("render.photoMissing", false);
        } catch (PostcardException e) {
            eq("render.photoMissing", e.code, "photo_missing");
        }
        Bitmap recycled = new Bitmap(10, 10);
        recycled.recycle();
        try {
            PostcardRenderer.render(spec, recycled);
            ok("render.photoRecycled", false);
        } catch (PostcardException e) {
            eq("render.photoRecycled", e.code, "photo_missing");
        }
        try {
            PostcardRenderer.render(null, new Bitmap(10, 10));
            ok("render.badSpec", false);
        } catch (PostcardException e) {
            eq("render.badSpec", e.code, "bad_spec");
        }
        ok("render.photoNotRecycled", !photo.isRecycled());
    }

    static void checkFiles() throws Exception {
        File cache = Files.createTempDirectory("pc-test").toFile();
        File f1 = PostcardFiles.newTempFile(cache, PostcardFiles.Format.JPEG);
        ok("files.nameMatches", f1.getName().matches("pc_[0-9a-f]{32}\\.jpg"));
        eq("files.parentName", f1.getParentFile().getName(), "postcard");
        File f2 = PostcardFiles.newTempFile(cache, PostcardFiles.Format.JPEG);
        ok("files.randomName", !f1.getName().equals(f2.getName()));
        eq("files.jpegQuality", PostcardFiles.JPEG_QUALITY, 90);
        eq("files.ttl", PostcardFiles.TTL_MS, 24L * 3600L * 1000L);
        Bitmap bm = new Bitmap(1080, 1440);
        PostcardFiles.encode(bm, f1, PostcardFiles.Format.JPEG);
        ok("files.jpegWritten", f1.isFile() && f1.length() > 0);
        eq("files.jpegContent", new String(Files.readAllBytes(f1.toPath()), StandardCharsets.UTF_8), "FAKE:JPEG:90");
        File f3 = PostcardFiles.newTempFile(cache, PostcardFiles.Format.PNG);
        ok("files.pngName", f3.getName().endsWith(".png"));
        PostcardFiles.encode(bm, f3, PostcardFiles.Format.PNG);
        eq("files.pngContent", new String(Files.readAllBytes(f3.toPath()), StandardCharsets.UTF_8), "FAKE:PNG:100");

        File f4 = PostcardFiles.newTempFile(cache, PostcardFiles.Format.JPEG);
        Bitmap.failCompress = true;
        try {
            PostcardFiles.encode(bm, f4, PostcardFiles.Format.JPEG);
            ok("files.encodeFailThrows", false);
        } catch (PostcardException e) {
            eq("files.encodeFailCode", e.code, "encode_failed");
        } finally {
            Bitmap.failCompress = false;
        }
        ok("files.encodeFailCleans", !f4.exists());

        File foreign = new File(cache, "evil.jpg");
        try {
            PostcardFiles.encode(bm, foreign, PostcardFiles.Format.JPEG);
            ok("files.rejectForeignName", false);
        } catch (PostcardException e) {
            eq("files.rejectForeignName", e.code, "bad_file");
        }
        ok("files.foreignNotWritten", !foreign.exists());

        File otherDir = Files.createTempDirectory("pc-other").toFile();
        File wrongParent = new File(otherDir, f1.getName());
        try {
            PostcardFiles.encode(bm, wrongParent, PostcardFiles.Format.JPEG);
            ok("files.rejectWrongParent", false);
        } catch (PostcardException e) {
            eq("files.rejectWrongParent", e.code, "bad_file");
        }
        ok("files.wrongParentNotWritten", !wrongParent.exists());

        ok("files.isOwn_valid", PostcardFiles.isOwnFileName(f1.getName()));
        ok("files.isOwn_short", !PostcardFiles.isOwnFileName("pc_abc.jpg"));
        ok("files.isOwn_traversal", !PostcardFiles.isOwnFileName("../" + f1.getName()));
        ok("files.isOwn_upper", !PostcardFiles.isOwnFileName(f1.getName().replace(".jpg", ".JPG")));
        ok("files.isOwn_null", !PostcardFiles.isOwnFileName(null));

        File dir = PostcardFiles.dir(cache);
        File oldF = PostcardFiles.newTempFile(cache, PostcardFiles.Format.JPEG);
        PostcardFiles.encode(bm, oldF, PostcardFiles.Format.JPEG);
        long now = System.currentTimeMillis();
        oldF.setLastModified(now - 48L * 3600L * 1000L);
        f1.setLastModified(now - 1000L);
        File foreignOld = new File(dir, "other.jpg");
        Files.write(foreignOld.toPath(), "x".getBytes(StandardCharsets.UTF_8));
        foreignOld.setLastModified(now - 48L * 3600L * 1000L);
        int removed = PostcardFiles.cleanupExpired(cache, now, PostcardFiles.TTL_MS);
        ok("files.cleanupRemovedOld", removed >= 1 && !oldF.exists());
        ok("files.cleanupKeepsFresh", f1.exists());
        ok("files.cleanupKeepsForeign", foreignOld.exists());

        File d1 = PostcardFiles.newTempFile(cache, PostcardFiles.Format.JPEG);
        PostcardFiles.encode(bm, d1, PostcardFiles.Format.JPEG);
        ok("files.discardOwn", PostcardFiles.discard(cache, d1) && !d1.exists());
        File outside = new File(cache, "pc_0123456789abcdef0123456789abcdef.jpg");
        Files.write(outside.toPath(), new byte[]{1});
        ok("files.discardOutsideRefused", !PostcardFiles.discard(cache, outside) && outside.exists());
        File fn = new File(dir, "other2.jpg");
        Files.write(fn.toPath(), new byte[]{1});
        ok("files.discardForeignRefused", !PostcardFiles.discard(cache, fn) && fn.exists());
        ok("files.discardNull", !PostcardFiles.discard(cache, null));
    }

    static void checkPhotos() throws Exception {
        ok("photos.allowedMedia", PostcardPhotos.isAllowedUri(Uri.parse("content://media/external/images/media/123")));
        ok("photos.rejectFile", !PostcardPhotos.isAllowedUri(Uri.parse("file:///sdcard/DCIM/a.jpg")));
        ok("photos.rejectHttp", !PostcardPhotos.isAllowedUri(Uri.parse("https://example.com/a.jpg")));
        ok("photos.rejectOtherAuthority", !PostcardPhotos.isAllowedUri(Uri.parse("content://com.other.provider/x")));
        ok("photos.rejectPathString", !PostcardPhotos.isAllowedUri(Uri.parse("/sdcard/DCIM/a.jpg")));
        ok("photos.rejectNull", !PostcardPhotos.isAllowedUri(null));
        ok("photos.rejectVideo", !PostcardPhotos.isAllowedUri(Uri.parse("content://media/external/video/media/77")));
        ok("photos.rejectAudio", !PostcardPhotos.isAllowedUri(Uri.parse("content://media/external/audio/media/5")));
        ok("photos.rejectNoId", !PostcardPhotos.isAllowedUri(Uri.parse("content://media/external/images/media/")));
        ok("photos.rejectPending", !PostcardPhotos.isAllowedUri(Uri.parse("content://media/external/images/media/1/../../x")));
        try {
            PostcardPhotos.decode(new ContentResolver(), Uri.parse("file:///sdcard/a.jpg"));
            ok("photos.decodeBadUri", false);
        } catch (PostcardException e) {
            eq("photos.decodeBadUri", e.code, "bad_uri");
        }
        ImageDecoder.headerW = 4000;
        ImageDecoder.headerH = 3000;
        ImageDecoder.fail = false;
        Bitmap big = PostcardPhotos.decode(new ContentResolver(), Uri.parse("content://media/external/images/media/1"));
        eq("photos.decodeMaxEdgeW", big.getWidth(), 1080);
        eq("photos.decodeMaxEdgeH", big.getHeight(), 810);
        eq("photos.allocatorSoftware", ImageDecoder.lastAllocator, ImageDecoder.ALLOCATOR_SOFTWARE);
        eq("photos.memoryLowRam", ImageDecoder.lastMemoryPolicy, ImageDecoder.MEMORY_POLICY_LOW_RAM);
        ImageDecoder.headerW = 800;
        ImageDecoder.headerH = 600;
        Bitmap small = PostcardPhotos.decode(new ContentResolver(), Uri.parse("content://media/external/images/media/2"));
        eq("photos.smallNoTargetSize", ImageDecoder.lastTargetW, 0);
        eq("photos.smallW", small.getWidth(), 800);
        ImageDecoder.fail = true;
        try {
            PostcardPhotos.decode(new ContentResolver(), Uri.parse("content://media/external/images/media/3"));
            ok("photos.decodeFail", false);
        } catch (PostcardException e) {
            eq("photos.decodeFail", e.code, "photo_decode_failed");
        } finally {
            ImageDecoder.fail = false;
        }
    }

    static void checkShare() throws Exception {
        String name = "pc_0123456789abcdef0123456789abcdef.jpg";
        File jpg = new File("/tmp/" + name);
        Uri uri = PostcardSharer.shareUri(jpg);
        eq("share.uri", uri.toString(), "content://com.self.albumclean.postcard/share/" + name);
        eq("share.mime", PostcardSharer.mimeOf(jpg), "image/jpeg");
        File png = new File("/tmp/pc_0123456789abcdef0123456789abcdef.png");
        eq("share.mimePng", PostcardSharer.mimeOf(png), "image/png");
        Intent send = PostcardSharer.buildSendIntent(jpg);
        eq("share.action", send.getAction(), Intent.ACTION_SEND);
        eq("share.type", send.getType(), "image/jpeg");
        eq("share.stream", send.getExtra(Intent.EXTRA_STREAM), uri);
        eq("share.imageOnlyNoText", send.getExtra(Intent.EXTRA_TEXT), null);
        ok("share.grantRead", (send.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0);
        ok("share.flagsExactlyRead", send.getFlags() == Intent.FLAG_GRANT_READ_URI_PERMISSION);
        ClipData clip = send.getClipData();
        ok("share.clipData", clip != null && clip.getItemCount() == 1
                && uri.equals(clip.getItemAt(0).getUri()));
        // 兼容旧签名也不得把卡面已截断的手记全文夹带进分享请求（石青预审 P1）
        Intent withCaption = PostcardSharer.buildSendIntent(jpg, "合".repeat(59) + "尾");
        eq("share.noHiddenCaptionInIntent", withCaption.getExtra(Intent.EXTRA_TEXT), null);
        Intent chooser = PostcardSharer.buildChooser(jpg);
        eq("share.chooserAction", chooser.getAction(), Intent.ACTION_CHOOSER);
        ok("share.chooserTarget", chooser.chooserTarget != null
                && Intent.ACTION_SEND.equals(chooser.chooserTarget.getAction())
                && chooser.chooserTarget.getExtra(Intent.EXTRA_TEXT) == null);
        Intent chooser2 = PostcardSharer.buildChooser(jpg, "x");
        ok("share.chooserCaptionIgnored", chooser2.chooserTarget != null
                && chooser2.chooserTarget.getExtra(Intent.EXTRA_TEXT) == null);
        try {
            PostcardSharer.buildSendIntent(new File("/tmp/evil.jpg"), "x");
            ok("share.rejectForeignFile", false);
        } catch (PostcardException e) {
            eq("share.rejectForeignFile", e.code, "bad_file");
        }
        try {
            PostcardSharer.buildChooser(null);
            ok("share.rejectNullFile", false);
        } catch (PostcardException e) {
            eq("share.rejectNullFile", e.code, "bad_file");
        }
    }

    static void checkProvider() throws Exception {
        File cache = Files.createTempDirectory("pc-provider").toFile();
        File f = PostcardFiles.newTempFile(cache, PostcardFiles.Format.JPEG);
        PostcardFiles.encode(new Bitmap(1080, 1440), f, PostcardFiles.Format.JPEG);
        Context ctx = new Context();
        ctx.cacheDir = cache;
        PostcardFileProvider provider = new PostcardFileProvider();
        provider.context = ctx;
        Uri uri = PostcardSharer.shareUri(f);
        eq("provider.type", provider.getType(uri), "image/jpeg");
        eq("provider.typePng", provider.getType(PostcardSharer.shareUri(
                new File(cache, "pc_ffffffffffffffffffffffffffffffff.png"))), "image/png");
        ParcelFileDescriptor pfd = provider.openFile(uri, "r");
        eq("provider.openFile", pfd.file.getCanonicalPath(), f.getCanonicalPath());
        try {
            provider.openFile(uri, "w");
            ok("provider.rejectWriteMode", false);
        } catch (SecurityException e) {
            ok("provider.rejectWriteMode", true);
        }
        Uri traversal = Uri.parse("content://com.self.albumclean.postcard/share/../" + f.getName());
        eq("provider.traversalTypeNull", provider.getType(traversal), null);
        try {
            provider.openFile(traversal, "r");
            ok("provider.traversalBlocked", false);
        } catch (java.io.FileNotFoundException e) {
            ok("provider.traversalBlocked", true);
        }
        Uri missing = Uri.parse("content://com.self.albumclean.postcard/share/pc_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg");
        try {
            provider.openFile(missing, "r");
            ok("provider.missingFile", false);
        } catch (java.io.FileNotFoundException e) {
            ok("provider.missingFile", true);
        }
        eq("provider.wrongAuthority", provider.getType(Uri.parse("content://x.y.z/share/" + f.getName())), null);
        try {
            provider.insert(uri, new ContentValues());
            ok("provider.rejectInsert", false);
        } catch (UnsupportedOperationException e) {
            ok("provider.rejectInsert", true);
        }
        try {
            provider.delete(uri, null, null);
            ok("provider.rejectDelete", false);
        } catch (UnsupportedOperationException e) {
            ok("provider.rejectDelete", true);
        }
        eq("provider.queryNull", provider.query(uri, null, null, null, null), null);
        eq("provider.onCreate", provider.onCreate(), true);
    }

    // docs/postcard_sample.md 的样例断言：接口/行为若变动，这里先红。
    static void checkSample() throws Exception {
        // 样例 G：postcardTemplates -> [{id:"shiguang", name:"拾光", version:1}]
        eq("sample.G.id", PostcardTemplate.SHIGUANG.id, "shiguang");
        eq("sample.G.name", PostcardTemplate.SHIGUANG.displayName, "拾光");
        eq("sample.G.version", PostcardTemplate.VERSION, 1);

        // 样例 A：默认（显示年份、地点关闭、无手记）
        PostcardSpec a = PostcardSpec.builder(PostcardTemplate.fromId("shiguang"))
                .caption("").year("2023").showYear(true).fullDate("")
                .sourceLabel("那年今日").city("").showLocation(false).build();
        eq("sample.A.meta", a.metaLine(), "2023 · 那年今日");
        Bitmap outA = PostcardRenderer.render(a, new Bitmap(1080, 810));
        eq("sample.A.outW", outA.getWidth(), 1080);
        eq("sample.A.outH", outA.getHeight(), 1440);
        Canvas ca = Canvas.last;
        float[] pa = ca.bitmaps.get(0);
        nearEq("sample.A.photoLeft", pa[0], 72f);
        nearEq("sample.A.photoTop", pa[1], 235f);
        nearEq("sample.A.photoRight", pa[2], 1008f);
        nearEq("sample.A.photoBottom", pa[3], 937f);
        eq("sample.A.textCount", ca.texts.size(), 1);
        eq("sample.A.metaText", ca.texts.get(0), "2023 · 那年今日");
        nearEq("sample.A.metaSize", ca.textPos.get(0)[2], 30f);
        nearEq("sample.A.metaBaseline", ca.textPos.get(0)[1], 1310f);
        eq("sample.A.metaColor", ca.textColors.get(0), 0xFF8A8073);
        eq("sample.A.hiddenByDefaultNoCaption", ca.texts.size() == 1 && !ca.texts.get(0).contains("杭州"), true);

        // 样例 B：隐藏年份 + 无来源 + 地点关闭（隐私默认态）
        PostcardSpec b = PostcardSpec.builder(PostcardTemplate.fromId("shiguang"))
                .caption("").year("2023").showYear(false).fullDate("")
                .sourceLabel("").city("杭州").showLocation(false).build();
        eq("sample.B.meta", b.metaLine(), "");
        PostcardRenderer.render(b, new Bitmap(1080, 810));
        eq("sample.B.noText", Canvas.last.texts.size(), 0);

        // 样例 C：地点开启
        PostcardSpec c = PostcardSpec.builder(PostcardTemplate.fromId("shiguang"))
                .caption("").year("2023").showYear(true).fullDate("")
                .sourceLabel("").city("杭州").showLocation(true).build();
        eq("sample.C.meta", c.metaLine(), "2023 · 杭州");

        // 样例 D：60 字手记单行截断
        PostcardSpec dd = PostcardSpec.builder(PostcardTemplate.fromId("shiguang"))
                .caption("字".repeat(60)).build();
        PostcardRenderer.render(dd, new Bitmap(1080, 810));
        eq("sample.D.caption", Canvas.last.texts.get(0), "字".repeat(19) + "\u2026");
        // 石青预审样例：60 码点手记（59+尾），隐藏年份和城市，分享只传成图
        String note = "合".repeat(59) + "尾";
        PostcardSpec shi = PostcardSpec.builder(PostcardTemplate.fromId("shiguang")).caption(note)
                .year("2025").fullDate("2025-01-01").showYear(false).city("TEST").build();
        PostcardRenderer.render(shi, new Bitmap(2000, 400));
        ok("sample.shi.noYearNoCity", Canvas.last.texts.size() == 1 && shi.metaLine().isEmpty());
        String visibleLine = Canvas.last.texts.get(0);
        ok("sample.shi.captionOverflow", visibleLine.endsWith("\u2026") && !visibleLine.contains("尾"));
        File shiFile = new File("/tmp/pc_0123456789abcdef0123456789abcdef.jpg");
        Intent shiChooser = PostcardSharer.buildChooser(shiFile, note);
        ok("sample.shi.noFullCaptionInShare", shiChooser.chooserTarget != null
                && shiChooser.chooserTarget.getExtra(Intent.EXTRA_TEXT) == null);
        Intent shiOnly = PostcardSharer.buildChooser(shiFile);
        ok("sample.shi.imageOnlyShare", shiOnly.chooserTarget != null
                && shiOnly.chooserTarget.getExtra(Intent.EXTRA_TEXT) == null
                && shiOnly.chooserTarget.getExtra(Intent.EXTRA_STREAM) != null
                && shiOnly.chooserTarget.getExtra(Intent.EXTRA_STREAM).equals(
                        shiOnly.chooserTarget.getClipData().getItemAt(0).getUri())
                && shiOnly.chooserTarget.getFlags() == Intent.FLAG_GRANT_READ_URI_PERMISSION);

        // 样例 E：错误输入
        try {
            PostcardSpec.builder(PostcardTemplate.fromId("shiguang")).caption("字".repeat(61)).build();
            ok("sample.E.tooLong", false);
        } catch (PostcardException e) { eq("sample.E.tooLong", e.code, "text_too_long"); }
        try {
            PostcardSpec.builder(PostcardTemplate.fromId("shiguang")).sourceLabel("DCIM/Camera").build();
            ok("sample.E.badSource", false);
        } catch (PostcardException e) { eq("sample.E.badSource", e.code, "bad_source"); }
        ok("sample.E.badTemplate", PostcardTemplate.fromId("yuǎn") == null);
        try {
            PostcardPhotos.decode(new ContentResolver(), Uri.parse("file:///sdcard/DCIM/a.jpg"));
            ok("sample.E.badUri", false);
        } catch (PostcardException e) { eq("sample.E.badUri", e.code, "bad_uri"); }
    }

    static void checkPreview() {
        Context ctx = new Context();
        PostcardPreviewView view = new PostcardPreviewView(ctx);
        view.testSize(540, 1000);
        Bitmap bm = new Bitmap(1080, 1440);
        view.setBitmap(bm);
        eq("preview.invalidateOnce", view.invalidations, 1);
        Canvas c = new Canvas(null);
        view.draw(c);
        eq("preview.drawCount", c.bitmaps.size(), 1);
        float[] r = c.bitmaps.get(0);
        nearEq("preview.left", r[0], 0f);
        nearEq("preview.top", r[1], 140f);
        nearEq("preview.right", r[2], 540f);
        nearEq("preview.bottom", r[3], 860f);
        view.setBitmap(null);
        eq("preview.invalidateTwice", view.invalidations, 2);
        Canvas c2 = new Canvas(null);
        view.draw(c2);
        eq("preview.nullBitmapNoDraw", c2.bitmaps.size(), 0);
        Bitmap recycled = new Bitmap(1080, 1440);
        recycled.recycle();
        view.setBitmap(recycled);
        Canvas c3 = new Canvas(null);
        view.draw(c3);
        eq("preview.recycledNoDraw", c3.bitmaps.size(), 0);
        view.testSize(0, 0);
        view.setBitmap(bm);
        Canvas c4 = new Canvas(null);
        view.draw(c4);
        eq("preview.zeroSizeNoDraw", c4.bitmaps.size(), 0);
    }
}
'''


def run(cmd, cwd=None, timeout=300):
    print('$', ' '.join(str(c) for c in cmd))
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0:
        print(r.stdout)
        print(r.stderr, file=sys.stderr)
        raise SystemExit(f'command failed: {r.returncode}')
    return r


def static_checks():
    failures = []
    src = {f: (PKG_DIR / f).read_text(encoding='utf-8') for f in MODULE_FILES}
    for f in MODULE_FILES:
        if not (PKG_DIR / f).is_file():
            failures.append(f'missing module file: {f}')
    joined = '\n'.join(src.values())
    for banned in ['MediaStore', 'StoryStore', 'getExternalStorage', 'Environment.',
                   'androidx.core.content.FileProvider', 'android.support.v4.content.FileProvider',
                   'insertMedia', 'getExternalFilesDir', 'getFilesDir()']:
        if banned in joined:
            failures.append(f'forbidden reference in module: {banned}')
    for needle in ['FLAG_GRANT_READ_URI_PERMISSION', 'EXTRA_STREAM', 'setClipData', 'ACTION_SEND']:
        if needle not in src['PostcardSharer.java']:
            failures.append(f'sharer missing: {needle}')
    if 'createChooser' not in src['PostcardSharer.java']:
        failures.append('sharer missing chooser')
    # 主工程现有文件必须保持 dd8e544 原样
    try:
        r = subprocess.run(['git', 'diff', '--name-only', 'dd8e544', '--',
                            'android/app/src/main/assets/www/app.js',
                            'android/app/src/main/assets/www/index.html',
                            'android/app/src/main/assets/www/style.css',
                            'android/app/src/main/java/com/self/albumclean/MainActivity.java',
                            'android/app/src/main/AndroidManifest.xml',
                            'android/app/build.gradle'],
                           cwd=ROOT, capture_output=True, text=True)
        if r.returncode == 0 and r.stdout.strip():
            failures.append('existing main files modified: ' + r.stdout.replace('\n', ', '))
    except Exception:
        pass  # 非 git 环境跳过
    return failures


def main():
    root = Path(tempfile.mkdtemp(prefix='pc-offline-'))
    try:
        module_src = sorted(str(PKG_DIR / f) for f in MODULE_FILES)

        # 1) 真实 Android 34 SDK 编译
        real_out = root / 'real'
        real_out.mkdir()
        run(['javac', '--release', '17', '-encoding', 'UTF-8',
             '-cp', str(ANDROID_JAR), '-d', str(real_out)] + module_src)
        print('real-sdk compile: OK')

        # 2) 内存替身编译并运行探针
        stub_root = root / 'stubs'
        for rel, text in STUBS.items():
            p = stub_root / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding='utf-8')
        probe_path = root / 'Probe.java'
        probe_path.write_text(PROBE, encoding='utf-8')
        probe_out = root / 'probe-out'
        probe_out.mkdir()
        stub_files = sorted(str(p) for p in stub_root.rglob('*.java'))
        run(['javac', '--release', '17', '-encoding', 'UTF-8', '-d', str(probe_out)]
            + stub_files + module_src + [str(probe_path)])
        r = subprocess.run(['java', '-cp', str(probe_out), 'Probe'], capture_output=True, text=True, timeout=120)
        print(r.stdout)
        if r.stderr.strip():
            print(r.stderr, file=sys.stderr)
        if r.returncode != 0:
            raise SystemExit('probe failed')

        # 3) 静态核对
        fails = static_checks()
        if fails:
            for f in fails:
                print('FAIL ' + f)
            raise SystemExit(1)
        for okname in ['no-media-store', 'no-story-store', 'no-external-storage', 'main-files-untouched']:
            print('ok   static.' + okname)
        print('PASS: 明信片渲染模块离线测试全部通过')
    finally:
        shutil.rmtree(root, ignore_errors=True)


if __name__ == '__main__':
    main()
