package com.self.albumclean.postcard;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * 一次明信片生成请求（v3.31 分享样式改版；校验后不可变）。
 *
 * 卡面内容（按示例）：
 * - 页首标题由模板给出（回忆盲盒 / 那年今日），不可自定义；
 * - 右上「N 年前」= year（相对年份标签），由 showYear 控制；隐藏年份时一并隐藏；
 * - 页脚左「YYYY.MM.DD  HH:MM」= fullDate + time；showYear=false 时隐藏年份，只留「MM.DD」与时间；
 * - 日期时间下方依次：地点（showLocation=true 且 city 非空）→ 一句话文案（caption 非空）；
 * - 右下「遇影」+ 叠片标记为固定品牌元素。
 *
 * 隐私与兼容：
 * - sourceLabel 只接受「那年今日」「回忆盲盒」，非空时必须与模板一致，杜绝相簿名/路径混入；
 * - caption / city 仍做长度校验（不静默截断），超限报 text_too_long；
 * - 不读取任何 EXIF/GPS/位置：能上卡面的只有调用方显式传入的 city 文本。
 */
public final class PostcardSpec {
    public static final int MAX_YEAR_CHARS = 8;
    public static final int MAX_DATE_CHARS = 20;
    public static final int MAX_TIME_CHARS = 5;
    // 兼容字段上限（本轮不渲染但仍校验）
    public static final int MAX_CAPTION_CHARS = 60;
    public static final int MAX_CITY_CHARS = 20;

    private static final Set<String> ALLOWED_SOURCES = Collections.unmodifiableSet(
            new HashSet<>(Arrays.asList("那年今日", "回忆盲盒")));

    public final PostcardTemplate template;
    /** 右上相对年份标签（如「1 年前」）；showYear=false 时不显示。 */
    public final String year;
    public final boolean showYear;
    /** 页脚左侧日期（如「2025.11.14」）。 */
    public final String fullDate;
    /** 页脚时间（规范化后恒为「HH:mm」或空串）。 */
    public final String time;
    /** 来源标签；非空时必与模板一致。 */
    public final String sourceLabel;
    /** 手写文案（最多 60 个码点；非空时排在日期下方）。 */
    public final String caption;
    public final String city;
    public final boolean showLocation;

    private PostcardSpec(Builder b) throws PostcardException {
        if (b.template == null || PostcardTemplate.fromId(b.template.id) != b.template) {
            throw new PostcardException("bad_template", "不支持的明信片模板");
        }
        this.template = b.template;
        this.caption = limit(clean(b.caption), MAX_CAPTION_CHARS);
        this.year = limit(clean(b.year), MAX_YEAR_CHARS);
        this.fullDate = limit(clean(b.fullDate), MAX_DATE_CHARS);
        this.time = normalizeTime(clean(b.time));
        this.city = limit(clean(b.city), MAX_CITY_CHARS);
        String src = clean(b.sourceLabel);
        if (!src.isEmpty()) {
            if (!ALLOWED_SOURCES.contains(src)) {
                throw new PostcardException("bad_source", "来源标签只能是「那年今日」或「回忆盲盒」");
            }
            if (!src.equals(b.template.displayName)) {
                throw new PostcardException("bad_source", "来源标签与明信片样式不一致");
            }
        }
        this.sourceLabel = src;
        this.showYear = b.showYear;
        this.showLocation = b.showLocation;
    }

    public static Builder builder(PostcardTemplate template) {
        return new Builder(template);
    }

    /** 页首标题：由模板固定给出。 */
    public String title() {
        return template.displayName;
    }

