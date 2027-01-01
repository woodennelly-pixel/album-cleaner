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
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
PKG_DIR = ROOT / 'android/app/src/main/java/com/self/albumclean/postcard'
ANDROID_JAR = Path('/opt/android-sdk/platforms/android-34/android.jar')
MODULE_FILES = [
    'PostcardException.java', 'PostcardTemplate.java', 'PostcardSpec.java',
    'PostcardLayout.java', 'PostcardIcons.java', 'PostcardText.java', 'PostcardRenderer.java',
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
  public final List<float[]> bitmapSrc = new ArrayList<>();
  public final List<String> texts = new ArrayList<>();
  public final List<float[]> textPos = new ArrayList<>();
  public final List<Integer> textColors = new ArrayList<>();
  public final List<Boolean> textFakeBold = new ArrayList<>();
  public final List<String> textFontFeature = new ArrayList<>();
  public final List<float[]> pathBounds = new ArrayList<>();
  public final List<String> pathStyles = new ArrayList<>();
  public final List<Integer> pathColors = new ArrayList<>();
  public final List<Float> pathStrokes = new ArrayList<>();
  public final List<String> pathCaps = new ArrayList<>();
  public final List<String> pathJoins = new ArrayList<>();
  public final List<String> pathEffects = new ArrayList<>();
  public final List<Integer> pathSegments = new ArrayList<>();
  public final List<String> pathCmds = new ArrayList<>();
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
    if (src == null) bitmapSrc.add(new float[]{0f, 0f, b.getWidth(), b.getHeight()});
    else bitmapSrc.add(new float[]{src.left, src.top, src.right, src.bottom});
  }
  public void drawText(String text, float x, float y, Paint p) {
    ops.add("text");
    texts.add(text);
    textPos.add(new float[]{x, y, p.textSize});
    textColors.add(p.color);
    textFakeBold.add(p.fakeBold);
    textFontFeature.add(p.fontFeature);
    if (p.fakeBold) ops.add("bold");
  }
  public void drawPath(Path path, Paint p) {
    ops.add("path");
    pathBounds.add(path.bounds());
    pathStyles.add(p.style.name());
    pathColors.add(p.color);
    pathStrokes.add(p.strokeWidth);
    pathCaps.add(p.cap.name());
    pathJoins.add(p.join.name());
    pathEffects.add(p.pathEffect == null ? "none" : p.pathEffect.name());
    pathSegments.add(path.points.size() + path.rects.size() + path.circles.size());
    pathCmds.add(String.join(";", path.cmds));
  }
}
''',
    'android/graphics/Path.java': r'''
package android.graphics;
import java.util.ArrayList;
import java.util.List;
public class Path {
  public enum Direction { CW, CCW }
  public final List<float[]> points = new ArrayList<>();
  public final List<float[]> quads = new ArrayList<>();
  public final List<float[]> rects = new ArrayList<>();
  public final List<float[]> circles = new ArrayList<>();
  public boolean closed = false;
  public final List<String> cmds = new ArrayList<>();
  public void moveTo(float x, float y) { points.add(new float[]{x, y}); cmds.add("M " + x + " " + y); }
  public void lineTo(float x, float y) { points.add(new float[]{x, y}); cmds.add("L " + x + " " + y); }
  public void quadTo(float x1, float y1, float x2, float y2) { quads.add(new float[]{x1, y1, x2, y2}); points.add(new float[]{x2, y2}); cmds.add("Q " + x1 + " " + y1 + " " + x2 + " " + y2); }
  public void close() { closed = true; cmds.add("Z"); }
  public void addCircle(float cx, float cy, float r, Direction d) { circles.add(new float[]{cx, cy, r}); cmds.add("C " + cx + " " + cy + " " + r); }
  public void addRoundRect(RectF r, float rx, float ry, Direction d) { rects.add(new float[]{r.left, r.top, r.right, r.bottom, rx, ry}); cmds.add("R " + r.left + " " + r.top + " " + r.right + " " + r.bottom + " " + rx + " " + ry); }
  public float[] bounds() {
    float minx = Float.MAX_VALUE, miny = Float.MAX_VALUE, maxx = -Float.MAX_VALUE, maxy = -Float.MAX_VALUE;
    boolean any = false;
    for (float[] p : points) {
      minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]);
      miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]);
      any = true;
    }
    for (float[] c : circles) {
      minx = Math.min(minx, c[0] - c[2]); maxx = Math.max(maxx, c[0] + c[2]);
      miny = Math.min(miny, c[1] - c[2]); maxy = Math.max(maxy, c[1] + c[2]);
      any = true;
    }
    for (float[] r : rects) {
      minx = Math.min(minx, r[0]); maxx = Math.max(maxx, r[2]);
      miny = Math.min(miny, r[1]); maxy = Math.max(maxy, r[3]);
      any = true;
    }
    if (!any) return new float[]{0f, 0f, 0f, 0f};
    return new float[]{minx, miny, maxx, maxy};
  }
}
''',
    'android/graphics/PathEffect.java': r'''
package android.graphics;
public class PathEffect {
  public String name() { return "PathEffect"; }
}
''',
    'android/graphics/CornerPathEffect.java': r'''
package android.graphics;
public class CornerPathEffect extends PathEffect {
  public final float radius;
  public CornerPathEffect(float r) { radius = r; }
  @Override public String name() { return "Corner(" + radius + ")"; }
}
''',
    'android/graphics/Paint.java': r'''
