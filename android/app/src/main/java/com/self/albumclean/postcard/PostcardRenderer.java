package com.self.albumclean.postcard;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;

import java.util.ArrayList;
import java.util.List;

/**
 * 明信片成图渲染（v3.32 分享样式二期：自适应画布 + 图层级）。
 *
 * 画布宽 1080、高随照片比例与附加行数变化（PostcardLayout）；纸底、页首线图标+标题+右上「N 年前」、
 * 照片区 cover 居中的照片（比例 9:16~16:9 内不裁剪）、页脚日期时间（showYear=false 只留月日且不画相对年份）、
 * 日期下方可选的地点与手写文案（各按宽度折行）、右下「遇影」叠片标记。
 * 字体层级参考例图：标题与品牌「遇影」用衬线粗体（FakeBold，保证各 ROM 上中文衬线一致加粗），
 * 日期/时间/相对年份/附加行用衬线常规；日期与时间启用等高数字（lnum）。
 * 不复制任何 EXIF/定位/路径/原文件名；不读原图文件流，只使用调用方已解码并校正方向的位图。
 * 调用方负责解码与回收输入位图，本类不回收入参。
 */
public final class PostcardRenderer {
    /** 固定品牌字，不接受用户输入。 */
    public static final String BRAND_TEXT = "遇影";

    private PostcardRenderer() {}

