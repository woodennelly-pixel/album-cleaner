package com.self.albumclean.postcard;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.util.Size;

/**
 * 明信片照片来源校验与解码。
 *
 * 仅接受相册媒体库授权索引中的 content://media/... 图片地址；
 * 拒绝 file://、http(s)、相对路径、裸文件路径与其他 authority。
 * 解码固定软件位图并按 EXIF 方向校正；只把像素交给渲染器，不读取或输出原图元数据。
 */
public final class PostcardPhotos {
    /** 解码最长边上限；1080 已覆盖 936×1028 的照片框，低内存设备也可再降。 */
    public static final int MAX_DECODE_EDGE = 1080;

    private PostcardPhotos() {}

    /** 仅接受相册媒体库的图片项 content URI（拒绝视频、音频、任意路径与外部 authority）。 */
    public static boolean isAllowedUri(Uri uri) {
        if (uri == null) return false;
        if (!"content".equals(uri.getScheme())) return false;
        if (!"media".equals(uri.getAuthority())) return false;
        String path = uri.getPath();
        String prefix = "/external/images/media/";
        if (path == null || !path.startsWith(prefix)) return false;
        String rawId = path.substring(prefix.length());
        if (rawId.isEmpty()) return false;
        for (int i = 0; i < rawId.length(); i++) {
            char c = rawId.charAt(i);
            if (c < '0' || c > '9') return false;
        }
        return true;
    }

    /**
     * 解码授权索引中的图片为软件位图（已按 EXIF 方向校正）。
     * 解码失败、照片已失效、权限撤销都抛可识别的 postcard 错误；不回退原图。
     */
    public static Bitmap decode(ContentResolver resolver, Uri uri) throws PostcardException {
        if (resolver == null || !isAllowedUri(uri)) {
            throw new PostcardException("bad_uri", "照片地址无效");
        }
        try {
            ImageDecoder.Source source = ImageDecoder.createSource(resolver, uri);
            Bitmap bm = ImageDecoder.decodeBitmap(source, new ImageDecoder.OnHeaderDecodedListener() {
                @Override public void onHeaderDecoded(ImageDecoder decoder, ImageDecoder.ImageInfo info, ImageDecoder.Source src) {
                    Size s = info.getSize();
                    int mw = s.getWidth(), mh = s.getHeight();
                    int max = Math.max(mw, mh);
                    if (max > MAX_DECODE_EDGE) {
                        float scale = (float) MAX_DECODE_EDGE / max;
                        decoder.setTargetSize(Math.max(1, Math.round(mw * scale)), Math.max(1, Math.round(mh * scale)));
                    }
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    decoder.setMemorySizePolicy(ImageDecoder.MEMORY_POLICY_LOW_RAM);
                }
            });
            if (bm == null || bm.getWidth() <= 0 || bm.getHeight() <= 0) {
                throw new PostcardException("photo_decode_failed", "照片解码失败");
            }
            return bm;
        } catch (PostcardException e) {
            throw e;
        } catch (Throwable t) {
            throw new PostcardException("photo_decode_failed", "照片已失效或无法读取");
        }
    }
}
