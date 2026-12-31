package com.self.albumclean.postcard;

/**
 * 单行文字的适配（纯 Java，无 Android 依赖）。
 *
 * 手记只占一行：能放下原样绘制，放不下按 code point 二分截断并补省略号，
 * 不会把 emoji 的代理对劈开。
 */
public final class PostcardText {
    public static final String ELLIPSIS = "\u2026";

    /** 传入 Paint.measureText 一类宽度测量函数。 */
    public interface Measure {
        float width(String text);
    }

    private PostcardText() {}

    public static String fit(String text, float maxWidth, Measure measure) {
        if (text == null || text.isEmpty()) return "";
        if (measure == null || !(maxWidth > 0f)) return text;
        if (measure.width(text) <= maxWidth) return text;
        if (measure.width(ELLIPSIS) > maxWidth) return "";
        int total = text.codePointCount(0, text.length());
        int lo = 0;
        int hi = total;
        while (lo < hi) {
            int mid = (lo + hi + 1) >>> 1;
            String candidate = prefix(text, mid) + ELLIPSIS;
            if (measure.width(candidate) <= maxWidth) {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        return prefix(text, lo) + ELLIPSIS;
    }

    /** 取前 n 个 code point 的子串（不拆代理对）。 */
    public static String prefix(String text, int codePoints) {
        if (text == null || codePoints <= 0) return "";
        int count = text.codePointCount(0, text.length());
        if (codePoints >= count) return text;
        int end = text.offsetByCodePoints(0, codePoints);
        return text.substring(0, end);
    }
}