    /**
     * 渲染一张明信片。
     *
     * @param spec  已校验的明信片请求（模板、相对年份开关、日期时间等）
     * @param photo 已按 EXIF 方向校正的照片位图（只读，不会被回收）
     * @return 1080×自适应高度 ARGB_8888 新位图；失败抛 {@link PostcardException}
     */
    public static Bitmap render(PostcardSpec spec, Bitmap photo) throws PostcardException {
        if (spec == null || spec.template == null) {
            throw new PostcardException("bad_spec", "明信片参数无效");
        }
        if (photo == null || photo.isRecycled() || photo.getWidth() <= 0 || photo.getHeight() <= 0) {
            throw new PostcardException("photo_missing", "原照片不可用");
        }
        PostcardTemplate t = spec.template;

        // 日期下方的附加行：地点（showLocation=true 且 city 非空）→ 一句话（caption 非空）
        Paint metaPaint = textPaint(PostcardLayout.META_SIZE, t.inkColor, false);
        PostcardText.Measure metaMeasure = measureOf(metaPaint);
        List<String> metaLines = new ArrayList<>();
        if (spec.showLocation && !spec.city.isEmpty()) {
            metaLines.addAll(PostcardText.wrap(spec.city, PostcardLayout.META_MAX_WIDTH, metaMeasure));
        }
        if (!spec.caption.isEmpty()) {
            metaLines.addAll(PostcardText.wrap(spec.caption, PostcardLayout.META_MAX_WIDTH, metaMeasure));
        }
        int photoW = photo.getWidth();
        int photoH = photo.getHeight();
        PostcardLayout.Metrics m = PostcardLayout.compute(t, photoW, photoH, metaLines.size());

        Bitmap out;
        try {
            out = Bitmap.createBitmap(m.canvasWidth, m.canvasHeight, Bitmap.Config.ARGB_8888);
        } catch (OutOfMemoryError e) {
            throw new PostcardException("out_of_memory", "内存不足，成图失败");
        } catch (Throwable e) {
            throw new PostcardException("out_of_memory", "成图失败，请重试");
        }
        if (out == null) {
            throw new PostcardException("out_of_memory", "成图失败，请重试");
        }

        try {
            Canvas canvas = new Canvas(out);
            // 纸底（整张画布）
            canvas.drawColor(t.paperColor);

            // 照片：宽 968 铺满照片区；超出 9:16~16:9 的裁剪由源矩形承担，不拉伸不变形
            Paint photoPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            photoPaint.setStyle(Paint.Style.FILL);
            photoPaint.setFilterBitmap(true);
            Rect src = sourceRect(m.photoSource, photoW, photoH);
            canvas.drawBitmap(photo, src,
                    new RectF(m.photoRect.left, m.photoRect.top, m.photoRect.right, m.photoRect.bottom),
                    photoPaint);

            // 页首线图标 + 标题（模板固定，标题加粗）
            PostcardIcons.drawHeader(canvas, t);
            Paint titlePaint = textPaint(m.titleSize, t.inkColor, true);
            canvas.drawText(spec.title(), m.titleX, m.titleBaseline, titlePaint);

            // 右上相对年份标签（showYear=false 或为空则不绘制）
            String relative = spec.relativeYearLabel();
            if (!relative.isEmpty()) {
                Paint relPaint = textPaint(m.relativeSize, t.inkColor, false);
                relPaint.setFontFeatureSettings("lnum");
                float relW = relPaint.measureText(relative);
                canvas.drawText(relative, m.relativeRight - relW, m.relativeBaseline, relPaint);
            }

            // 页脚左：日期（showYear=true 为 YYYY.MM.DD；false 为 MM.DD），可选截断
            Paint datePaint = textPaint(m.dateSize, t.inkColor, false);
            datePaint.setFontFeatureSettings("lnum");
            String date = PostcardText.fit(spec.footerDate(), m.dateMaxWidth, measureOf(datePaint));
            float timeX = m.dateX;
            if (!date.isEmpty()) {
                canvas.drawText(date, m.dateX, m.footerBaseline, datePaint);
                timeX = m.dateX + datePaint.measureText(date) + m.timeGap;
            }

            // 页脚左：时间（HH:mm）
            if (!spec.time.isEmpty()) {
                Paint timePaint = textPaint(m.timeSize, t.inkColor, false);
                timePaint.setFontFeatureSettings("lnum");
                String tm = PostcardText.fit(spec.time, m.timeMaxWidth, measureOf(timePaint));
                if (!tm.isEmpty()) {
                    canvas.drawText(tm, timeX, m.footerBaseline, timePaint);
                }
            }

            // 日期下方：地点 → 一句话文案（按宽度折行，不截断）
            for (int i = 0; i < metaLines.size(); i++) {
                canvas.drawText(metaLines.get(i), m.dateX,
                        m.metaFirstBaseline + i * m.metaLineHeight, metaPaint);
            }

            // 页脚右：叠片标记 + 「遇影」（无附加行时与日期同基线，有附加行时与最后一行同基线）
            Paint brandPaint = textPaint(m.brandSize, t.inkColor, true);
            float brandW = brandPaint.measureText(BRAND_TEXT);
            float brandX = m.brandRight - brandW;
            canvas.drawText(BRAND_TEXT, brandX, m.brandBaseline, brandPaint);
            float iconX = brandX - m.brandIconGap - m.brandIconWidth;
            PostcardIcons.drawBrand(canvas, iconX, m.brandBaseline - m.brandIconBaselineOffset,
                    t.inkColor, t.paperColor);

            return out;
        } catch (Throwable e) {
            recycleQuietly(out);
            throw new PostcardException("render_failed", "成图失败，请重试");
        }
    }

    /** 源位图裁剪矩形；整图时返回 null（避免取整造成边缘损失）。 */
    private static Rect sourceRect(PostcardLayout.Box s, int photoW, int photoH) {
        int l = Math.round(s.left);
        int t = Math.round(s.top);
        int r = Math.round(s.right);
        int b = Math.round(s.bottom);
        if (l <= 0 && t <= 0 && r >= photoW && b >= photoH) return null;
        return new Rect(Math.max(0, l), Math.max(0, t), Math.min(photoW, r), Math.min(photoH, b));
    }

    private static Paint textPaint(float size, int color, boolean strong) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        p.setTextSize(size);
        p.setTypeface(Typeface.create("serif", Typeface.NORMAL));
        if (strong) p.setFakeBoldText(true);
        p.setSubpixelText(true);
        return p;
    }

    private static PostcardText.Measure measureOf(final Paint paint) {
        return new PostcardText.Measure() {
            @Override public float width(String text) {
                return paint.measureText(text);
            }
        };
    }

    private static void recycleQuietly(Bitmap bm) {
        try {
            if (bm != null) bm.recycle();
        } catch (Throwable ignored) {}
    }
}
