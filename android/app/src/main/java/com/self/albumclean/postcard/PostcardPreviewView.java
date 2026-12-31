package com.self.albumclean.postcard;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.View;

/**
 * 明信片预览视图：只显示本次生成的成图缩小结果，不加载原图、不重绘另一套样式。
 * 位图由调用方持有并负责回收；setBitmap(null) 可清空预览。
 */
public final class PostcardPreviewView extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Bitmap bitmap;

    public PostcardPreviewView(Context context) {
        this(context, null);
    }

    public PostcardPreviewView(Context context, AttributeSet attrs) {
        super(context, attrs);
        paint.setFilterBitmap(true);
    }

    /** 设置本次成图（不持有所有权，不回收旧位图）。 */
    public void setBitmap(Bitmap bitmap) {
        this.bitmap = bitmap;
        invalidate();
    }

    public Bitmap getBitmap() {
        return bitmap;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        Bitmap bm = bitmap;
        if (bm == null || bm.isRecycled()) return;
        float vw = getWidth();
        float vh = getHeight();
        if (!(vw > 0f) || !(vh > 0f)) return;
        int bw = bm.getWidth();
        int bh = bm.getHeight();
        if (bw <= 0 || bh <= 0) return;
        float scale = Math.min(vw / bw, vh / bh);
        float w = bw * scale;
        float h = bh * scale;
        float left = (vw - w) / 2f;
        float top = (vh - h) / 2f;
        canvas.drawBitmap(bm, null, new RectF(left, top, left + w, top + h), paint);
    }
}
