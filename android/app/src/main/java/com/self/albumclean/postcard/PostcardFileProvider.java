package com.self.albumclean.postcard;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * 明信片成图的只读 ContentProvider（独立于更新安装包的 UpdateApkProvider）。
 *
 * 只开放应用私有临时目录 postcard/ 下由本模块生成的成图（pc_<32位hex>.jpg|png）；
 * 拒绝目录穿越、非本模块文件名与任何写操作。
 *
 * 接入时需在 AndroidManifest.xml 的 application 内注册（与 UpdateApkProvider 同级）：
 * <pre>
 * &lt;provider
 *   android:name=".postcard.PostcardFileProvider"
 *   android:authorities="com.self.albumclean.postcard"
 *   android:exported="false"
 *   android:grantUriPermissions="true" /&gt;
 * </pre>
 */
public final class PostcardFileProvider extends ContentProvider {
    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public String getType(Uri uri) {
        String name = nameFor(uri);
        if (name == null) return null;
        return name.endsWith(PostcardFiles.EXT_PNG) ? "image/png" : "image/jpeg";
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (mode != null && !"r".equals(mode)) {
            throw new SecurityException("明信片只允许只读访问");
        }
        String name = nameFor(uri);
        if (name == null) throw new FileNotFoundException("无效的明信片地址");
        if (getContext() == null) throw new FileNotFoundException("明信片目录不可用");
        try {
            File dir = PostcardFiles.dir(getContext().getCacheDir()).getCanonicalFile();
            File f = new File(dir, name).getCanonicalFile();
            if (!dir.equals(f.getParentFile())) throw new FileNotFoundException("无效的明信片地址");
            if (!f.isFile()) throw new FileNotFoundException("成图不存在");
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (FileNotFoundException e) {
            throw e;
        } catch (Throwable t) {
            throw new FileNotFoundException("成图不可用");
        }
    }

    static String nameFor(Uri uri) {
        if (uri == null) return null;
        if (!PostcardSharer.AUTHORITY.equals(uri.getAuthority())) return null;
        String path = uri.getPath();
        if (path == null) return null;
        String prefix = "/" + PostcardSharer.SHARE_PATH + "/";
        if (!path.startsWith(prefix)) return null;
        String name = path.substring(prefix.length());
        if (!PostcardFiles.isOwnFileName(name)) return null;
        return name;
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException("明信片只读");
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("明信片只读");
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("明信片只读");
    }
}
