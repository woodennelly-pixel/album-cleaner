package com.self.albumclean.postcard;

/**
 * 明信片模块的可识别失败原因。
 * code 用于传给 WebView/调用方做提示与重试判断，不包含路径、原始文件名等隐私信息。
 */
public final class PostcardException extends Exception {
    public final String code;

    public PostcardException(String code, String message) {
        super(message);
        this.code = code == null ? "unknown" : code;
    }
}
