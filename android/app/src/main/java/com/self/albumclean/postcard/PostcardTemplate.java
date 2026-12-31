package com.self.albumclean.postcard;

/**
 * 回忆明信片样式（一期仅「拾光」，二期「远方 / 昨日」不在此实现）。
 *
 * 颜色与尺寸均为 1080×1440 画布下的固定值，具体布局由 {@link PostcardLayout} 计算。
 * VERSION 用于生成后与分享前的模板版本复核：模板常量变化时递增。
 */
public enum PostcardTemplate {
    SHIGUANG("shiguang", "拾光",
            0xFFF7F2E8,   // 米白相纸
            0xFFDCD2C0,   // 细边框
            0xFF3A342C,   // 手记墨色
            0xFF8A8073);  // 小号日期

    /** 模板版本；渲染结果与分享前需一致。 */
    public static final int VERSION = 1;

    public final String id;
    public final String displayName;
    public final int paperColor;
    public final int borderColor;
    public final int captionColor;
    public final int metaColor;

    PostcardTemplate(String id, String displayName, int paperColor, int borderColor, int captionColor, int metaColor) {
        this.id = id;
        this.displayName = displayName;
        this.paperColor = paperColor;
        this.borderColor = borderColor;
        this.captionColor = captionColor;
        this.metaColor = metaColor;
    }

    /** 按 id 查模板；未知 id 返回 null（拒绝任意模板字符串）。 */
    public static PostcardTemplate fromId(String id) {
        if (id == null) return null;
        for (PostcardTemplate t : values()) {
            if (t.id.equals(id)) return t;
        }
        return null;
    }
}