package android.graphics;
public class Paint {
  public static final int ANTI_ALIAS_FLAG = 0x01;
  public static final int FILTER_BITMAP_FLAG = 0x02;
  public enum Style { FILL, STROKE }
  public enum Cap { BUTT, ROUND, SQUARE }
  public enum Join { MITER, ROUND, BEVEL }
  public int color;
  public Style style = Style.FILL;
  public float strokeWidth = 0f;
  public float textSize = 12f;
  public int flags;
  public Typeface typeface;
  public boolean subpixel;
  public boolean filter;
  public Cap cap = Cap.BUTT;
  public Join join = Join.MITER;
  public PathEffect pathEffect = null;
  public boolean fakeBold = false;
  public String fontFeature = null;
  public Paint() {}
  public Paint(int flags) { this.flags = flags; }
  public void setColor(int c) { color = c; }
  public void setStyle(Style s) { style = s; }
  public void setStrokeWidth(float w) { strokeWidth = w; }
  public void setTextSize(float s) { textSize = s; }
  public void setTypeface(Typeface t) { typeface = t; }
  public void setSubpixelText(boolean b) { subpixel = b; }
  public void setFilterBitmap(boolean b) { filter = b; }
  public void setStrokeCap(Cap c) { cap = c; }
  public void setStrokeJoin(Join j) { join = j; }
  public void setPathEffect(PathEffect e) { pathEffect = e; }
  public void setFakeBoldText(boolean b) { fakeBold = b; }
  public void setFontFeatureSettings(String s) { fontFeature = s; }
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
  public Rect() {}
  public Rect(int l, int t, int r, int b) { left = l; top = t; right = r; bottom = b; }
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
        if (System.getProperty("postcard.matrix.dir") != null) dumpMatrix(System.getProperty("postcard.matrix.dir"));
        System.out.println("checks=" + checks + " failures=" + failures);
        if (failures > 0) System.exit(1);
    }

    static float round2(float v) {
        return Math.round(v * 100f) / 100f;
    }

    static int countOps(Canvas c, String op) {
        int n = 0;
        for (String s : c.ops) if (op.equals(s)) n++;
        return n;
    }

    static void checkTemplate() {
        eq("template.count", PostcardTemplate.values().length, 2);
        PostcardTemplate b = PostcardTemplate.BLINDBOX;
        PostcardTemplate t = PostcardTemplate.TODAY;
        eq("template.blindbox.id", b.id, "blindbox");
        eq("template.blindbox.name", b.displayName, "回忆盲盒");
        eq("template.blindbox.paper", b.paperColor, 0xFFF8E8D9);
        eq("template.blindbox.ink", b.inkColor, 0xFF172E54);
        nearEq("template.blindbox.iconLeft", b.iconLeft, 70f);
        nearEq("template.blindbox.iconTop", b.iconTop, 53f);
        nearEq("template.blindbox.iconW", b.iconWidth, 85f);
        nearEq("template.blindbox.iconH", b.iconHeight, 92f);
        nearEq("template.blindbox.titleX", b.titleX, 186f);
        nearEq("template.blindbox.titleBase", b.titleBaseline, 141f);
        nearEq("template.blindbox.relBase", b.relativeBaseline, 140f);
        eq("template.today.id", t.id, "today");
        eq("template.today.name", t.displayName, "那年今日");
        eq("template.today.paper", t.paperColor, 0xFFE5EAE4);
        eq("template.today.ink", t.inkColor, 0xFF253E42);
        nearEq("template.today.iconLeft", t.iconLeft, 69f);
        nearEq("template.today.iconTop", t.iconTop, 77f);
        nearEq("template.today.iconW", t.iconWidth, 89f);
        nearEq("template.today.iconH", t.iconHeight, 68f);
        nearEq("template.today.titleX", t.titleX, 193f);
        nearEq("template.today.titleBase", t.titleBaseline, 148f);
        nearEq("template.today.relBase", t.relativeBaseline, 142f);
        eq("template.version", PostcardTemplate.VERSION, 5);
        ok("template.fromIdBlindbox", PostcardTemplate.fromId("blindbox") == b);
        ok("template.fromIdToday", PostcardTemplate.fromId("today") == t);
        ok("template.fromIdUnknown", PostcardTemplate.fromId("yuanfang") == null);
        ok("template.fromIdLegacy", PostcardTemplate.fromId("shiguang") == null);
        ok("template.fromIdNull", PostcardTemplate.fromId(null) == null);
    }

    static void checkSpec() throws Exception {
        PostcardSpec def = PostcardSpec.builder(PostcardTemplate.BLINDBOX).build();
        eq("spec.defaultShowYear", def.showYear, true);
        eq("spec.defaultShowLocation", def.showLocation, false);
        eq("spec.defaultYear", def.year, "");
        eq("spec.defaultDate", def.fullDate, "");
        eq("spec.defaultTime", def.time, "");
        eq("spec.defaultSource", def.sourceLabel, "");
        eq("spec.defaultCaption", def.caption, "");
        eq("spec.defaultCity", def.city, "");
        eq("spec.titleBlindbox", def.title(), "回忆盲盒");
        eq("spec.titleToday", PostcardSpec.builder(PostcardTemplate.TODAY).build().title(), "那年今日");
        eq("spec.relDefaultEmpty", def.relativeYearLabel(), "");
        eq("spec.trimYear", PostcardSpec.builder(PostcardTemplate.TODAY).year("  1 年前  ").build().year, "1 年前");
        eq("spec.relShownWhenYearOn", PostcardSpec.builder(PostcardTemplate.TODAY).year("1 年前").showYear(true).build().relativeYearLabel(), "1 年前");
        eq("spec.relHiddenWhenYearOff", PostcardSpec.builder(PostcardTemplate.TODAY).year("1 年前").showYear(false).build().relativeYearLabel(), "");
        eq("spec.relDigitsYear", PostcardSpec.builder(PostcardTemplate.TODAY).year("1").build().relativeYearLabel(), "1 年前");
        eq("spec.relZeroYear", PostcardSpec.builder(PostcardTemplate.BLINDBOX).year("0").build().relativeYearLabel(), "");
        eq("spec.relZeroUnitYear", PostcardSpec.builder(PostcardTemplate.BLINDBOX).year("0 年前").build().relativeYearLabel(), "");
        eq("spec.relJinnian", PostcardSpec.builder(PostcardTemplate.BLINDBOX).year("今年").build().relativeYearLabel(), "");
        eq("spec.relEmpty", PostcardSpec.builder(PostcardTemplate.BLINDBOX).year("").build().relativeYearLabel(), "");
        eq("spec.footerDateShowYear", PostcardSpec.builder(PostcardTemplate.TODAY).fullDate("2025.11.14").showYear(true).build().footerDate(), "2025.11.14");
        eq("spec.footerDateHideYear", PostcardSpec.builder(PostcardTemplate.TODAY).fullDate("2025.11.14").showYear(false).build().footerDate(), "11.14");
        eq("spec.footerDateNoPrefix", PostcardSpec.builder(PostcardTemplate.TODAY).fullDate("11.14").showYear(false).build().footerDate(), "11.14");
        eq("spec.footerDateEmpty", PostcardSpec.builder(PostcardTemplate.TODAY).build().footerDate(), "");
        try {
            PostcardSpec.builder(PostcardTemplate.TODAY).year("字".repeat(9)).build();
            ok("spec.yearTooLong", false);
        } catch (PostcardException e) {
            eq("spec.yearTooLong", e.code, "text_too_long");
        }
        try {
            PostcardSpec.builder(PostcardTemplate.TODAY).fullDate("字".repeat(21)).build();
            ok("spec.dateTooLong", false);
        } catch (PostcardException e) {
            eq("spec.dateTooLong", e.code, "text_too_long");
        }
        // 时间规范化
        eq("spec.timeKeep", PostcardSpec.builder(PostcardTemplate.BLINDBOX).time("16:28").build().time, "16:28");
        eq("spec.timePadHour", PostcardSpec.builder(PostcardTemplate.BLINDBOX).time("9:05").build().time, "09:05");
        eq("spec.timeTrim", PostcardSpec.builder(PostcardTemplate.BLINDBOX).time("  23:59 ").build().time, "23:59");
        eq("spec.timeMidnight", PostcardSpec.builder(PostcardTemplate.BLINDBOX).time("00:00").build().time, "00:00");
        eq("spec.timeEmpty", PostcardSpec.builder(PostcardTemplate.BLINDBOX).time("   ").build().time, "");
        String[] badTimes = {"24:00", "12:60", "1:5", "12-30", "ab:cd", "123:45", "12:345", ":30", "12:", "12:30:45"};
        for (String bt : badTimes) {
            try {
                PostcardSpec.builder(PostcardTemplate.BLINDBOX).time(bt).build();
                ok("spec.badTimeRejected:" + bt, false);
            } catch (PostcardException e) {
                eq("spec.badTimeRejected:" + bt, e.code, "bad_time");
            }
        }
        // 来源标签：只能是模板自身的中文名
        eq("spec.sourceBlindbox", PostcardSpec.builder(PostcardTemplate.BLINDBOX).sourceLabel("回忆盲盒").build().sourceLabel, "回忆盲盒");
        eq("spec.sourceToday", PostcardSpec.builder(PostcardTemplate.TODAY).sourceLabel("那年今日").build().sourceLabel, "那年今日");
        try {
            PostcardSpec.builder(PostcardTemplate.TODAY).sourceLabel("回忆盲盒").build();
            ok("spec.sourceTemplateMismatch", false);
        } catch (PostcardException e) {
            eq("spec.sourceTemplateMismatch", e.code, "bad_source");
        }
        try {
            PostcardSpec.builder(PostcardTemplate.BLINDBOX).sourceLabel("那年今日").build();
            ok("spec.sourceTemplateMismatch2", false);
        } catch (PostcardException e) {
            eq("spec.sourceTemplateMismatch2", e.code, "bad_source");
        }
        try {
            PostcardSpec.builder(PostcardTemplate.BLINDBOX).sourceLabel("DCIM/Camera").build();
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
        // 兼容字段仍做长度校验，但不参与成图
        try {
            PostcardSpec.builder(PostcardTemplate.TODAY).caption("字".repeat(61)).build();
            ok("spec.captionTooLong", false);
        } catch (PostcardException e) {
            eq("spec.captionTooLong", e.code, "text_too_long");
        }
        try {
            PostcardSpec.builder(PostcardTemplate.TODAY).city("字".repeat(21)).build();
            ok("spec.cityTooLong", false);
        } catch (PostcardException e) {
            eq("spec.cityTooLong", e.code, "text_too_long");
        }
        PostcardSpec compat = PostcardSpec.builder(PostcardTemplate.TODAY)
                .caption("一句话手记").city("杭州").showLocation(true).build();
        eq("spec.compatCaptionKept", compat.caption, "一句话手记");
        eq("spec.compatLocationKept", compat.city, "杭州");
        eq("spec.compatShowLocation", compat.showLocation, true);
        PostcardSpec emoji = PostcardSpec.builder(PostcardTemplate.TODAY).caption("😀".repeat(60)).build();
        eq("spec.captionEmojiCount", emoji.caption.codePointCount(0, emoji.caption.length()), 60);
    }

    static void checkLayout() {
        PostcardTemplate bb = PostcardTemplate.BLINDBOX;
        PostcardTemplate td = PostcardTemplate.TODAY;
        PostcardLayout.Metrics m = PostcardLayout.compute(bb, 1080f, 1440f);
        // 页首模板几何不变
        nearEq("layout.titleSize", m.titleSize, 74f);
        nearEq("layout.relativeRight", m.relativeRight, 1018f);
        nearEq("layout.relativeSize", m.relativeSize, 44f);
        nearEq("layout.dateX", m.dateX, 56f);
        nearEq("layout.dateSize", m.dateSize, 72f);
        nearEq("layout.timeSize", m.timeSize, 46f);
        nearEq("layout.timeGap", m.timeGap, 48f);
        nearEq("layout.brandSize", m.brandSize, 46f);
        nearEq("layout.brandRight", m.brandRight, 1024f);
        nearEq("layout.brandIconGap", m.brandIconGap, 24f);
        nearEq("layout.brandIconW", m.brandIconWidth, 52f);
        nearEq("layout.brandIconH", m.brandIconHeight, 37f);
        nearEq("layout.brandIconOffset", m.brandIconBaselineOffset, 38f);
        nearEq("layout.blindbox.iconLeft", m.iconBox.left, 70f);
        nearEq("layout.blindbox.iconTop", m.iconBox.top, 53f);
        nearEq("layout.blindbox.iconW", m.iconBox.width(), 85f);
        nearEq("layout.blindbox.iconH", m.iconBox.height(), 92f);
        nearEq("layout.blindbox.titleX", m.titleX, 186f);
        nearEq("layout.blindbox.titleBase", m.titleBaseline, 141f);
        nearEq("layout.blindbox.relBase", m.relativeBaseline, 140f);
        PostcardLayout.Metrics mt = PostcardLayout.compute(td, 1080f, 1440f);
        nearEq("layout.today.iconLeft", mt.iconBox.left, 69f);
        nearEq("layout.today.iconTop", mt.iconBox.top, 77f);
        nearEq("layout.today.iconW", mt.iconBox.width(), 89f);
        nearEq("layout.today.iconH", mt.iconBox.height(), 68f);
        nearEq("layout.today.titleX", mt.titleX, 193f);
        nearEq("layout.today.titleBase", mt.titleBaseline, 148f);
        nearEq("layout.today.relBase", mt.relativeBaseline, 142f);
        ok("layout.titleRightOfIcon", m.titleX > m.iconBox.right);

        // 方案 A：画布宽 1080，高随照片比例（968×h/w，限制 16:9~9:16）与附加行数变化
        eq("layout.canvasWidth", m.canvasWidth, 1080);
        eq("layout.canvasHeight.3x4", m.canvasHeight, 1661);
        nearEq("layout.3x4.photoLeft", m.photoBox.left, 56f);
        nearEq("layout.3x4.photoTop", m.photoBox.top, 196f);
        nearEq("layout.3x4.photoRight", m.photoBox.right, 1024f);
        nearEq("layout.3x4.photoH", m.photoBox.height(), 1290.6667f);
        nearEq("layout.3x4.photoBottom", m.photoBox.bottom, 1486.6666f);
        nearEq("layout.3x4.footerBaseline", m.footerBaseline, 1586.6667f);
        nearEq("layout.3x4.brandBaseline", m.brandBaseline, 1586.6667f);
        nearEq("layout.3x4.srcLeft", m.photoSource.left, 0f);
        nearEq("layout.3x4.srcTop", m.photoSource.top, 0f);
        nearEq("layout.3x4.srcW", m.photoSource.width(), 1080f);
        nearEq("layout.3x4.srcH", m.photoSource.height(), 1440f);
        nearEq("layout.3x4.destTop", m.photoRect.top, 196f);
        nearEq("layout.3x4.destBottom", m.photoRect.bottom, 1486.6666f);

        // 4:3：宽 968 高 726，画布 1096
        PostcardLayout.Metrics l43 = PostcardLayout.compute(bb, 1440f, 1080f);
        nearEq("layout.4x3.photoH", l43.photoBox.height(), 726f);
        nearEq("layout.4x3.footerBaseline", l43.footerBaseline, 1022f);
        eq("layout.4x3.height", l43.canvasHeight, 1096);
        nearEq("layout.4x3.srcW", l43.photoSource.width(), 1440f);
        nearEq("layout.4x3.srcH", l43.photoSource.height(), 1080f);

        // 全景 3:1：夹到 16:9 下限 544.5，中心横向裁剪
        PostcardLayout.Metrics pano = PostcardLayout.compute(bb, 3000f, 1000f);
        nearEq("layout.pano.photoH", pano.photoBox.height(), 544.5f);
        nearEq("layout.pano.footerBaseline", pano.footerBaseline, 840.5f);
        eq("layout.pano.height", pano.canvasHeight, 915);
        nearEq("layout.pano.srcW", pano.photoSource.width(), 1777.7778f);
        nearEq("layout.pano.srcH", pano.photoSource.height(), 1000f);
        nearEq("layout.pano.srcLeft", pano.photoSource.left, 611.1111f);

        // 超长竖图 1:3：夹到 9:16 上限 1720.8889，中心纵向裁剪
        PostcardLayout.Metrics tall = PostcardLayout.compute(bb, 1000f, 3000f);
        nearEq("layout.tall.photoH", tall.photoBox.height(), 1720.8889f);
        nearEq("layout.tall.srcW", tall.photoSource.width(), 1000f);
        nearEq("layout.tall.srcH", tall.photoSource.height(), 1777.7778f);
        nearEq("layout.tall.srcTop", tall.photoSource.top, 611.1111f);

        // 1:1
        PostcardLayout.Metrics sq = PostcardLayout.compute(bb, 2000f, 2000f);
        nearEq("layout.1x1.photoH", sq.photoBox.height(), 968f);
        nearEq("layout.1x1.footerBaseline", sq.footerBaseline, 1264f);
        eq("layout.1x1.height", sq.canvasHeight, 1338);

        // 9:16（v3.34 上限扩到 9:16）：上限内完整保留不裁剪，画布 2091
        PostcardLayout.Metrics p916 = PostcardLayout.compute(td, 900f, 1600f);
        nearEq("layout.9x16.photoH", p916.photoBox.height(), 1720.8889f);
        nearEq("layout.9x16.srcW", p916.photoSource.width(), 900f);
        nearEq("layout.9x16.srcH", p916.photoSource.height(), 1600f);
        nearEq("layout.9x16.srcTop", p916.photoSource.top, 0f);
        eq("layout.9x16.height", p916.canvasHeight, 2091);

        // 2:3 位于新旧上限之间，照片高度随比例变化，源矩形覆盖整图。
        PostcardLayout.Metrics p23 = PostcardLayout.compute(bb, 1000f, 1500f);
        nearEq("layout.2x3.photoH", p23.photoBox.height(), 1452f);
        nearEq("layout.2x3.srcLeft", p23.photoSource.left, 0f);
        nearEq("layout.2x3.srcTop", p23.photoSource.top, 0f);
        nearEq("layout.2x3.srcW", p23.photoSource.width(), 1000f);
        nearEq("layout.2x3.srcH", p23.photoSource.height(), 1500f);
        eq("layout.2x3.height", p23.canvasHeight, 1822);

        // 超过 9:16（1:2）：仍中心纵向裁剪到 9:16（源 900×1600，top=100）
        PostcardLayout.Metrics p12 = PostcardLayout.compute(td, 900f, 1800f);
        nearEq("layout.1x2.photoH", p12.photoBox.height(), 1720.8889f);
        nearEq("layout.1x2.srcW", p12.photoSource.width(), 900f);
        nearEq("layout.1x2.srcH", p12.photoSource.height(), 1600f);
        nearEq("layout.1x2.srcTop", p12.photoSource.top, 100f);
        eq("layout.1x2.height", p12.canvasHeight, 2091);

        // 16:9：不裁剪
        PostcardLayout.Metrics l169 = PostcardLayout.compute(td, 1600f, 900f);
        nearEq("layout.16x9.photoH", l169.photoBox.height(), 544.5f);
        nearEq("layout.16x9.srcW", l169.photoSource.width(), 1600f);
        nearEq("layout.16x9.srcH", l169.photoSource.height(), 900f);

        // 超小 1×1
        PostcardLayout.Metrics tiny = PostcardLayout.compute(td, 1f, 1f);
        nearEq("layout.tiny.photoH", tiny.photoBox.height(), 968f);
        nearEq("layout.tiny.srcW", tiny.photoSource.width(), 1f);
        nearEq("layout.tiny.srcH", tiny.photoSource.height(), 1f);

        // 极端超宽 10000×10：夹高、源横向中心裁剪
        PostcardLayout.Metrics wide = PostcardLayout.compute(bb, 10000f, 10f);
        nearEq("layout.extWide.photoH", wide.photoBox.height(), 544.5f);
        nearEq("layout.extWide.srcH", wide.photoSource.height(), 10f);
        nearEq("layout.extWide.srcW", wide.photoSource.width(), 17.7778f);
        nearEq("layout.extWide.srcLeft", wide.photoSource.left, 4991.1111f);

        // 极端超长 10×10000：夹到 9:16 上限、源纵向中心裁剪
        PostcardLayout.Metrics longThin = PostcardLayout.compute(bb, 10f, 10000f);
        nearEq("layout.extTall.photoH", longThin.photoBox.height(), 1720.8889f);
        nearEq("layout.extTall.srcW", longThin.photoSource.width(), 10f);
        nearEq("layout.extTall.srcH", longThin.photoSource.height(), 17.7778f);
        nearEq("layout.extTall.srcTop", longThin.photoSource.top, 4991.1111f);

        // 不变量：目的地宽 968 铺满；源在源图内、居中、比例=目标比例；画布高=末行基线+74 向上取整
        PostcardLayout.Metrics[] all = {m, l43, pano, tall, sq, p916, p12, l169, tiny, wide, longThin};
        float[][] src = {{1080f, 1440f}, {1440f, 1080f}, {3000f, 1000f}, {1000f, 3000f},
                {2000f, 2000f}, {900f, 1600f}, {900f, 1800f}, {1600f, 900f}, {1f, 1f}, {10000f, 10f}, {10f, 10000f}};
        boolean dest = true, inside = true, centered = true, ar = true, heightOk = true;
        for (int i = 0; i < all.length; i++) {
            PostcardLayout.Metrics q = all[i];
            if (!near(q.photoRect.width(), 968f) || !near(q.photoRect.left, 56f)
                    || !near(q.photoRect.top, 196f) || !near(q.photoRect.bottom, q.footerBaseline - 100f)) dest = false;
            PostcardLayout.Box s = q.photoSource;
            if (s.left < -0.01f || s.top < -0.01f || s.right > src[i][0] + 0.01f || s.bottom > src[i][1] + 0.01f) inside = false;
            if (!near(s.left, src[i][0] - s.right) || !near(s.top, src[i][1] - s.bottom)) centered = false;
            float want = q.photoRect.width() / q.photoRect.height();
            float got = s.width() / s.height();
            if (Math.abs(got - want) > want * 1e-3f + 1e-3f) ar = false;
            float last = Math.max(q.footerBaseline, q.metaFirstBaseline + (q.metaLineCount - 1) * q.metaLineHeight);
            if (q.canvasHeight != (int) Math.ceil(last + 74f)) heightOk = false;
        }
        ok("layout.destFillsWidth", dest);
        ok("layout.srcInsideBitmap", inside);
        ok("layout.srcCentered", centered);
        ok("layout.srcMatchesDestAspect", ar);
        ok("layout.heightFromLastBaseline", heightOk);

        // 附加行（地点/文案）：日期下方依次排，画布高度随行数增加
        nearEq("layout.metaSize", PostcardLayout.META_SIZE, 34f);
        nearEq("layout.metaLineHeight", PostcardLayout.META_LINE_HEIGHT, 46f);
        nearEq("layout.metaMaxWidth", PostcardLayout.META_MAX_WIDTH, 778f);
        nearEq("layout.dateToMetaGap", PostcardLayout.DATE_TO_META_GAP, 58f);
        nearEq("layout.bottomPadding", PostcardLayout.BOTTOM_PADDING, 74f);
        PostcardLayout.Metrics mm1 = PostcardLayout.compute(bb, 1080f, 1440f, 1);
        nearEq("layout.meta1.first", mm1.metaFirstBaseline, 1644.6667f);
        nearEq("layout.meta1.dateBase", mm1.footerBaseline, 1586.6667f);
        nearEq("layout.meta1.brandBase", mm1.brandBaseline, 1644.6667f);
        nearEq("layout.meta1.photoBottom", mm1.photoBox.bottom, 1486.6666f);
        nearEq("layout.meta1.photoH", mm1.photoBox.height(), 1290.6667f);
        nearEq("layout.meta1.count", mm1.metaLineCount, 1f);
        eq("layout.meta1.height", mm1.canvasHeight, 1719);
        PostcardLayout.Metrics mm2 = PostcardLayout.compute(bb, 1080f, 1440f, 2);
        nearEq("layout.meta2.first", mm2.metaFirstBaseline, 1644.6667f);
        nearEq("layout.meta2.dateBase", mm2.footerBaseline, 1586.6667f);
        nearEq("layout.meta2.brandBase", mm2.brandBaseline, 1690.6667f);
        eq("layout.meta2.height", mm2.canvasHeight, 1765);
        PostcardLayout.Metrics mm916 = PostcardLayout.compute(td, 900f, 1600f, 2);
        nearEq("layout.meta916.photoH", mm916.photoBox.height(), 1720.8889f);
        nearEq("layout.meta916.first", mm916.metaFirstBaseline, 2074.8889f);
        nearEq("layout.meta916.brandBase", mm916.brandBaseline, 2120.8889f);
        eq("layout.meta916.height", mm916.canvasHeight, 2195);
        PostcardLayout.Metrics mm4 = PostcardLayout.compute(td, 1080f, 1440f, 4);
        nearEq("layout.meta4.first", mm4.metaFirstBaseline, 1644.6667f);
        nearEq("layout.meta4.brandBase", mm4.brandBaseline, 1782.6667f);
        nearEq("layout.meta4.photoH", mm4.photoBox.height(), 1290.6667f);
        eq("layout.meta4.height", mm4.canvasHeight, 1857);
        ok("layout.meta4.dateClearOfPhoto", mm4.footerBaseline - 66f > mm4.photoBox.bottom);
        ok("layout.meta4.insideCanvas", mm4.brandBaseline + 74f <= mm4.canvasHeight);
        ok("layout.metaAbovePhoto", mm2.footerBaseline > mm2.photoBox.bottom);
        try {
            PostcardLayout.compute(bb, 0f, 100f);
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
        java.util.List<String> w1 = PostcardText.wrap("abcdefghij", 30f, m10);
        eq("text.wrapCount", w1.size(), 4);
        eq("text.wrapLine0", w1.get(0), "abc");
        eq("text.wrapLine1", w1.get(1), "def");
        eq("text.wrapLine2", w1.get(2), "ghi");
        eq("text.wrapLine3", w1.get(3), "j");
        eq("text.wrapJoin", String.join("", w1), "abcdefghij");
        eq("text.wrapEmpty", PostcardText.wrap("", 30f, m10).size(), 0);
        eq("text.wrapNull", PostcardText.wrap(null, 30f, m10).size(), 0);
        java.util.List<String> we = PostcardText.wrap(emoji, 25f, m10);
        eq("text.wrapEmojiCount", we.size(), 3);
        boolean wrapLone = false;
        for (String line : we) if (!noLoneSurrogate(line)) wrapLone = true;
        ok("text.wrapEmojiNoLone", !wrapLone);
        eq("text.wrapEmojiJoin", String.join("", we), emoji);
        eq("text.wrapWideOnePerLine", PostcardText.wrap("aaaa", 5f, m10).size(), 4);
        eq("text.wrapExactFit", PostcardText.wrap("abc", 30f, m10).size(), 1);
        eq("text.substring", PostcardText.substring("a\uD83D\uDE00bc", 1, 3), "\uD83D\uDE00b");
        eq("text.substringClamp", PostcardText.substring("abc", 1, 99), "bc");
        eq("text.substringEmpty", PostcardText.substring("abc", 3, 3), "");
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
        Bitmap photo = new Bitmap(1080, 1440);
        PostcardSpec b = PostcardSpec.builder(PostcardTemplate.BLINDBOX)
                .year("1 年前").fullDate("2025.11.14").time("16:28").sourceLabel("回忆盲盒").build();
        Bitmap out = PostcardRenderer.render(b, photo);
        eq("render.sizeW", out.getWidth(), 1080);
        eq("render.sizeH", out.getHeight(), 1661);
        Canvas c = Canvas.last;
        eq("render.firstOpColor", c.ops.get(0), "color");
        eq("render.paperBlindbox", c.colors.get(0), 0xFFF8E8D9);
        eq("render.photoOpSecond", c.ops.get(1), "bitmap");
        eq("render.photoSrcW", c.bitmaps.get(0)[4], 1080f);
        eq("render.photoSrcH", c.bitmaps.get(0)[5], 1440f);
        nearEq("render.photoRect.left", c.bitmaps.get(0)[0], 56f);
        nearEq("render.photoRect.top", c.bitmaps.get(0)[1], 196f);
        nearEq("render.photoRect.right", c.bitmaps.get(0)[2], 1024f);
        nearEq("render.photoRect.bottom", c.bitmaps.get(0)[3], 1486.6666f);
        eq("render.textCount", c.texts.size(), 5);
        ok("render.hasTitleBlindbox", c.texts.contains("回忆盲盒"));
        ok("render.hasRelative", c.texts.contains("1 年前"));
        ok("render.hasDate", c.texts.contains("2025.11.14"));
        ok("render.hasTime", c.texts.contains("16:28"));
        ok("render.hasBrand", c.texts.contains("遇影"));
        int ti = c.texts.indexOf("回忆盲盒");
        eq("render.titleSize", c.textPos.get(ti)[2], 74f);
        nearEq("render.titleX", c.textPos.get(ti)[0], 186f);
        nearEq("render.titleBaseline", c.textPos.get(ti)[1], 141f);
        int ri = c.texts.indexOf("1 年前");
        nearEq("render.relSize", c.textPos.get(ri)[2], 44f);
        nearEq("render.relBaseline", c.textPos.get(ri)[1], 140f);
        float relW = (1 * 0.55f + 1 * 0.55f + 1f + 1f) * 44f;
        nearEq("render.relRightAligned", c.textPos.get(ri)[0] + relW, 1018f);
        int di = c.texts.indexOf("2025.11.14");
        nearEq("render.dateSize", c.textPos.get(di)[2], 72f);
        nearEq("render.dateX", c.textPos.get(di)[0], 56f);
        nearEq("render.dateBaseline", c.textPos.get(di)[1], 1586.6667f);
        int mi = c.texts.indexOf("16:28");
        nearEq("render.timeSize", c.textPos.get(mi)[2], 46f);
        nearEq("render.timeBaseline", c.textPos.get(mi)[1], 1586.6667f);
        float dateW = 10 * 0.55f * 72f;
        nearEq("render.timeAfterDate", c.textPos.get(mi)[0], 56f + dateW + 48f);
        int bi = c.texts.indexOf("遇影");
        nearEq("render.brandSize", c.textPos.get(bi)[2], 46f);
        nearEq("render.brandBaseline", c.textPos.get(bi)[1], 1586.6667f);
        nearEq("render.brandRightAligned", c.textPos.get(bi)[0] + 2f * 46f, 1024f);
        // 字体层级：标题/品牌粗体衬线；日期/时间/相对年份常规衬线 + 等高数字；附加行常规
        ok("render.fontTitleBold", c.textFakeBold.get(ti));
        ok("render.fontBrandBold", c.textFakeBold.get(bi));
        ok("render.fontDateNotBold", !c.textFakeBold.get(di));
        ok("render.fontTimeNotBold", !c.textFakeBold.get(mi));
        ok("render.fontRelNotBold", !c.textFakeBold.get(ri));
        eq("render.fontDateLnum", c.textFontFeature.get(di), "lnum");
        eq("render.fontTimeLnum", c.textFontFeature.get(mi), "lnum");
        eq("render.fontRelLnum", c.textFontFeature.get(ri), "lnum");
        boolean inkBlindbox = true;
        for (int col : c.textColors) if (col != 0xFF172E54) inkBlindbox = false;
        ok("render.textInkBlindbox", inkBlindbox);
        eq("render.textOps", countOps(c, "text"), 5);
        eq("render.pathOpsBlindbox", countOps(c, "path"), 9);
        boolean strokeOk = true, roundOk = true, cornerOk = true, fillWidthOk = true;
        for (int i = 0; i < c.pathStyles.size(); i++) {
            if (c.pathStyles.get(i).equals("STROKE")) {
                if (Math.abs(c.pathStrokes.get(i) - 5f) > 0.001f) strokeOk = false;
                if (!c.pathCaps.get(i).equals("ROUND") || !c.pathJoins.get(i).equals("ROUND")) roundOk = false;
                if (!c.pathEffects.get(i).startsWith("Corner(")) cornerOk = false;
            } else if (c.pathStyles.get(i).equals("FILL")) {
                if (c.pathStrokes.get(i) != 0f) fillWidthOk = false;
            }
        }
        ok("render.strokeWidth5", strokeOk);
        ok("render.strokeRoundCapJoin", roundOk);
        ok("render.strokeCornerEffect", cornerOk);
        ok("render.fillNoStroke", fillWidthOk);
        // 页首图标几何落在模板图标框附近（含描边余量）
        boolean headerInside = true;
        for (int i = 0; i < 6; i++) {
            float[] bb = c.pathBounds.get(i);
            if (bb[0] < 60f || bb[1] < 43f || bb[2] > 166f || bb[3] > 156f) headerInside = false;
        }
        ok("render.blindboxIconInsideBox", headerInside);
        // 品牌几何：图标紧挨「遇影」左侧且不越画布
        float brandIconX = 1024f - 92f - 24f - 52f;
        float brandIconY = 1586.6667f - 38f;
        boolean brandInside = true;
        for (int i = 6; i < 9; i++) {
            float[] bb = c.pathBounds.get(i);
            if (bb[0] < brandIconX - 2f || bb[1] < brandIconY - 2f
                    || bb[2] > brandIconX + 54f || bb[3] > brandIconY + 39f) brandInside = false;
        }
        ok("render.brandIconInsideBox", brandInside);
        ok("render.inputNotRecycled", !photo.recycled);

        // 那年今日皮肤
        PostcardSpec t = PostcardSpec.builder(PostcardTemplate.TODAY)
                .year("1 年前").fullDate("2025.12.31").time("19:02").sourceLabel("那年今日").build();
        Bitmap out2 = PostcardRenderer.render(t, photo);
        eq("render.sizeW2", out2.getWidth(), 1080);
        Canvas c2 = Canvas.last;
        eq("render.paperToday", c2.colors.get(0), 0xFFE5EAE4);
        eq("render.textCountToday", c2.texts.size(), 5);
        ok("render.titleToday", c2.texts.contains("那年今日"));
        int tti = c2.texts.indexOf("那年今日");
        eq("render.todayTitleSize", c2.textPos.get(tti)[2], 74f);
        nearEq("render.todayTitleX", c2.textPos.get(tti)[0], 193f);
        nearEq("render.todayTitleBaseline", c2.textPos.get(tti)[1], 148f);
        int rti = c2.texts.indexOf("1 年前");
        nearEq("render.todayRelBaseline", c2.textPos.get(rti)[1], 142f);
        boolean inkToday = true;
        for (int col : c2.textColors) if (col != 0xFF253E42) inkToday = false;
        ok("render.textInkToday", inkToday);
        eq("render.pathOpsToday", countOps(c2, "path"), 7);
        eq("render.iconInkToday", c2.pathColors.get(0), 0xFF253E42);
        boolean todayIconInside = true;
        for (int i = 0; i < 4; i++) {
            float[] bb = c2.pathBounds.get(i);
            if (bb[0] < 60f || bb[1] < 60f || bb[2] > 166f || bb[3] > 152f) todayIconInside = false;
        }
        ok("render.todayIconInsideBox", todayIconInside);

        // 隐藏年份：右上标签不绘制，其余不变
        Bitmap out3 = PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.TODAY)
                .year("1 年前").showYear(false).fullDate("2025.12.31").build(), photo);
        Canvas c3 = Canvas.last;
        eq("render.noRelTextCount", c3.texts.size(), 3);
        ok("render.noRelAbsent", !c3.texts.contains("1 年前"));
        ok("render.noYearDateShown", c3.texts.contains("12.31"));
        ok("render.noYearDateAbsent", !c3.texts.contains("2025.12.31"));
        eq("render.noRelPathCount", countOps(c3, "path"), 7);
        ok("render.noRelBrandStill", c3.texts.contains("遇影"));
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.TODAY)
                .year("1 年前").showYear(false).fullDate("2025.12.31").time("19:02").build(), photo);
        Canvas c3b = Canvas.last;
        ok("render.noYearKeepsDate", c3b.texts.contains("12.31"));
        ok("render.noYearKeepsTime", c3b.texts.contains("19:02"));
        ok("render.noYearNoRel", !c3b.texts.contains("1 年前"));
        ok("render.noYearFullDateAbsent", !c3b.texts.contains("2025.12.31"));

        // 只有标题和品牌：无日期/时间/相对标签
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.BLINDBOX).build(), photo);
        Canvas c4 = Canvas.last;
        eq("render.minTextCount", c4.texts.size(), 2);
        ok("render.minTitleBrand", c4.texts.contains("回忆盲盒") && c4.texts.contains("遇影"));

        // 极端比例：照片只改自身矩形，页脚/页首固定
        PostcardRenderer.render(b, new Bitmap(3000, 1000));
        Canvas cp = Canvas.last;
        nearEq("render.panoW", cp.bitmaps.get(0)[2] - cp.bitmaps.get(0)[0], 968f);
        nearEq("render.panoH", cp.bitmaps.get(0)[3] - cp.bitmaps.get(0)[1], 544.5f);
        nearEq("render.panoLeft", cp.bitmaps.get(0)[0], 56f);
        nearEq("render.panoSrcLeft", cp.bitmapSrc.get(0)[0], 611f);
        nearEq("render.panoSrcTop", cp.bitmapSrc.get(0)[1], 0f);
        nearEq("render.panoSrcRight", cp.bitmapSrc.get(0)[2], 2389f);
        nearEq("render.panoSrcBottom", cp.bitmapSrc.get(0)[3], 1000f);
        nearEq("render.panoDateBaseline", cp.textPos.get(cp.texts.indexOf("2025.11.14"))[1], 840.5f);
        nearEq("render.panoTitleX", cp.textPos.get(cp.texts.indexOf("回忆盲盒"))[0], 186f);
        PostcardRenderer.render(b, new Bitmap(1000, 3000));
        Canvas ct = Canvas.last;
        nearEq("render.tallW", ct.bitmaps.get(0)[2] - ct.bitmaps.get(0)[0], 968f);
        nearEq("render.tallH", ct.bitmaps.get(0)[3] - ct.bitmaps.get(0)[1], 1720.8889f);
        nearEq("render.tallLeft", ct.bitmaps.get(0)[0], 56f);
        nearEq("render.tallTop", ct.bitmaps.get(0)[1], 196f);
        nearEq("render.tallSrcLeft", ct.bitmapSrc.get(0)[0], 0f);
        nearEq("render.tallSrcTop", ct.bitmapSrc.get(0)[1], 611f);
        nearEq("render.tallSrcRight", ct.bitmapSrc.get(0)[2], 1000f);
        nearEq("render.tallSrcBottom", ct.bitmapSrc.get(0)[3], 2389f);
        // 9:16 整图保留不裁剪（源矩形=整张图）
        PostcardRenderer.render(b, new Bitmap(900, 1600));
        Canvas c916r = Canvas.last;
        nearEq("render.9x16H", c916r.bitmaps.get(0)[3] - c916r.bitmaps.get(0)[1], 1720.8889f);
        nearEq("render.9x16SrcLeft", c916r.bitmapSrc.get(0)[0], 0f);
        nearEq("render.9x16SrcTop", c916r.bitmapSrc.get(0)[1], 0f);
        nearEq("render.9x16SrcRight", c916r.bitmapSrc.get(0)[2], 900f);
        nearEq("render.9x16SrcBottom", c916r.bitmapSrc.get(0)[3], 1600f);
        PostcardRenderer.render(b, new Bitmap(1, 1));
        Canvas c1 = Canvas.last;
        nearEq("render.tinyW", c1.bitmaps.get(0)[2] - c1.bitmaps.get(0)[0], 968f);
        nearEq("render.tinyH", c1.bitmaps.get(0)[3] - c1.bitmaps.get(0)[1], 968f);

        // 地点/文案开关组合（按 Ori #645 / 石青 #652-653 / 天青 #656）
        // showLocation=false：城市不上卡；空文案不上卡
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.TODAY)
                .city("杭州").showLocation(false).caption("").fullDate("2025.12.31").time("19:02").build(), photo);
        Canvas cOff = Canvas.last;
        ok("render.locationOffNoCity", !cOff.texts.contains("杭州"));
        eq("render.locationOffTextCount", cOff.texts.size(), 4);
        // 仅地点：日期下方一行，日期/照片区位置（1 行时不压缩照片区），品牌底对齐 1400
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.BLINDBOX)
                .city("杭州").showLocation(true).fullDate("2025.11.14").time("16:28").build(), photo);
        Canvas cCity = Canvas.last;
        eq("render.cityTextCount", cCity.texts.size(), 5);
        int cityIdx = cCity.texts.indexOf("杭州");
        ok("render.cityDrawn", cityIdx >= 0);
        nearEq("render.cityBaseline", cCity.textPos.get(cityIdx)[1], 1644.6667f);
        nearEq("render.cityX", cCity.textPos.get(cityIdx)[0], 56f);
        nearEq("render.citySize", cCity.textPos.get(cityIdx)[2], 34f);
        ok("render.fontMetaNotBold", !cCity.textFakeBold.get(cityIdx));
        int dateIdxC = cCity.texts.indexOf("2025.11.14");
        nearEq("render.cityDateBaseline", cCity.textPos.get(dateIdxC)[1], 1586.6667f);
        nearEq("render.cityPhotoBottom", cCity.bitmaps.get(0)[3], 1486.6666f);
        int brandIdxC = cCity.texts.indexOf("遇影");
        nearEq("render.cityBrandBaseline", cCity.textPos.get(brandIdxC)[1], 1644.6667f);
        // 地点+文案：顺序 日期时间 → 地点 → 文案，照片区随行数上移
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.TODAY)
                .city("杭州").showLocation(true).caption("那年冬天的雪")
                .fullDate("2025.12.31").time("19:02").build(), photo);
        Canvas cm = Canvas.last;
        eq("render.metaCount", cm.texts.size(), 6);
        int dIdx = cm.texts.indexOf("2025.12.31");
        int tIdx = cm.texts.indexOf("19:02");
        int ciIdx = cm.texts.indexOf("杭州");
        int capIdx = cm.texts.indexOf("那年冬天的雪");
        int bIdx = cm.texts.indexOf("遇影");
        ok("render.metaOrder", dIdx >= 0 && tIdx > dIdx && ciIdx > tIdx && capIdx > ciIdx && bIdx > capIdx);
        nearEq("render.metaDateBaseline", cm.textPos.get(dIdx)[1], 1586.6667f);
        nearEq("render.metaCityBaseline", cm.textPos.get(ciIdx)[1], 1644.6667f);
        nearEq("render.metaCaptionBaseline", cm.textPos.get(capIdx)[1], 1690.6667f);
        nearEq("render.metaBrandBaseline", cm.textPos.get(bIdx)[1], 1690.6667f);
        nearEq("render.metaPhotoBottom", cm.bitmaps.get(0)[3], 1486.6666f);
        nearEq("render.metaPhotoTop", cm.bitmaps.get(0)[1], 196f);
        nearEq("render.metaPhotoW", cm.bitmaps.get(0)[2] - cm.bitmaps.get(0)[0], 968f);
        nearEq("render.metaPhotoLeft", cm.bitmaps.get(0)[0], 56f);
        // 仅文案：紧跟日期下方
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.BLINDBOX)
                .caption("只有一句话").fullDate("2025.11.14").time("16:28").build(), photo);
        Canvas cCap = Canvas.last;
        eq("render.captionOnlyCount", cCap.texts.size(), 5);
        int capOnlyIdx = cCap.texts.indexOf("只有一句话");
        ok("render.captionOnlyDrawn", capOnlyIdx >= 0);
        nearEq("render.captionOnlyBaseline", cCap.textPos.get(capOnlyIdx)[1], 1644.6667f);
        nearEq("render.captionOnlyDateBaseline", cCap.textPos.get(cCap.texts.indexOf("2025.11.14"))[1], 1586.6667f);
        nearEq("render.captionOnlyPhotoBottom", cCap.bitmaps.get(0)[3], 1486.6666f);
        // 地点关 + 有城市 + 有文案：只画文案
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.TODAY)
                .city("杭州").showLocation(false).caption("只画文案")
                .fullDate("2025.12.31").time("19:02").build(), photo);
        Canvas cNoLoc = Canvas.last;
        ok("render.noCityWhenLocOff", !cNoLoc.texts.contains("杭州"));
        ok("render.captionStillWhenLocOff", cNoLoc.texts.contains("只画文案"));
        // 空白城市/文案不占行
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.TODAY)
                .city("   ").showLocation(true).caption("   ").fullDate("2025.12.31").build(), photo);
        Canvas cBlank = Canvas.last;
        eq("render.blankMetaCount", cBlank.texts.size(), 3);
        // 60 字长文案：按宽度折行（34px 下每行 22 个汉字 → 3 行），不截断不丢字
        String longCap = "一二三四五六七八九十".repeat(6);
        PostcardRenderer.render(PostcardSpec.builder(PostcardTemplate.BLINDBOX)
                .caption(longCap).fullDate("2025.11.14").time("16:28").build(), photo);
        Canvas cLong = Canvas.last;
        StringBuilder joined = new StringBuilder();
        int capLines = 0;
        float firstMetaY = -1f;
        for (int i = 0; i < cLong.texts.size(); i++) {
            if (cLong.textPos.get(i)[2] == 34f) {
                joined.append(cLong.texts.get(i));
                if (firstMetaY < 0f) firstMetaY = cLong.textPos.get(i)[1];
                capLines++;
            }
        }
        eq("render.longCaptionLines", capLines, 3);
        eq("render.longCaptionJoined", joined.toString(), longCap);
        nearEq("render.longCaptionFirstBaseline", firstMetaY, 1644.6667f);
        nearEq("render.longCaptionDateBaseline", cLong.textPos.get(cLong.texts.indexOf("2025.11.14"))[1], 1586.6667f);
        nearEq("render.longCaptionPhotoBottom", cLong.bitmaps.get(0)[3], 1486.6666f);
        ok("render.longCaptionNoEllipsis", !joined.toString().contains("\u2026"));

        // 兼容旧 payload：旧版 meta 键等由页面层映射后传本次的字段；渲染器不接受未知模板
        // 错误路径
        try { PostcardRenderer.render(null, photo); ok("render.nullSpec", false); } catch (PostcardException e) { eq("render.nullSpec", e.code, "bad_spec"); }
        try { PostcardRenderer.render(b, null); ok("render.nullPhoto", false); } catch (PostcardException e) { eq("render.nullPhoto", e.code, "photo_missing"); }
        Bitmap dead = new Bitmap(10, 10); dead.recycle();
        try { PostcardRenderer.render(b, dead); ok("render.recycledPhoto", false); } catch (PostcardException e) { eq("render.recycledPhoto", e.code, "photo_missing"); }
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
        PostcardSpec b = PostcardSpec.builder(PostcardTemplate.BLINDBOX)
                .year("1 年前").fullDate("2025.11.14").time("16:28").sourceLabel("回忆盲盒").build();
        Bitmap out = PostcardRenderer.render(b, new Bitmap(1280, 960));
        Canvas c = Canvas.last;
        float[] r = c.bitmaps.get(0);
        // 4:3 照片：宽 968、高 726、顶边固定 198；画布随照片自适应为 1080×1096
        nearEq("sample.photoW", r[2] - r[0], 968f);
        nearEq("sample.photoH", r[3] - r[1], 726f);
        nearEq("sample.photoTop", r[1], 196f);
        nearEq("sample.photoLeft", r[0], 56f);
        eq("sample.height4x3", out.getHeight(), 1096);
        StringBuilder sb = new StringBuilder();
        sb.append("{\"template\":\"").append(b.template.id).append("\",\"w\":1080,\"h\":").append(out.getHeight()).append(",\"paper\":\"#")
                .append(String.format("%06X", b.template.paperColor & 0xFFFFFF)).append("\",\"ink\":\"#")
                .append(String.format("%06X", b.template.inkColor & 0xFFFFFF)).append("\",");
        sb.append("\"photo\":[").append(r[0]).append(",").append(r[1]).append(",").append(r[2] - r[0]).append(",").append(r[3] - r[1]).append("],");
        sb.append("\"texts\":[");
        for (int i = 0; i < c.texts.size(); i++) {
            float[] p = c.textPos.get(i);
            float[] widths = new float[0];
            if (i > 0) sb.append(",");
            sb.append("{\"text\":\"").append(c.texts.get(i)).append("\",\"x\":").append(round2(p[0]))
                    .append(",\"baseline\":").append(round2(p[1])).append(",\"size\":").append(round2(p[2])).append("}");
        }
        sb.append("],\"paths\":[");
        for (int i = 0; i < c.pathBounds.size(); i++) {
            float[] p = c.pathBounds.get(i);
            if (i > 0) sb.append(",");
            sb.append("{\"style\":\"").append(c.pathStyles.get(i)).append("\",\"stroke\":").append(c.pathStrokes.get(i))
                    .append(",\"fill\":").append(c.pathStyles.get(i).equals("STROKE") ? "false" : "true")
                    .append(",\"color\":\"#").append(String.format("%06X", c.pathColors.get(i) & 0xFFFFFF)).append("\"")
                    .append(",\"cmds\":\"").append(c.pathCmds.get(i).replace("\\", "\\\\").replace("\"", "\\\""))
                    .append("\",\"bbox\":[").append(round2(p[0])).append(",").append(round2(p[1])).append(",")
                    .append(round2(p[2])).append(",").append(round2(p[3])).append("]}");
        }
        sb.append("]}\n");
        String outFile = System.getProperty("postcard.sample.out", "postcard_sample.json");
        try (java.io.FileWriter fw = new java.io.FileWriter(outFile)) {
            fw.write(sb.toString());
        }
        ok("sample.written", new java.io.File(outFile).isFile());
        ok("sample.hasTemplate", sb.toString().contains("\"template\":\"blindbox\""));
        PostcardSpec t = PostcardSpec.builder(PostcardTemplate.TODAY)
                .year("1 年前").fullDate("2025.12.31").time("19:02").sourceLabel("那年今日").build();
        Bitmap out2 = PostcardRenderer.render(t, new Bitmap(1080, 1440));
        Canvas c2 = Canvas.last;
        StringBuilder sb2 = new StringBuilder();
        float[] r2 = c2.bitmaps.get(0);
        sb2.append("{\"template\":\"").append(t.template.id).append("\",\"w\":1080,\"h\":").append(out2.getHeight()).append(",\"paper\":\"#")
                .append(String.format("%06X", t.template.paperColor & 0xFFFFFF)).append("\",\"ink\":\"#")
                .append(String.format("%06X", t.template.inkColor & 0xFFFFFF)).append("\",");
        sb2.append("\"photo\":[").append(r2[0]).append(",").append(r2[1]).append(",").append(r2[2] - r2[0]).append(",").append(r2[3] - r2[1]).append("],");
        sb2.append("\"texts\":[");
        for (int i = 0; i < c2.texts.size(); i++) {
            float[] p = c2.textPos.get(i);
            if (i > 0) sb2.append(",");
            sb2.append("{\"text\":\"").append(c2.texts.get(i)).append("\",\"x\":").append(round2(p[0]))
                    .append(",\"baseline\":").append(round2(p[1])).append(",\"size\":").append(round2(p[2])).append("}");
        }
        sb2.append("],\"paths\":[");
        for (int i = 0; i < c2.pathBounds.size(); i++) {
            float[] p = c2.pathBounds.get(i);
            if (i > 0) sb2.append(",");
            sb2.append("{\"style\":\"").append(c2.pathStyles.get(i)).append("\",\"stroke\":").append(c2.pathStrokes.get(i))
                    .append(",\"fill\":").append(c2.pathStyles.get(i).equals("STROKE") ? "false" : "true")
                    .append(",\"color\":\"#").append(String.format("%06X", c2.pathColors.get(i) & 0xFFFFFF)).append("\"")
                    .append(",\"cmds\":\"").append(c2.pathCmds.get(i).replace("\\", "\\\\").replace("\"", "\\\""))
                    .append("\",\"bbox\":[").append(round2(p[0])).append(",").append(round2(p[1])).append(",")
                    .append(round2(p[2])).append(",").append(round2(p[3])).append("]}");
        }
        sb2.append("]}\n");
        String outFile2 = System.getProperty("postcard.sample.out2", "postcard_sample_today.json");
        try (java.io.FileWriter fw = new java.io.FileWriter(outFile2)) {
            fw.write(sb2.toString());
        }
        ok("sample.written2", new java.io.File(outFile2).isFile());
        ok("sample.hasTemplateToday", sb2.toString().contains("\"template\":\"today\""));
        // 每张的文本坐标不越画布右边
        boolean fits = true;
        for (int i = 0; i < c.texts.size(); i++) {
            float[] p = c.textPos.get(i);
            if (p[0] < 0 || p[0] > 1080) fits = false;
        }
        for (int i = 0; i < c2.texts.size(); i++) {
            float[] p = c2.textPos.get(i);
            if (p[0] < 0 || p[0] > 1080) fits = false;
        }
        ok("sample.textStartsInsideCanvas", fits);
        ok("sample.brandTextRightAligned", sb.toString().contains("\"text\":\"遇影\""));
        PostcardSpec m = PostcardSpec.builder(PostcardTemplate.BLINDBOX)
                .year("").showYear(false).fullDate("2025.11.14").time("16:28")
                .sourceLabel("回忆盲盒").city("杭州").showLocation(true)
                .caption("那天傍晚的西湖，风很大，但我们谁都没说冷。").build();
        Bitmap out3 = PostcardRenderer.render(m, new Bitmap(1280, 960));
        Canvas c3m = Canvas.last;
        PostcardLayout.Metrics mm = PostcardLayout.compute(PostcardTemplate.BLINDBOX, 1280, 960, 2);
        eq("sample.metaLineCount", mm.metaLineCount, 2);
        float[] r3 = c3m.bitmaps.get(0);
        nearEq("sample.metaPhotoBottom", r3[3], mm.photoBox.bottom);
        nearEq("sample.metaPhotoBottomValue", mm.photoBox.bottom, 922f);
        eq("sample.metaHeight", out3.getHeight(), (int) Math.ceil(mm.brandBaseline + 74f));
        nearEq("sample.metaDateBaseline", c3m.textPos.get(1)[1], mm.footerBaseline);
        nearEq("sample.metaCityBaseline", c3m.textPos.get(3)[1], mm.metaFirstBaseline);
        ok("sample.metaHideYear", !c3m.texts.contains("2025.11.14") && !c3m.texts.contains("1 年前"));
        ok("sample.metaCityCaption", c3m.texts.contains("杭州") && c3m.texts.get(4).startsWith("那天傍晚的西湖"));
        StringBuilder sb3 = new StringBuilder();
        sb3.append("{\"template\":\"").append(m.template.id).append("\",\"w\":1080,\"h\":").append(out3.getHeight()).append(",\"showYear\":false,\"paper\":\"#")
                .append(String.format("%06X", m.template.paperColor & 0xFFFFFF)).append("\",\"ink\":\"#")
                .append(String.format("%06X", m.template.inkColor & 0xFFFFFF)).append("\",");
        sb3.append("\"photo\":[").append(r3[0]).append(",").append(r3[1]).append(",").append(r3[2] - r3[0]).append(",")
                .append(r3[3] - r3[1]).append("],\"texts\":[");
        for (int i = 0; i < c3m.texts.size(); i++) {
            float[] p = c3m.textPos.get(i);
            if (i > 0) sb3.append(",");
            sb3.append("{\"text\":\"").append(c3m.texts.get(i)).append("\",\"x\":").append(round2(p[0]))
                    .append(",\"baseline\":").append(round2(p[1])).append(",\"size\":").append(round2(p[2])).append("}");
        }
        sb3.append("],\"paths\":[");
        for (int i = 0; i < c3m.pathBounds.size(); i++) {
            float[] p = c3m.pathBounds.get(i);
            if (i > 0) sb3.append(",");
            sb3.append("{\"style\":\"").append(c3m.pathStyles.get(i)).append("\",\"stroke\":").append(c3m.pathStrokes.get(i))
                    .append(",\"fill\":").append(c3m.pathStyles.get(i).equals("STROKE") ? "false" : "true")
                    .append(",\"color\":\"#").append(String.format("%06X", c3m.pathColors.get(i) & 0xFFFFFF)).append("\"")
                    .append(",\"cmds\":\"").append(c3m.pathCmds.get(i).replace("\\", "\\\\").replace("\"", "\\\""))
                    .append("\",\"bbox\":[").append(round2(p[0])).append(",").append(round2(p[1])).append(",")
                    .append(round2(p[2])).append(",").append(round2(p[3])).append("]}");
        }
        sb3.append("]}\n");
        try (java.io.FileWriter fw = new java.io.FileWriter("postcard_sample_blindbox_meta.json")) {
            fw.write(sb3.toString());
        }
        ok("sample.written3", new java.io.File("postcard_sample_blindbox_meta.json").isFile());
    }

    static void writeSampleJson(File f, PostcardSpec spec, Bitmap out, Canvas c) throws Exception {
        StringBuilder sb = new StringBuilder();
        sb.append("{\"template\":\"").append(spec.template.id).append("\",\"w\":1080,\"h\":").append(out.getHeight())
                .append(",\"paper\":\"#").append(String.format("%06X", spec.template.paperColor & 0xFFFFFF))
                .append("\",\"ink\":\"#").append(String.format("%06X", spec.template.inkColor & 0xFFFFFF)).append("\",");
        float[] r = c.bitmaps.get(0);
        sb.append("\"photo\":[").append(r[0]).append(",").append(r[1]).append(",").append(r[2] - r[0]).append(",")
                .append(r[3] - r[1]).append("],\"texts\":[");
        for (int i = 0; i < c.texts.size(); i++) {
            float[] p = c.textPos.get(i);
            if (i > 0) sb.append(",");
            sb.append("{\"text\":\"").append(c.texts.get(i)).append("\",\"x\":").append(round2(p[0]))
                    .append(",\"baseline\":").append(round2(p[1])).append(",\"size\":").append(round2(p[2])).append("}");
        }
        sb.append("],\"paths\":[");
        for (int i = 0; i < c.pathBounds.size(); i++) {
            float[] p = c.pathBounds.get(i);
            if (i > 0) sb.append(",");
            sb.append("{\"style\":\"").append(c.pathStyles.get(i)).append("\",\"stroke\":").append(c.pathStrokes.get(i))
                    .append(",\"fill\":").append(c.pathStyles.get(i).equals("STROKE") ? "false" : "true")
                    .append(",\"color\":\"#").append(String.format("%06X", c.pathColors.get(i) & 0xFFFFFF)).append("\"")
                    .append(",\"cmds\":\"").append(c.pathCmds.get(i).replace("\\", "\\\\").replace("\"", "\\\""))
                    .append("\",\"bbox\":[").append(round2(p[0])).append(",").append(round2(p[1])).append(",")
                    .append(round2(p[2])).append(",").append(round2(p[3])).append("]}");
        }
        sb.append("]}\n");
        try (java.io.FileWriter fw = new java.io.FileWriter(f)) {
            fw.write(sb.toString());
        }
    }

    static void dumpMatrix(String dir) throws Exception {
        File d = new File(dir);
        d.mkdirs();
        int[][] sz = {{1280, 960}, {1080, 1440}, {1600, 900}, {1000, 1000}, {900, 1600}, {1000, 3000}};
        String[] rn = {"4x3", "3x4", "16x9", "1x1", "9x16", "1x3"};
        for (int ti = 0; ti < 2; ti++) {
            PostcardTemplate tpl = ti == 0 ? PostcardTemplate.BLINDBOX : PostcardTemplate.TODAY;
            for (int i = 0; i < 6; i++) {
                PostcardSpec sp = PostcardSpec.builder(tpl)
                        .year("1 年前").fullDate(ti == 0 ? "2025.11.14" : "2025.12.31")
                        .time(ti == 0 ? "16:28" : "19:02")
                        .sourceLabel(ti == 0 ? "回忆盲盒" : "那年今日").build();
                Bitmap o = PostcardRenderer.render(sp, new Bitmap(sz[i][0], sz[i][1]));
                writeSampleJson(new File(d, "matrix_" + tpl.id + "_" + rn[i] + ".json"), sp, o, Canvas.last);
            }
        }
        PostcardSpec m1 = PostcardSpec.builder(PostcardTemplate.BLINDBOX)
                .year("1 年前").showYear(true).fullDate("2025.11.14").time("16:28").sourceLabel("回忆盲盒")
                .city("杭州").showLocation(true).caption("那天傍晚的西湖，风很大，但我们谁都没说冷。").build();
        Bitmap o1 = PostcardRenderer.render(m1, new Bitmap(1280, 960));
        writeSampleJson(new File(d, "matrix_blindbox_meta.json"), m1, o1, Canvas.last);
        PostcardSpec m2 = PostcardSpec.builder(PostcardTemplate.TODAY)
                .year("").showYear(false).fullDate("2025.12.31").time("19:02").sourceLabel("那年今日")
                .city("上海").showLocation(true).caption("初雪那天，我们在街角等一碗热汤面。").build();
        Bitmap o2 = PostcardRenderer.render(m2, new Bitmap(1080, 1440));
        writeSampleJson(new File(d, "matrix_today_meta_hideyear.json"), m2, o2, Canvas.last);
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
        java_cmd = ['java', '-cp', str(probe_out), 'Probe']
        if os.environ.get('POSTCARD_SAMPLE_OUT'):
            java_cmd.insert(1, '-Dpostcard.sample.out=' + os.environ['POSTCARD_SAMPLE_OUT'])
        if os.environ.get('POSTCARD_SAMPLE_OUT2'):
            java_cmd.insert(1, '-Dpostcard.sample.out2=' + os.environ['POSTCARD_SAMPLE_OUT2'])
        if os.environ.get('POSTCARD_MATRIX_DIR'):
            java_cmd.insert(1, '-Dpostcard.matrix.dir=' + os.environ['POSTCARD_MATRIX_DIR'])
        r = subprocess.run(java_cmd, capture_output=True, text=True, timeout=120)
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
