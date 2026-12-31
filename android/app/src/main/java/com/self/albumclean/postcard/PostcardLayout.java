package com.self.albumclean.postcard;

/**
 * 拾光模板的几何布局（纯 Java，无 Android 依赖，可离线单测）。
 *
 * 画布固定 1080×1440（3:4）：
 * - 米白相纸铺满画布，四周一条细边框；
 * - 照片在照片框内等比 contain 居中，横图/全景的留白用相纸底色；
 * - 照片框下方依次是一行手记与一行小号日期/来源。
 */
public final class PostcardLayout {
    public static final int WIDTH = 1080;
    public static final int HEIGHT = 1440;

    public static final float BORDER_INSET = 24f;
    public static final float BORDER_STROKE = 2f;

    public static final float CONTENT_LEFT = 72f;
    public static final float CONTENT_RIGHT = 1008f;
    public static final float PHOTO_TOP = 72f;
    public static final float PHOTO_BOTTOM = 1100f;

    public static final float CAPTION_SIZE = 46f;
    public static final float CAPTION_BASELINE = 1210f;
    public static final float META_SIZE = 30f;
    public static final float META_BASELINE = 1310f;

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
        public final Box border;
        public final Box photoBox;
        public final Box photoRect;
        public final float textLeft;
        public final float textRight;
        public final float captionBaseline;
        public final float captionSize;
        public final float metaBaseline;
        public final float metaSize;

        Metrics(Box border, Box photoBox, Box photoRect,
                float textLeft, float textRight,
                float captionBaseline, float captionSize,
                float metaBaseline, float metaSize) {
            this.border = border;
            this.photoBox = photoBox;
            this.photoRect = photoRect;
            this.textLeft = textLeft;
            this.textRight = textRight;
            this.captionBaseline = captionBaseline;
            this.captionSize = captionSize;
            this.metaBaseline = metaBaseline;
            this.metaSize = metaSize;
        }
    }

    /**
     * 计算照片（已按 EXIF 方向校正后的像素宽高）在画布上的布局。
     * 照片比例保持不变，在照片框内居中，不裁剪。
     */
    public static Metrics compute(PostcardTemplate template, float photoWidth, float photoHeight) {
        if (template == null) throw new IllegalArgumentException("template");
        if (!(photoWidth > 0f) || !(photoHeight > 0f)) {
            throw new IllegalArgumentException("photo size");
        }
        Box border = new Box(BORDER_INSET, BORDER_INSET, WIDTH - BORDER_INSET, HEIGHT - BORDER_INSET);
        Box photoBox = new Box(CONTENT_LEFT, PHOTO_TOP, CONTENT_RIGHT, PHOTO_BOTTOM);
        float scale = Math.min(photoBox.width() / photoWidth, photoBox.height() / photoHeight);
        float w = photoWidth * scale;
        float h = photoHeight * scale;
        float left = photoBox.left + (photoBox.width() - w) / 2f;
        float top = photoBox.top + (photoBox.height() - h) / 2f;
        Box photoRect = new Box(left, top, left + w, top + h);
        return new Metrics(border, photoBox, photoRect,
                CONTENT_LEFT, CONTENT_RIGHT,
                CAPTION_BASELINE, CAPTION_SIZE,
                META_BASELINE, META_SIZE);
    }
}