    /**
     * 右上相对年份标签：
     * - showYear=false 返回空串；
     * - year 为空、"0"、"今年"、"0 年前" 时返回空串（盲盒同年往日不画标签）；
     * - year 为纯数字（如 "1"）时输出「1 年前」；其它文本原样绘制。
     */
    public String relativeYearLabel() {
        if (!showYear) return "";
        if (year.isEmpty() || "0".equals(year) || "今年".equals(year)
                || "0 年前".equals(year) || "0年前".equals(year)) {
            return "";
        }
        boolean digits = true;
        for (int i = 0; i < year.length(); i++) {
            char c = year.charAt(i);
            if (c < '0' || c > '9') { digits = false; break; }
        }
        if (digits) {
            return Integer.parseInt(year) > 0 ? year + " 年前" : "";
        }
        return year;
    }

    /**
     * 页脚左侧日期：showYear=true 用 fullDate（如「2025.11.14」）；
     * showYear=false 去掉前导「YYYY.」只留「MM.DD」（如「11.14」），无年份前缀时原样返回。
     */
    public String footerDate() {
        String d = fullDate;
        if (!showYear && d.length() > 5 && d.charAt(4) == '.') {
            boolean yearDigits = true;
            for (int i = 0; i < 4; i++) {
                char c = d.charAt(i);
                if (c < '0' || c > '9') { yearDigits = false; break; }
            }
            if (yearDigits) return d.substring(5);
        }
        return d;
    }

    /** 规范化「HH:mm」：接受 H:mm 并补零，非法报 bad_time。 */
    private static String normalizeTime(String s) throws PostcardException {
        if (s.isEmpty()) return "";
        if (s.length() < 4 || s.length() > MAX_TIME_CHARS) {
            throw new PostcardException("bad_time", "时间格式应为 HH:mm");
        }
        int colon = s.indexOf(':');
        if (colon < 1 || colon != s.length() - 3) {
            throw new PostcardException("bad_time", "时间格式应为 HH:mm");
        }
        String hour = s.substring(0, colon);
        String minute = s.substring(colon + 1);
        if (hour.length() > 2 || minute.length() != 2) {
            throw new PostcardException("bad_time", "时间格式应为 HH:mm");
        }
        for (int i = 0; i < hour.length(); i++) {
            if (hour.charAt(i) < '0' || hour.charAt(i) > '9') {
                throw new PostcardException("bad_time", "时间格式应为 HH:mm");
            }
        }
        for (int i = 0; i < minute.length(); i++) {
            if (minute.charAt(i) < '0' || minute.charAt(i) > '9') {
                throw new PostcardException("bad_time", "时间格式应为 HH:mm");
            }
        }
        int h = Integer.parseInt(hour);
        int m = Integer.parseInt(minute);
        if (h > 23 || m > 59) {
            throw new PostcardException("bad_time", "时间格式应为 HH:mm");
        }
        return (h < 10 ? "0" : "") + h + ":" + minute;
    }

    private static String clean(String s) {
        if (s == null) return "";
        return s.replace('\u0000', ' ').trim();
    }

    private static String limit(String s, int maxCodePoints) throws PostcardException {
        if (s.codePointCount(0, s.length()) > maxCodePoints) {
            throw new PostcardException("text_too_long", "明信片文字过长");
        }
        return s;
    }

    public static final class Builder {
        private final PostcardTemplate template;
        private String caption = "";
        private String year = "";
        private boolean showYear = true;
        private String fullDate = "";
        private String time = "";
        private String sourceLabel = "";
        private String city = "";
        private boolean showLocation = false;

        private Builder(PostcardTemplate template) {
            this.template = template;
        }

        public Builder caption(String v) { this.caption = v; return this; }
        public Builder year(String v) { this.year = v; return this; }
        public Builder showYear(boolean v) { this.showYear = v; return this; }
        public Builder fullDate(String v) { this.fullDate = v; return this; }
        public Builder time(String v) { this.time = v; return this; }
        public Builder sourceLabel(String v) { this.sourceLabel = v; return this; }
        public Builder city(String v) { this.city = v; return this; }
        public Builder showLocation(boolean v) { this.showLocation = v; return this; }

        public PostcardSpec build() throws PostcardException {
            return new PostcardSpec(this);
        }
    }
}
