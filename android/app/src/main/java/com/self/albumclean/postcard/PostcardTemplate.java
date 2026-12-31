package com.self.albumclean.postcard;

/**
 * 回忆明信片样式皮肤（v3.31 起两套：回忆盲盒 / 那年今日）。
 *
 * 颜色、页首图标框与标题 / 相对时间基线均为 1080×1440 画布下的固定值，
 * 其余版式常量由 {@link PostcardLayout} 给出。
 * VERSION 用于生成后与分享前的模板版本复核：模板常量或版式变化时递增。
 */
public enum PostcardTemplate {
    // id, 标题, 纸底, 墨色, 页首图标框(left, top, width, height), 标题 x, 标题基线, 右上相对标签基线
    BLINDBOX("blindbox", "回忆盲盒",
            0xFFF8E8D9,   // 暖米纸底
            0xFF172E54,   // 藏蓝墨色
            70f, 53f, 85f, 92f,
            186f, 141f, 140f),
    TODAY("today", "那年今日",
          0xFFE5EAE4,     // 灰绿纸底
          0xFF253E42,     // 墨青墨色
          69f, 77f, 89f, 68f,
          193f, 148f, 142f);

    /** 模板版本；渲染结果与分享前需一致。 */
    public static final int VERSION = 2;

    public final String id;
    public final String displayName;
    public final int paperColor;
    public final int inkColor;
    public final float iconLeft;
    public final float iconTop;
    public final float iconWidth;
    public final float iconHeight;
    public final float titleX;
    public final float titleBaseline;
    public final float relativeBaseline;

    PostcardTemplate(String id, String displayName, int paperColor, int inkColor,
                     float iconLeft, float iconTop, float iconWidth, float iconHeight,
                     float titleX, float titleBaseline, float relativeBaseline) {
        this.id = id;
        this.displayName = displayName;
        this.paperColor = paperColor;
        this.inkColor = inkColor;
        this.iconLeft = iconLeft;
        this.iconTop = iconTop;
        this.iconWidth = iconWidth;
        this.iconHeight = iconHeight;
        this.titleX = titleX;
        this.titleBaseline = titleBaseline;
        this.relativeBaseline = relativeBaseline;
    }

    /** 按 id 查模板；未知 id（含旧 shiguang）返回 null（拒绝任意模板字符串）。 */
    public static PostcardTemplate fromId(String id) {
        if (id == null) return null;
        for (PostcardTemplate t : values()) {
            if (t.id.equals(id)) return t;
        }
        return null;
    }
}
