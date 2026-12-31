package com.self.albumclean.postcard;

import android.graphics.Bitmap;

import java.io.File;
import java.io.FileOutputStream;
import java.io.Closeable;
import java.security.SecureRandom;

/**
 * 明信片成图的私有临时文件管理。
 *
 * 只写应用私有临时目录（通常为 getCacheDir()/postcard），不写系统相册、
 * 不使用原文件名、不保留原图路径。成图默认 JPEG 质量 90；纯图形场景可显式选 PNG。
 */
public final class PostcardFiles {
    public static final String DIR_NAME = "postcard";
    public static final String FILE_PREFIX = "pc_";
    public static final String EXT_JPEG = ".jpg";
    public static final String EXT_PNG = ".png";
    public static final int JPEG_QUALITY = 90;
    /** 过期临时文件延迟清理（默认 24 小时），避免立即删除导致分享接收方读不到。 */
    public static final long TTL_MS = 24L * 60L * 60L * 1000L;

    public enum Format { JPEG, PNG }

    private static final SecureRandom RANDOM = new SecureRandom();

    private PostcardFiles() {}

    /** 返回应用私有临时目录中的明信片子目录（不创建）。 */
    public static File dir(File cacheDir) {
        return cacheDir == null ? null : new File(cacheDir, DIR_NAME);
    }

    /** 校验文件名是否为模块生成的成图；拒绝路径、斜杠与其他文件。 */
    public static boolean isOwnFileName(String name) {
        if (name == null) return false;
        int len = name.length();
        if (len < FILE_PREFIX.length() + 36) return false;
        if (!name.startsWith(FILE_PREFIX)) return false;
        if (!name.endsWith(EXT_JPEG) && !name.endsWith(EXT_PNG)) return false;
        String stem = name.substring(FILE_PREFIX.length(), name.length() - 4);
        if (stem.length() != 32) return false;
        for (int i = 0; i < stem.length(); i++) {
            char c = stem.charAt(i);
            if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
        }
        return true;
    }

    /** 在临时目录创建随机文件名；不使用原文件名。 */
    public static File newTempFile(File cacheDir, Format format) throws PostcardException {
        if (cacheDir == null) throw new PostcardException("write_failed", "临时目录不可用");
        File d = dir(cacheDir);
        if (!d.isDirectory() && !d.mkdirs() && !d.isDirectory()) {
            throw new PostcardException("write_failed", "临时目录不可用");
        }
        if (!d.canWrite()) throw new PostcardException("write_failed", "临时目录不可写");
        String ext = format == Format.PNG ? EXT_PNG : EXT_JPEG;
        byte[] raw = new byte[16];
        RANDOM.nextBytes(raw);
        StringBuilder sb = new StringBuilder(FILE_PREFIX);
        for (byte b : raw) {
            int v = b & 0xFF;
            if (v < 16) sb.append('0');
            sb.append(Integer.toHexString(v));
        }
        File f = new File(d, sb.append(ext).toString());
        if (f.exists()) throw new PostcardException("write_failed", "临时文件冲突");
        return f;
    }

    /** 把本次成图编码到临时文件；失败时清理本次产生的半成品。 */
    public static void encode(Bitmap bitmap, File target, Format format) throws PostcardException {
        if (bitmap == null || target == null) {
            throw new PostcardException("encode_failed", "成图编码失败");
        }
        if (!isOwnFileName(target.getName())) {
            throw new PostcardException("bad_file", "成图文件无效");
        }
        File parent = target.getParentFile();
        if (parent == null || !DIR_NAME.equals(parent.getName())) {
            throw new PostcardException("bad_file", "成图文件无效");
        }
        Bitmap.CompressFormat cf = format == Format.PNG ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG;
        int quality = format == Format.PNG ? 100 : JPEG_QUALITY;
        FileOutputStream out = null;
        try {
            out = new FileOutputStream(target);
            if (!bitmap.compress(cf, quality, out)) {
                throw new PostcardException("encode_failed", "成图编码失败");
            }
            out.flush();
            out.close();
            out = null;
        } catch (PostcardException e) {
            deleteQuietly(target);
            throw e;
        } catch (Throwable t) {
            deleteQuietly(target);
            throw new PostcardException("encode_failed", "成图编码失败");
        } finally {
            closeQuietly(out);
        }
    }

    /**
     * 清理临时目录中超过保留时长的成图；返回删除数量。
     * 只删模块自己的 pc_ 成图，不删除仍在有效期内的文件。
     */
    public static int cleanupExpired(File cacheDir, long nowMs, long ttlMs) {
        File d = dir(cacheDir);
        if (d == null) return 0;
        File[] list = d.listFiles();
        if (list == null) return 0;
        int removed = 0;
        for (File f : list) {
            if (f == null || !f.isFile()) continue;
            if (!isOwnFileName(f.getName())) continue;
            if (nowMs - f.lastModified() < ttlMs) continue;
            if (f.delete()) removed++;
        }
        return removed;
    }

    /** 用户取消本次预览：只删除本次生成、位于临时目录中的成图。 */
    public static boolean discard(File cacheDir, File file) {
        if (cacheDir == null || file == null) return false;
        try {
            File d = dir(cacheDir).getCanonicalFile();
            File f = file.getCanonicalFile();
            if (!d.equals(f.getParentFile())) return false;
            if (!isOwnFileName(f.getName())) return false;
            return f.isFile() && f.delete();
        } catch (Throwable t) {
            return false;
        }
    }

    private static void deleteQuietly(File f) {
        try {
            if (f != null && f.isFile()) f.delete();
        } catch (Throwable ignored) {}
    }

    private static void closeQuietly(Closeable c) {
        try {
            if (c != null) c.close();
        } catch (Throwable ignored) {}
    }
}
