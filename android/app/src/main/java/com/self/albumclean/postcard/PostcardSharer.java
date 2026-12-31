package com.self.albumclean.postcard;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;

import java.io.File;

/**
 * 回忆明信片的系统分享请求构造。
 *
 * 只分享本次生成的私有临时成图：ACTION_SEND + EXTRA_STREAM + ClipData 一致，
 * 仅授予临时读权限（FLAG_GRANT_READ_URI_PERMISSION）。不写系统相册，
 * 不接微信 SDK，不读取或预填「照片背后的故事」；分享文字只来自调用方传入的本次文案（可为空）。
 * 系统面板打开不代表已发送，返回时调用方不得显示「已送达」。
 */
public final class PostcardSharer {
    public static final String AUTHORITY = "com.self.albumclean.postcard";
    public static final String SHARE_PATH = "share";
    public static final String CHOOSER_TITLE = "分享明信片";

    private PostcardSharer() {}

    /** 为本次成图生成 content://com.self.albumclean.postcard/share/<随机文件名>。 */
    public static Uri shareUri(File file) throws PostcardException {
        if (file == null || !PostcardFiles.isOwnFileName(file.getName())) {
            throw new PostcardException("bad_file", "成图文件无效");
        }
        return Uri.parse("content://" + AUTHORITY + "/" + SHARE_PATH + "/" + file.getName());
    }

    public static String mimeOf(File file) throws PostcardException {
        if (file == null || !PostcardFiles.isOwnFileName(file.getName())) {
            throw new PostcardException("bad_file", "成图文件无效");
        }
        return file.getName().endsWith(PostcardFiles.EXT_PNG) ? "image/png" : "image/jpeg";
    }

    /** 原生 ACTION_SEND；EXTRA_STREAM 与 ClipData 指向同一只读 URI。 */
    public static Intent buildSendIntent(File file, String caption) throws PostcardException {
        Uri uri = shareUri(file);
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(mimeOf(file));
        send.putExtra(Intent.EXTRA_STREAM, uri);
        if (caption != null && !caption.isEmpty()) {
            send.putExtra(Intent.EXTRA_TEXT, caption);
        }
        send.setClipData(ClipData.newRawUri("", uri));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return send;
    }

    /** 交给系统分享面板；由调用方在主线程 startActivity。 */
    public static Intent buildChooser(File file, String caption) throws PostcardException {
        return Intent.createChooser(buildSendIntent(file, caption), CHOOSER_TITLE);
    }
}
