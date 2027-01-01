package com.self.albumclean.postcard;

/**
 * 明信片版式几何（纯 Java，无 Android 依赖，可离线单测）。
 *
 * 方案 A（自适应画布，v3.32 起）：
 * - 画布宽固定 1080，高度随照片比例与附加行数变化（不再固定 3:4）；
 * - 页首：线图标（模板固定）+ 标题（衬线粗 74px）+ 右上「N 年前」（44px 右对齐）；
 * - 照片区：宽固定 968（x=56..1024），高 = 968 × 照片高/宽，限制在 16:9（544.5）与 9:16（1720.8889）之间；
 *   比例在范围内时整图显示不裁剪；超宽/超长图按中心裁剪覆盖（cover），不留白、不拉伸；
 * - 页脚：照片底边下方 100px 处绘制「YYYY.MM.DD  HH:MM」与右下「遇影」+ 叠片标记，同一基线；
 * - 页脚附加行（地点 / 一句话文案，0~4 行）：排在日期时间下方，字号 34、行高 46、左对齐 x=56，
 *   最大宽 778（给右下品牌让位）；日期与第一行附加行间距 58；画布底边 = 最后一个文字基线 + 74。
 */
public final class PostcardLayout {
    public static final int WIDTH = 1080;

    public static final float MARGIN_LEFT = 56f;
    public static final float MARGIN_RIGHT = 1024f;
    public static final float CONTENT_WIDTH = MARGIN_RIGHT - MARGIN_LEFT;

    public static final float PHOTO_TOP = 196f;
    /** 照片区最小高度：16:9（超宽图按中心裁剪）。 */
    public static final float MIN_PHOTO_HEIGHT = CONTENT_WIDTH * 9f / 16f;
    /** 照片区最大高度：9:16（约 1720.8889；超出 9:16 的超长竖图按中心裁剪）。 */
    public static final float MAX_PHOTO_HEIGHT = CONTENT_WIDTH * 16f / 9f;

    /** 照片区底边到日期基线的间距。 */
    public static final float PHOTO_FOOTER_GAP = 100f;
    /** 最后一个文字基线到画布底边的留白。 */
    public static final float BOTTOM_PADDING = 74f;

    public static final float TITLE_SIZE = 74f;
    public static final float RELATIVE_SIZE = 44f;
    public static final float RELATIVE_RIGHT = 1018f;

    public static final float DATE_SIZE = 72f;
    public static final float TIME_SIZE = 46f;
    public static final float DATE_MAX_WIDTH = 600f;
    public static final float TIME_MAX_WIDTH = 180f;
    public static final float TIME_GAP = 48f;

    public static final float META_SIZE = 34f;
    public static final float META_LINE_HEIGHT = 46f;
    /** 日期基线与第一行附加文字基线的间距。 */
    public static final float DATE_TO_META_GAP = 58f;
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
        /** 照片区（= photoRect，宽 968 固定）。 */
        public final Box photoBox;
        /** 照片目标矩形（与 photoBox 相同，cover 裁剪时拉伸由源矩形承担）。 */
        public final Box photoRect;
        /** 源位图裁剪区域（像素坐标，已按目标比例居中；比例在范围内时为整图）。 */
        public final Box photoSource;
        public final int canvasWidth;
        public final int canvasHeight;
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
        /** 日期/时间所在行的基线。 */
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

        Metrics(Box iconBox, Box photoBox, Box photoRect, Box photoSource,
                int canvasWidth, int canvasHeight,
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
            this.photoSource = photoSource;
            this.canvasWidth = canvasWidth;
            this.canvasHeight = canvasHeight;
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
     *
     * @param metaLines 日期下方要画的附加行数（0~META_MAX_LINES）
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

        float rawHeight = CONTENT_WIDTH * (photoHeight / photoWidth);
        float photoH = Math.max(MIN_PHOTO_HEIGHT, Math.min(MAX_PHOTO_HEIGHT, rawHeight));
        float photoBottom = PHOTO_TOP + photoH;
        Box photoBox = new Box(MARGIN_LEFT, PHOTO_TOP, MARGIN_RIGHT, photoBottom);

        // 源裁剪区域：cover 居中；比例在 [9:16, 16:9] 内时整图不裁
        float boxAspect = CONTENT_WIDTH / photoH;
        float photoAspect = photoWidth / photoHeight;
        float srcW, srcH, srcLeft, srcTop;
        if (photoAspect > boxAspect) {
            srcH = photoHeight;
            srcW = photoHeight * boxAspect;
            srcLeft = (photoWidth - srcW) / 2f;
            srcTop = 0f;
        } else if (photoAspect < boxAspect) {
            srcW = photoWidth;
            srcH = photoWidth / boxAspect;
            srcLeft = 0f;
            srcTop = (photoHeight - srcH) / 2f;
        } else {
            srcW = photoWidth;
            srcH = photoHeight;
            srcLeft = 0f;
            srcTop = 0f;
        }
        Box photoSource = new Box(srcLeft, srcTop, srcLeft + srcW, srcTop + srcH);

        float dateBaseline = photoBottom + PHOTO_FOOTER_GAP;
        float metaFirstBaseline = lines == 0 ? 0f : dateBaseline + DATE_TO_META_GAP;
        float brandBaseline = lines == 0
                ? dateBaseline
                : metaFirstBaseline + (lines - 1) * META_LINE_HEIGHT;
        int canvasHeight = (int) Math.ceil(brandBaseline + BOTTOM_PADDING);

        return new Metrics(iconBox, photoBox, photoBox, photoSource,
                WIDTH, canvasHeight,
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
