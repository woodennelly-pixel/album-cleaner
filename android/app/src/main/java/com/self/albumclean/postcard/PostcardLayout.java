package com.self.albumclean.postcard;

/**
 * 明信片版式几何（纯 Java，无 Android 依赖，可离线单测）。
 *
 * 画布固定 1080×1440（3:4），两套皮肤：
 * - 页首：线图标（模板固定）+ 标题（衬线 74px）+ 右上「N 年前」（44px 右对齐）；
 * - 中部照片区：默认 (56,198)-(1024,1268)，照片旋正后等比 contain 居中，余部同色纸底，不描边不模糊；
 * - 页脚：左侧「YYYY.MM.DD  HH:MM」，右下「遇影」+ 叠片标记，同一基线；
 * - 页脚附加行（地点 / 一句话文案，0~4 行）：排在日期时间下方，字号 34、行高 46、左对齐 x=56，
 *   最大宽 778（给右下品牌让位）。无附加行时照片区与页脚位置与示例稿完全一致；
 *   有附加行时页脚块整体底对齐 y=1400，日期与照片区随行数上移（照片区底 = min(1268, 日期基线 - 74)）。
 *
 * 任意比例（1:1/9:16/16:9/3:4/4:3/超长/超小）只改变照片在照片区内的矩形，其余元素位置由
 * 模板与附加行数固定。
 */
public final class PostcardLayout {
    public static final int WIDTH = 1080;
    public static final int HEIGHT = 1440;

    public static final float MARGIN_LEFT = 56f;
    public static final float MARGIN_RIGHT = 1024f;
    public static final float CONTENT_WIDTH = MARGIN_RIGHT - MARGIN_LEFT;

    public static final float PHOTO_TOP = 198f;
    public static final float PHOTO_BOTTOM = 1268f;

    public static final float TITLE_SIZE = 74f;
    public static final float RELATIVE_SIZE = 44f;
    public static final float RELATIVE_RIGHT = 1018f;

    public static final float DATE_SIZE = 72f;
    public static final float TIME_SIZE = 46f;
    public static final float DATE_MAX_WIDTH = 600f;
    public static final float TIME_MAX_WIDTH = 180f;
    public static final float TIME_GAP = 48f;
    /** 无附加行时的页脚基线（与示例稿一致）。 */
    public static final float FOOTER_BASELINE = 1366f;

    /** 有附加行时：最后一行附加文字的基线。 */
    public static final float META_BOTTOM_BASELINE = 1400f;
    public static final float META_SIZE = 34f;
    public static final float META_LINE_HEIGHT = 46f;
    /** 日期基线与第一行附加文字基线的间距。 */
    public static final float DATE_TO_META_GAP = 58f;
    /** 日期基线到照片区底边的间距（72px 日期字形的上沿 + 8px 留白）。 */
    public static final float PHOTO_FOOTER_GAP = 74f;
    /** 附加文字最大宽度：右端 834，给右下品牌图标（x≥856）留 22px。 */
    public static final float META_MAX_WIDTH = 778f;
    /** 预期最大附加行数（城市 1 行 + 60 字文案最多 3 行），仅用于文档与测试。 */
    public static final int META_MAX_LINES = 4;

    public static final float BRAND_SIZE = 46f;
    public static final float BRAND_RIGHT = 1024f;
    public static final float BRAND_ICON_GAP = 24f;
    public static final float BRAND_ICON_WIDTH = 52f;
    public static final float BRAND_ICON_HEIGHT = 37f;
    /** 叠片标记顶边到品牌文字基线的距离。 */
    public static final float BRAND_ICON_BASELINE_OFFSET = 38f;

    private PostcardLayout() {}

    /** 浮点矩形（左上右下）。 */
    public static final class Box {
        public final float left, top, right, bottom;

        public Box(float left, float top, float right, float bottom) {
            this.left = left;
            this.top = top;
            this.right = right;
            this.bottom = bottom;
        }

        public float width() { return right - left; }
        public float height() { return bottom - top; }
    }

    /** 一次布局的全部几何信息。 */
    public static final class Metrics {
        public final Box iconBox;
        public final Box photoBox;
        public final Box photoRect;
        public final float titleX;
        public final float titleBaseline;
        public final float titleSize;
        public final float relativeRight;
        public final float relativeBaseline;
        public final float relativeSize;
        public final float dateX;
        public final float dateSize;
        public final float timeSize;
        public final float timeGap;
        public final float dateMaxWidth;
        public final float timeMaxWidth;
        /** 日期/时间所在行的基线（无附加行时 1366，有附加行时上移）。 */
        public final float footerBaseline;
        public final float brandBaseline;
        public final float metaFirstBaseline;
        public final float metaSize;
        public final float metaLineHeight;
        public final float metaMaxWidth;
        public final int metaLineCount;
        public final float brandSize;
        public final float brandRight;
        public final float brandIconGap;
        public final float brandIconWidth;
        public final float brandIconHeight;
        public final float brandIconBaselineOffset;

