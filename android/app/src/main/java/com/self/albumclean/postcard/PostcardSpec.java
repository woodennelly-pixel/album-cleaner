package com.self.albumclean.postcard;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * 一次明信片生成请求（校验后不可变）。
 *
 * 隐私默认值：
 * - showYear 默认 true（可隐藏；隐藏时年份与完整日期都不显示）
 * - showLocation 默认 false（城市即使传入也不渲染）
 * - fullDate / sourceLabel 均为可选，由用户显式选择后才传入
 * sourceLabel 只接受「那年今日」「回忆盲盒」，杜绝相簿名、路径、原始文件名混入卡面。
 */
public final class PostcardSpec {
    public static final int MAX_CAPTION_CHARS = 60;
    public static final int MAX_YEAR_CHARS = 8;
    public static final int MAX_DATE_CHARS = 20;
    public static final int MAX_CITY_CHARS = 20;

    private static final Set<String> ALLOWED_SOURCES = Collections.unmodifiableSet(
            new HashSet<>(Arrays.asList("那年今日", "回忆盲盒")));

    public final PostcardTemplate template;
    public final String caption;
    public final String year;
    public final boolean showYear;
    public final String fullDate;
    public final String sourceLabel;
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
        this.city = limit(clean(b.city), MAX_CITY_CHARS);
        String src = clean(b.sourceLabel);
        if (!src.isEmpty() && !ALLOWED_SOURCES.contains(src)) {
            throw new PostcardException("bad_source", "来源标签只能是「那年今日」或「回忆盲盒」");
        }
        this.sourceLabel = src;
        this.showYear = b.showYear;
        this.showLocation = b.showLocation;
    }

    public static Builder builder(PostcardTemplate template) {
        return new Builder(template);
    }

    /** 卡片底部小字：日期（可隐藏）· 城市（仅开启地点且非空）· 来源（用户选择时）。 */
    public String metaLine() {
        StringBuilder sb = new StringBuilder();
        if (showYear) {
            String date = !fullDate.isEmpty() ? fullDate : year;
            if (!date.isEmpty()) sb.append(date);
        }
        if (showLocation && !city.isEmpty()) {
            if (sb.length() > 0) sb.append(" · ");
            sb.append(city);
        }
        if (!sourceLabel.isEmpty()) {
            if (sb.length() > 0) sb.append(" · ");
            sb.append(sourceLabel);
        }
        return sb.toString();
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
        public Builder sourceLabel(String v) { this.sourceLabel = v; return this; }
        public Builder city(String v) { this.city = v; return this; }
        public Builder showLocation(boolean v) { this.showLocation = v; return this; }

        public PostcardSpec build() throws PostcardException {
            return new PostcardSpec(this);
        }
    }
}
