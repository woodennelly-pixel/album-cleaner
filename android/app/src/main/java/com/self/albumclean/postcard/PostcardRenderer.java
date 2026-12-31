package com.self.albumclean.postcard;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;

/**
 * 明信片成图渲染（拾光模板）。
 *
 * 在全新 1080×1440 ARGB_8888 画布上绘制像素：相纸底色、细边框、等比居中的照片、
 * 一行手记与一行日期/来源。不复制任何 EXIF/定位/路径/原文件名；不读原图文件流，
 * 只使用调用方已解码并校正方向的位图。调用方负责解码与回收输入位图，本类不回收入参。
 */
public final class PostcardRenderer {
    private PostcardRenderer() {}

    /**
     * 渲染一张明信片。
     *
     * @param spec  已校验的明信片请求（模板、文案、年份开关等）
     * @param photo 已按 EXIF 方向校正的照片位图（只读，不会被回收）
     * @return 1080×1440 ARGB_8888 新位图；失败抛 {@link PostcardException}
     */
    public static Bitmap render(PostcardSpec spec, Bitmap photo) throws PostcardException {
        if (spec == null || spec.template == null) {
            throw new PostcardException("bad_spec", "明信片参数无效");
        }
        if (photo == null || photo.isRecycled() || photo.getWidth() <= 0 || photo.getHeight() <= 0) {
            throw new PostcardException("photo_missing", "原照片不可用");
        }
        PostcardTemplate t = spec.template;
        PostcardLayout.Metrics m = PostcardLayout.compute(t, photo.getWidth(), photo.getHeight());

        Bitmap out;
        try {
            out = Bitmap.createBitmap(PostcardLayout.WIDTH, PostcardLayout.HEIGHT, Bitmap.Config.ARGB_8888);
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
            // 相纸底色
            canvas.drawColor(t.paperColor);

            // 细边框
            Paint frame = new Paint(Paint.ANTI_ALIAS_FLAG);
            frame.setStyle(Paint.Style.STROKE);
            frame.setStrokeWidth(PostcardLayout.BORDER_STROKE);
            frame.setColor(t.borderColor);
            canvas.drawRect(new RectF(m.border.left, m.border.top, m.border.right, m.border.bottom), frame);

            // 照片：等比居中，留白用相纸底色
            Paint photoPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            photoPaint.setStyle(Paint.Style.FILL);
            photoPaint.setFilterBitmap(true);
            canvas.drawBitmap(photo, null,
                    new RectF(m.photoRect.left, m.photoRect.top, m.photoRect.right, m.photoRect.bottom),
                    photoPaint);

            float maxWidth = m.textRight - m.textLeft;

            // 一行手记（可选）
            if (spec.caption != null && !spec.caption.isEmpty()) {
                Paint captionPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
                captionPaint.setColor(t.captionColor);
                captionPaint.setTextSize(m.captionSize);
                captionPaint.setTypeface(Typeface.create("serif", Typeface.NORMAL));
                captionPaint.setSubpixelText(true);
                final Paint measurePaint = captionPaint;
                String line = PostcardText.fit(spec.caption, maxWidth, new PostcardText.Measure() {
                    @Override public float width(String text) {
                        return measurePaint.measureText(text);
                    }
                });
                if (!line.isEmpty()) {
                    canvas.drawText(line, m.textLeft, m.captionBaseline, captionPaint);
                }
            }

            // 小号日期 / 可选城市 / 可选来源
            String meta = spec.metaLine();
            if (meta != null && !meta.isEmpty()) {
                Paint metaPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
                metaPaint.setColor(t.metaColor);
                metaPaint.setTextSize(m.metaSize);
                metaPaint.setSubpixelText(true);
                final Paint measurePaint = metaPaint;
                String line = PostcardText.fit(meta, maxWidth, new PostcardText.Measure() {
                    @Override public float width(String text) {
                        return measurePaint.measureText(text);
                    }
                });
                if (!line.isEmpty()) {
                    canvas.drawText(line, m.textLeft, m.metaBaseline, metaPaint);
                }
            }
            return out;
        } catch (Throwable e) {
            recycleQuietly(out);
            throw new PostcardException("render_failed", "成图失败，请重试");
        }
    }

    private static void recycleQuietly(Bitmap bm) {
        try {
            if (bm != null) bm.recycle();
        } catch (Throwable ignored) {}
    }
}