        Metrics(Box iconBox, Box photoBox, Box photoRect,
                float titleX, float titleBaseline, float titleSize,
                float relativeRight, float relativeBaseline, float relativeSize,
                float dateX, float dateSize, float timeSize, float timeGap,
                float dateMaxWidth, float timeMaxWidth, float footerBaseline,
                float brandBaseline, float metaFirstBaseline, float metaSize,
                float metaLineHeight, float metaMaxWidth, int metaLineCount,
                float brandSize, float brandRight, float brandIconGap,
                float brandIconWidth, float brandIconHeight, float brandIconBaselineOffset) {
            this.iconBox = iconBox;
            this.photoBox = photoBox;
            this.photoRect = photoRect;
            this.titleX = titleX;
            this.titleBaseline = titleBaseline;
            this.titleSize = titleSize;
            this.relativeRight = relativeRight;
            this.relativeBaseline = relativeBaseline;
            this.relativeSize = relativeSize;
            this.dateX = dateX;
            this.dateSize = dateSize;
            this.timeSize = timeSize;
            this.timeGap = timeGap;
            this.dateMaxWidth = dateMaxWidth;
            this.timeMaxWidth = timeMaxWidth;
            this.footerBaseline = footerBaseline;
            this.brandBaseline = brandBaseline;
            this.metaFirstBaseline = metaFirstBaseline;
            this.metaSize = metaSize;
            this.metaLineHeight = metaLineHeight;
            this.metaMaxWidth = metaMaxWidth;
            this.metaLineCount = metaLineCount;
            this.brandSize = brandSize;
            this.brandRight = brandRight;
            this.brandIconGap = brandIconGap;
            this.brandIconWidth = brandIconWidth;
            this.brandIconHeight = brandIconHeight;
            this.brandIconBaselineOffset = brandIconBaselineOffset;
        }
    }

    /** 无附加行（地点/文案都不画）的布局。 */
    public static Metrics compute(PostcardTemplate template, float photoWidth, float photoHeight) {
        return compute(template, photoWidth, photoHeight, 0);
    }

    /**
     * 计算照片（已按 EXIF 方向校正后的像素宽高）在画布上的布局。
     * 照片比例保持不变，在照片框内居中，不裁剪。
     *
     * @param metaLines 日期下方要画的附加行数（0~META_MAX_LINES）；0 表示与示例稿完全一致
     */
    public static Metrics compute(PostcardTemplate template, float photoWidth, float photoHeight,
                                  int metaLines) {
        if (template == null) throw new IllegalArgumentException("template");
        if (!(photoWidth > 0f) || !(photoHeight > 0f)) {
            throw new IllegalArgumentException("photo size");
        }
        int lines = Math.max(0, metaLines);
        Box iconBox = new Box(template.iconLeft, template.iconTop,
                template.iconLeft + template.iconWidth, template.iconTop + template.iconHeight);

        float dateBaseline;
        float brandBaseline;
        float metaFirstBaseline;
        float photoBottom;
        if (lines == 0) {
            dateBaseline = FOOTER_BASELINE;
            brandBaseline = FOOTER_BASELINE;
            metaFirstBaseline = 0f;
            photoBottom = PHOTO_BOTTOM;
        } else {
            metaFirstBaseline = META_BOTTOM_BASELINE - (lines - 1) * META_LINE_HEIGHT;
            dateBaseline = metaFirstBaseline - DATE_TO_META_GAP;
            brandBaseline = META_BOTTOM_BASELINE;
            photoBottom = Math.min(PHOTO_BOTTOM, dateBaseline - PHOTO_FOOTER_GAP);
        }
        Box photoBox = new Box(MARGIN_LEFT, PHOTO_TOP, MARGIN_RIGHT, photoBottom);
        float scale = Math.min(photoBox.width() / photoWidth, photoBox.height() / photoHeight);
        float w = photoWidth * scale;
        float h = photoHeight * scale;
        float left = photoBox.left + (photoBox.width() - w) / 2f;
        float top = photoBox.top + (photoBox.height() - h) / 2f;
        Box photoRect = new Box(left, top, left + w, top + h);
        return new Metrics(iconBox, photoBox, photoRect,
                template.titleX, template.titleBaseline, TITLE_SIZE,
                RELATIVE_RIGHT, template.relativeBaseline, RELATIVE_SIZE,
                MARGIN_LEFT, DATE_SIZE, TIME_SIZE, TIME_GAP,
                DATE_MAX_WIDTH, TIME_MAX_WIDTH, dateBaseline,
                brandBaseline, metaFirstBaseline, META_SIZE,
                META_LINE_HEIGHT, META_MAX_WIDTH, lines,
                BRAND_SIZE, BRAND_RIGHT, BRAND_ICON_GAP,
                BRAND_ICON_WIDTH, BRAND_ICON_HEIGHT, BRAND_ICON_BASELINE_OFFSET);
    }
}
