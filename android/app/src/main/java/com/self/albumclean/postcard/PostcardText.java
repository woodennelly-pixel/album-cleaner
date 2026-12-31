package com.self.albumclean.postcard;

import java.util.ArrayList;
import java.util.List;

/**
 * 文字的适配与换行（纯 Java，无 Android 依赖）。
 *
 * - fit：日期/时间等单行文字放不下时按 code point 二分截断并补省略号（用于显示宽度保险）；
 * - wrap：地点/一句话文案按宽度折行，只按 code point 断行，不丢字、不补省略号、不拆代理对；
 *   文案的 60 字上限由 PostcardSpec 校验，超限直接拒绝，不静默截断。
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

    /**
     * 贪心按宽度折行：每行尽量多放 code point，单个 code point 超宽时独占一行，
     * 不丢字、不补省略号、不拆代理对。返回的行拼接后与原串完全一致。
     */
    public static List<String> wrap(String text, float maxWidth, Measure measure) {
        List<String> lines = new ArrayList<>();
        if (text == null || text.isEmpty()) return lines;
        if (measure == null || !(maxWidth > 0f)) {
            lines.add(text);
            return lines;
        }
        int total = text.codePointCount(0, text.length());
        int from = 0;
        while (from < total) {
            int to = from;
            String line = "";
            while (to < total) {
                int nextEnd = text.offsetByCodePoints(0, to + 1);
                String candidate = line + text.substring(text.offsetByCodePoints(0, to), nextEnd);
                if (!line.isEmpty() && measure.width(candidate) > maxWidth) break;
                line = candidate;
                to++;
            }
            lines.add(line);
            from = to;
        }
        return lines;
    }

    /** 取前 n 个 code point 的子串（不拆代理对）。 */
    public static String prefix(String text, int codePoints) {
        if (text == null || codePoints <= 0) return "";
        int count = text.codePointCount(0, text.length());
        if (codePoints >= count) return text;
        int end = text.offsetByCodePoints(0, codePoints);
        return text.substring(0, end);
    }

    /** 取 [fromCp, toCp) 之间的子串（不拆代理对）。 */
    public static String substring(String text, int fromCp, int toCp) {
        if (text == null || toCp <= fromCp || fromCp < 0) return "";
        int count = text.codePointCount(0, text.length());
        int from = Math.min(fromCp, count);
        int to = Math.min(toCp, count);
        if (to <= from) return "";
        int start = text.offsetByCodePoints(0, from);
        int end = text.offsetByCodePoints(0, to);
        return text.substring(start, end);
    }
}
