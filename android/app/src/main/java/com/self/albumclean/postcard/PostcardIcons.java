package com.self.albumclean.postcard;

import android.graphics.Canvas;
import android.graphics.CornerPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/**
 * 明信片固定图形（纯矢量 Path，不加载位图/字体外资源）：
 * - 页首：回忆盲盒（开盖盒子+星）与那年今日（台历+星）线图标；
 * - 页脚：遇影叠片标记。
 *
 * 所有坐标都是 1080×1440 画布下的局部坐标（由调用方给出原点），
 * 墨色/纸色由模板/调用方传入，不包含任何用户数据。
 */
public final class PostcardIcons {
    public static final float STROKE = 5f;
    public static final float CORNER = 5f;

    private PostcardIcons() {}

    /** 按模板在页首图标框位绘制专属线图标（位置取自模板常量）。 */
    public static void drawHeader(Canvas canvas, PostcardTemplate t) {
        if (canvas == null || t == null) return;
        if (t == PostcardTemplate.BLINDBOX) {
            drawBlindbox(canvas, t.iconLeft, t.iconTop, t.inkColor);
        } else if (t == PostcardTemplate.TODAY) {
            drawCalendar(canvas, t.iconLeft, t.iconTop, t.inkColor);
        }
    }

    /** 回忆盲盒：开盖盒子 + 四角星（原点 = 模板 iconLeft/iconTop）。 */
    static void drawBlindbox(Canvas canvas, float ox, float oy, int ink) {
        Paint fill = fillPaint(ink);
        Paint stroke = strokePaint(ink);

        // 盒口顶面（深色菱形）
        Path top = new Path();
        top.moveTo(ox + 6f, oy + 58f);
        top.lineTo(ox + 36f, oy + 46f);
        top.lineTo(ox + 67f, oy + 58f);
        top.lineTo(ox + 39f, oy + 70f);
        top.close();
        canvas.drawPath(top, fill);
        canvas.drawPath(top, stroke);

        // 盒身轮廓 + 中缝
        Path box = new Path();
        box.moveTo(ox + 6f, oy + 58f);
        box.lineTo(ox + 7f, oy + 83f);
        box.lineTo(ox + 39f, oy + 92f);
        box.lineTo(ox + 67f, oy + 81f);
        box.lineTo(ox + 67f, oy + 58f);
        box.moveTo(ox + 39f, oy + 70f);
        box.lineTo(ox + 39f, oy + 92f);
        canvas.drawPath(box, stroke);

        // 掀开的盒盖
        Path lid = new Path();
        lid.moveTo(ox + 0f, oy + 48f);
        lid.lineTo(ox + 3f, oy + 36f);
        lid.lineTo(ox + 35f, oy + 19f);
        lid.lineTo(ox + 40f, oy + 37f);
        lid.close();
        canvas.drawPath(lid, stroke);

        // 开盖动势曲线
        Path open = new Path();
        open.moveTo(ox + 42f, oy + 44f);
        open.quadTo(ox + 48f, oy + 31f, ox + 61f, oy + 25f);
        canvas.drawPath(open, stroke);

        // 四角星
        canvas.drawPath(star(ox + 72.5f, oy + 11.5f, 12f, 12.5f, 3.2f), fill);
    }

    /** 那年今日：台历（两个装订环 + 支脚）+ 四角星（原点 = 模板 iconLeft/iconTop）。 */
    static void drawCalendar(Canvas canvas, float ox, float oy, int ink) {
        Paint stroke = strokePaint(ink);

        // 日历前片
        Path page = new Path();
        page.moveTo(ox + 0f, oy + 66f);
        page.lineTo(ox + 14f, oy + 14f);
        page.lineTo(ox + 72f, oy + 13f);
        page.lineTo(ox + 69f, oy + 67f);
        page.close();
        canvas.drawPath(page, stroke);

        // 后支脚
        Path back = new Path();
        back.moveTo(ox + 72f, oy + 15f);
        back.lineTo(ox + 88f, oy + 58f);
        back.lineTo(ox + 70f, oy + 59f);
        canvas.drawPath(back, stroke);

        // 两个装订环
        Path rings = new Path();
        rings.addCircle(ox + 31f, oy + 13f, 9f, Path.Direction.CW);
        rings.addCircle(ox + 63f, oy + 13f, 9f, Path.Direction.CW);
        canvas.drawPath(rings, stroke);

        // 四角星
        canvas.drawPath(star(ox + 42f, oy + 39f, 12f, 12.5f, 3.2f), fillPaint(ink));
    }

    /**
     * 遇影叠片标记：两张错位圆角卡片，前片以纸色填充压住后片。
     *
     * @param iconX 图标框左上角 x
     * @param iconY 图标框左上角 y（= 页脚基线 - BRAND_ICON_BASELINE_OFFSET）
     */
    public static void drawBrand(Canvas canvas, float iconX, float iconY, int ink, int paper) {
        if (canvas == null) return;
        Paint stroke = strokePaint(ink);
        Paint paperFill = new Paint(Paint.ANTI_ALIAS_FLAG);
        paperFill.setStyle(Paint.Style.FILL);
        paperFill.setColor(paper);

        Path back = new Path();
        back.addRoundRect(new RectF(iconX + 0.5f, iconY + 0.5f, iconX + 26f, iconY + 25f),
                5f, 5f, Path.Direction.CW);
        canvas.drawPath(back, stroke);

        Path front = new Path();
        front.addRoundRect(new RectF(iconX + 13f, iconY + 9f, iconX + 52f, iconY + 37f),
                5f, 5f, Path.Direction.CW);
        canvas.drawPath(front, paperFill);
        canvas.drawPath(front, stroke);
    }

    /** 四角星：四条内凹弧线，填充。 */
    static Path star(float cx, float cy, float rx, float ry, float inner) {
        Path p = new Path();
        p.moveTo(cx, cy - ry);
        p.quadTo(cx + inner, cy - inner, cx + rx, cy);
        p.quadTo(cx + inner, cy + inner, cx, cy + ry);
        p.quadTo(cx - inner, cy + inner, cx - rx, cy);
        p.quadTo(cx - inner, cy - inner, cx, cy - ry);
        p.close();
        return p;
    }

    private static Paint fillPaint(int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
        return p;
    }

    private static Paint strokePaint(int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setPathEffect(new CornerPathEffect(CORNER));
        p.setColor(color);
        return p;
    }
}
