package com.self.albumclean;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * 照片故事的本地私有存储。
 *
 * 仅保存用户为照片写下的纯文本；不写回原图、EXIF 或系统相册。
 * 记录按 (volume, assetId) 绑定媒体身份快照；后台单线程串行读写，写入采用临时文件 + 原子替换。
 */
public class StoryStore {
    public interface Callback { void onResult(String json); }

    private static final String FILE_NAME = "stories_v1.json";
    private static final int MAX_TEXT_CHARS = 500;
    private static final int MAX_TEXT_BYTES = 2000;
    private static final int FINGERPRINT_CHUNK = 64 * 1024;

    private final Context context;
    private final ContentResolver resolver;
    private final File file;
    private final File backupFile;
    private final File tempFile;
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    public StoryStore(Context context) {
        this.context = context.getApplicationContext();
        this.resolver = this.context.getContentResolver();
        File dir = this.context.getNoBackupFilesDir();
        this.file = new File(dir, FILE_NAME);
        this.backupFile = new File(dir, FILE_NAME + ".bak");
        this.tempFile = new File(dir, FILE_NAME + ".tmp");
    }

    public void handleAsync(String requestJson, Callback cb) {
        io.execute(new Runnable() {
            @Override public void run() {
                String result = handle(requestJson);
                if (cb != null) cb.onResult(result);
            }
        });
    }

    public void shutdown() {
        try { io.shutdownNow(); } catch (Throwable ignored) {}
    }

    public void forgetDeleted(final String vol, final long rawId, final String rel,
                              final String name, final long size, final long taken,
                              final long added, final String mime) {
        if (vol == null || vol.isEmpty() || rawId <= 0) return;
        if (name == null || name.isEmpty() || size < 0 || taken < 0 || added < 0) return;
        try {
            Future<?> done = io.submit(new Runnable() {
                @Override public void run() {
                    try {
                        Loaded loaded = load();
                        if (loaded == null) return;
                        String key = keyOfRaw(vol, rawId);
                        JSONObject rec = loaded.stories.optJSONObject(key);
                        if (rec == null) return;
                        if (!matchesDeleted(rec, vol, rawId, rel, name, size, taken, added, mime)) return;
                        loaded.stories.remove(key);
                        writeRoot(loaded.root);
                    } catch (Throwable ignored) {}
                }
            });
            done.get(3, TimeUnit.SECONDS);
        } catch (Throwable ignored) {}
    }

    // 只有系统回收站中的条目与故事记录的全部身份字段一致时才删除；
    // 旧回调、ID 复用或任一字段缺失/变化都保留记录，避免误删新故事。
    private static boolean matchesDeleted(JSONObject rec, String vol, long rawId,
                                          String rel, String name, long size,
                                          long taken, long added, String mime) {
        try {
            if (rec == null || vol == null || name == null || name.isEmpty()) return false;
            return StoryIdentity.matches(
                    rec.optString("vol", ""), rec.optLong("rowId", -1L), rec.optLong("size", -1L),
                    rec.optLong("taken", -1L), rec.optLong("added", -1L), rec.optString("mime", ""),
                    rec.optString("nameHash", ""), rec.optString("pathHash", ""),
                    vol, rawId, size, taken, added, mime,
                    sha256Hex(name), sha256Hex(rel == null ? "" : rel));
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static class Identity {
        final String vol;
        final String rel;
        final String name;
        final long size;
        final long date;

        Identity(String vol, String rel, String name, long size, long date) {
            this.vol = vol == null ? "" : vol;
            this.rel = rel == null ? "" : rel;
            this.name = name == null ? "" : name;
            this.size = size;
            this.date = date;
        }

        boolean equalsIdentity(Identity o) {
            if (o == null) return false;
            return vol.equals(o.vol) && rel.equals(o.rel) && name.equals(o.name)
                    && size == o.size && date == o.date;
        }

        JSONObject toJson() throws Exception {
            JSONObject o = new JSONObject();
            o.put("vol", vol);
            o.put("p", rel);
            o.put("n", name);
            o.put("s", size);
            o.put("d", date);
            return o;
        }

        static Identity fromRecord(JSONObject rec) {
            if (rec == null) return null;
            if (!rec.has("vol") || !rec.has("p") || !rec.has("n") || !rec.has("s") || !rec.has("d")) return null;
            String v = rec.optString("vol", "");
            String n = rec.optString("n", "");
            long s = rec.optLong("s", -1L);
            long d = rec.optLong("d", -1L);
            if (v.isEmpty() || n.isEmpty() || s < 0 || d < 0) return null;
            return new Identity(v, rec.optString("p", ""), n, s, d);
        }
    }

    private static class Row {
        final Identity identity;
        final String mime;
        final long taken;
        final long added;
        final int w;
        final int h;
        Row(Identity identity, String mime, long taken, long added, int w, int h) {
            this.identity = identity;
            this.mime = mime;
            this.taken = taken;
            this.added = added;
            this.w = w;
            this.h = h;
        }
    }

    private String handle(String requestJson) {
        JSONObject res = new JSONObject();
        String reqId = "";
        String op = "";
        long gen = -1;
        long id = 0;
        try {
            JSONObject req = new JSONObject(requestJson == null ? "{}" : requestJson);
            reqId = req.optString("reqId", "");
            op = req.optString("op", "");
            gen = req.optLong("gen", -1L);
            id = req.optLong("id", 0L);
            res.put("reqId", reqId);
            res.put("op", op);
            res.put("gen", gen);
            res.put("id", id);
            res.put("ok", false);
            res.put("status", "error");
            if (id <= 0 || (id & 1L) != 0L) return fail(res, "invalid", "只能为照片保存故事");
            if (!"get".equals(op) && !"save".equals(op) && !"delete".equals(op)) {
                return fail(res, "invalid", "不支持的操作");
            }
            String vol = req.optString("vol", "");
            String rel = req.optString("p", "");
            String name = req.optString("n", "");
            long size = req.optLong("s", -1L);
            long date = req.optLong("d", -1L);
            if (vol.isEmpty() || name.isEmpty() || size < 0 || date < 0) {
                return fail(res, "invalid", "无法确认这张照片的身份");
            }
            Identity asked = new Identity(vol, rel, name, size, date);
            if (!hasImagePermission()) return fail(res, "no_permission", "未获得读取照片的权限");
            Loaded loaded = load();
            if (loaded == null) return fail(res, "unavailable", "故事记录暂时无法读取");
            JSONObject stories = loaded.stories;
            String key = keyOf(vol, id);
            JSONObject rec = stories.optJSONObject(key);
            Row row;
            try {
                row = queryRow(vol, id >> 1);
            } catch (SecurityException se) {
                return fail(res, "no_permission", "未获得读取这张照片的权限");
            } catch (Throwable t) {
                return fail(res, "unavailable", "暂时无法读取这张照片的信息");
            }
            if (row == null) return fail(res, "unavailable", "这张照片当前不可访问，故事已保留");
            String currentFp = null;
            if (rec != null || "save".equals(op)) {
                try {
                    currentFp = fingerprint(vol, id >> 1, row.identity.size);
                } catch (SecurityException se) {
                    return fail(res, "no_permission", "未获得读取这张照片的权限");
                } catch (Throwable t) {
                    return fail(res, "unavailable", "暂时无法核对这张照片的内容");
                }
            }
            if (rec == null) {
                if (!row.identity.equalsIdentity(asked)) {
                    return fail(res, "identity_changed", "这张照片的信息已经变化，未写入或读取故事");
                }
            } else {
                String storedFp = rec.optString("fp", "");
                long rawId = id >> 1;
                boolean recOk = "i".equals(rec.optString("t", "i"))
                        && vol.equals(rec.optString("vol", ""))
                        && rec.optLong("rowId", -1L) == rawId
                        && !rec.optString("nameHash", "").isEmpty()
                        && !rec.optString("pathHash", "").isEmpty()
                        && rec.optLong("size", -1L) >= 0
                        && rec.optLong("taken", -1L) >= 0
                        && rec.optLong("added", -1L) >= 0
                        && rec.optInt("w", -1) >= 0
                        && rec.optInt("h", -1) >= 0
                        && !rec.optString("mime", "").isEmpty();
                if (!recOk || storedFp.isEmpty() || !storedFp.equals(currentFp)) {
                    return fail(res, "identity_changed", "这张照片的内容与记录不符，未显示或修改原故事");
                }
            }

            if ("get".equals(op)) {
                if (rec == null) {
                    res.put("ok", true);
                    res.put("status", "empty");
                    res.put("exists", false);
                    res.put("rev", 0);
                    return res.toString();
                }
                res.put("ok", true);
                res.put("status", "stored");
                res.put("exists", true);
                res.put("rev", rec.optLong("rev", 0L));
                res.put("updatedAt", rec.optLong("updatedAt", 0L));
                res.put("text", rec.optString("text", ""));
                return res.toString();
            }

            if ("save".equals(op)) {
                String text = req.has("text") && !req.isNull("text") ? req.optString("text", "") : null;
                String normalized = normalizeText(text);
                if (normalized == null || normalized.trim().isEmpty()) {
                    return fail(res, "invalid", "故事内容不能为空；已有故事请使用删除故事");
                }
                if (normalized.codePointCount(0, normalized.length()) > MAX_TEXT_CHARS) {
                    return fail(res, "invalid", "故事最多 " + MAX_TEXT_CHARS + " 个字");
                }
                if (normalized.getBytes(StandardCharsets.UTF_8).length > MAX_TEXT_BYTES) {
                    return fail(res, "invalid", "故事内容过长");
                }
                text = normalized;
                long expectedRev = req.optLong("expectedRev", -1L);
                if (expectedRev < 0) return fail(res, "invalid", "缺少记录版本，请重新打开后再试");
                if (rec != null) {
                    long rev = rec.optLong("rev", 0L);
                    if (expectedRev != rev) return failConflict(res, rec, "故事已被更新，请重新打开查看");
                    long nextRev = rev + 1;
                    long now = System.currentTimeMillis();
                    JSONObject out = buildRecord(id, row, text, nextRev, currentFp, rec.optLong("createdAt", now), now);
                    stories.put(key, out);
                    if (!writeRoot(loaded.root)) {
                        stories.remove(key);
                        if (rec != null) stories.put(key, rec);
                        return fail(res, "write_failed", "保存失败，原故事未被修改");
                    }
                    res.put("ok", true);
                    res.put("status", "saved");
                    res.put("rev", nextRev);
                    res.put("updatedAt", out.optLong("updatedAt", 0L));
                    res.put("text", text);
                    return res.toString();
                }
                if (expectedRev != 0L) {
                    if (rec != null) return failConflict(res, rec, "故事已被更新，请重新打开查看");
                    return fail(res, "conflict", "故事已被更新，请重新打开查看");
                }
                long now = System.currentTimeMillis();
                JSONObject out = buildRecord(id, row, text, 1L, currentFp, now, now);
                stories.put(key, out);
                if (!writeRoot(loaded.root)) {
                    stories.remove(key);
                    return fail(res, "write_failed", "保存失败，故事未被写入");
                }
                res.put("ok", true);
                res.put("status", "saved");
                res.put("rev", 1L);
                res.put("updatedAt", out.optLong("updatedAt", 0L));
                res.put("text", text);
                return res.toString();
            }

            if ("delete".equals(op)) {
                if (rec == null) {
                    res.put("ok", true);
                    res.put("status", "empty");
                    res.put("exists", false);
                    res.put("rev", 0);
                    return res.toString();
                }
                long expectedRev = req.optLong("expectedRev", -1L);
                long rev = rec.optLong("rev", 0L);
                if (expectedRev < 0 || expectedRev != rev) {
                    return failConflict(res, rec, "故事已被更新，请重新打开再试");
                }
                stories.remove(key);
                if (!writeRoot(loaded.root)) {
                    stories.put(key, rec);
                    return fail(res, "write_failed", "删除失败，原故事仍保留");
                }
                res.put("ok", true);
                res.put("status", "deleted");
                res.put("rev", 0);
                return res.toString();
            }
            return fail(res, "invalid", "不支持的操作");
        } catch (Throwable t) {
            try {
                res.put("ok", false);
                res.put("status", "error");
                res.put("message", "故事处理失败");
            } catch (Throwable ignored) {}
            return res.toString();
        }
    }

    private static String keyOf(String vol, long id) {
        return keyOfRaw(vol, id >> 1);
    }

    private static String keyOfRaw(String vol, long rawId) {
        return vol + ":i:" + rawId;
    }

    private static String normalizeText(String raw) {
        if (raw == null) return null;
        StringBuilder b = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c == '\r') {
                b.append('\n');
                if (i + 1 < raw.length() && raw.charAt(i + 1) == '\n') i++;
            } else if (c == '\n' || c == '\t' || (c >= 0x20 && c != 0x7f)) {
                b.append(c);
            }
        }
        return b.toString();
    }

    private static String fail(JSONObject res, String status, String message) {
        try {
            res.put("ok", false);
            res.put("status", status);
            res.put("message", message);
        } catch (Throwable ignored) {}
        return res.toString();
    }

    private static String failConflict(JSONObject res, JSONObject rec, String message) {
        try {
            res.put("ok", false);
            res.put("status", "conflict");
            res.put("message", message);
            res.put("exists", true);
            res.put("rev", rec.optLong("rev", 0L));
            res.put("updatedAt", rec.optLong("updatedAt", 0L));
            res.put("text", rec.optString("text", ""));
        } catch (Throwable ignored) {}
        return res.toString();
    }

    private JSONObject buildRecord(long id, Row row, String text, long rev, String fp, long createdAt, long now) throws Exception {
        JSONObject o = new JSONObject();
        o.put("vol", row.identity.vol);
        o.put("t", "i");
        o.put("rowId", id >> 1);
        o.put("text", text);
        o.put("rev", rev);
        o.put("fp", fp == null ? "" : fp);
        o.put("size", row.identity.size);
        o.put("taken", row.taken);
        o.put("added", row.added);
        o.put("w", row.w);
        o.put("h", row.h);
        o.put("mime", row.mime);
        o.put("nameHash", sha256Hex(row.identity.name));
        o.put("pathHash", sha256Hex(row.identity.rel));
        o.put("createdAt", createdAt);
        o.put("updatedAt", now);
        return o;
    }

    private static String sha256Hex(String s) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] out = md.digest((s == null ? "" : s).getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(out.length * 2);
        for (byte x : out) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    private static class Loaded {
        final JSONObject root;
        final JSONObject stories;
        Loaded(JSONObject root, JSONObject stories) { this.root = root; this.stories = stories; }
    }

    private Loaded load() {
        if (!file.exists()) {
            Loaded b = parseFile(backupFile);
            if (b != null) {
                writeRoot(b.root);
                return b;
            }
            try {
                JSONObject root = new JSONObject();
                root.put("version", 1);
                root.put("stories", new JSONObject());
                return new Loaded(root, root.getJSONObject("stories"));
            } catch (Throwable t) {
                return null;
            }
        }
        Loaded main = parseFile(file);
        if (main != null) return main;
        try {
            File corrupt = new File(file.getParentFile(), FILE_NAME + ".corrupt-" + System.currentTimeMillis());
            Files.move(file.toPath(), corrupt.toPath(), StandardCopyOption.REPLACE_EXISTING);
        } catch (Throwable ignored) {}
        Loaded backup = parseFile(backupFile);
        if (backup != null) {
            writeRoot(backup.root);
            return backup;
        }
        return null;
    }

    private Loaded parseFile(File f) {
        try {
            if (!f.exists()) return null;
            String s = new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
            JSONObject root = new JSONObject(s);
            JSONObject stories = root.optJSONObject("stories");
            if (stories == null) return null;
            return new Loaded(root, stories);
        } catch (Throwable t) {
            return null;
        }
    }

    private boolean writeRoot(JSONObject root) {
        FileOutputStream fos = null;
        try {
            byte[] bytes = root.toString().getBytes(StandardCharsets.UTF_8);
            fos = new FileOutputStream(tempFile);
            fos.write(bytes);
            fos.getFD().sync();
            fos.close();
            fos = null;
            try {
                if (file.exists()) {
                    Files.copy(file.toPath(), backupFile.toPath(), StandardCopyOption.REPLACE_EXISTING);
                }
            } catch (Throwable ignored) {}
            try {
                Files.move(tempFile.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tempFile.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
            return true;
        } catch (Throwable t) {
            try { if (fos != null) fos.close(); } catch (Throwable ignored) {}
            try { if (tempFile.exists()) tempFile.delete(); } catch (Throwable ignored) {}
            return false;
        }
    }

    private boolean hasImagePermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            return granted("android.permission.READ_MEDIA_IMAGES")
                    || granted("android.permission.READ_MEDIA_VISUAL_USER_SELECTED");
        }
        return granted("android.permission.READ_EXTERNAL_STORAGE");
    }

    private boolean granted(String permission) {
        try {
            return context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable t) {
            return false;
        }
    }

    private String fingerprint(String vol, long rawId, long size) throws Exception {
        Uri uri = ContentUris.withAppendedId(MediaStore.Images.Media.getContentUri(vol), rawId);
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        md.update(Long.toString(Math.max(0L, size)).getBytes(StandardCharsets.UTF_8));
        md.update((byte) 0);
        if (size <= FINGERPRINT_CHUNK * 2L) {
            InputStream in = resolver.openInputStream(uri);
            if (in == null) throw new IOException("no stream");
            try { digestUpTo(in, md, FINGERPRINT_CHUNK * 2L); } finally { try { in.close(); } catch (Throwable ignored) {} }
        } else {
            InputStream head = resolver.openInputStream(uri);
            if (head == null) throw new IOException("no stream");
            try { digestUpTo(head, md, FINGERPRINT_CHUNK); } finally { try { head.close(); } catch (Throwable ignored) {} }
            md.update((byte) 0);
            InputStream tail = resolver.openInputStream(uri);
            if (tail == null) throw new IOException("no stream");
            try {
                long remaining = size - FINGERPRINT_CHUNK;
                byte[] skip = new byte[FINGERPRINT_CHUNK];
                while (remaining > 0) {
                    int n = tail.read(skip, 0, (int) Math.min(skip.length, remaining));
                    if (n < 0) throw new IOException("short skip");
                    remaining -= n;
                }
                digestUpTo(tail, md, FINGERPRINT_CHUNK);
            } finally { try { tail.close(); } catch (Throwable ignored) {} }
        }
        byte[] out = md.digest();
        StringBuilder sb = new StringBuilder(out.length * 2);
        for (byte x : out) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    private void digestUpTo(InputStream in, MessageDigest md, long max) throws IOException {
        byte[] buf = new byte[8192];
        long left = max;
        while (left > 0) {
            int n = in.read(buf, 0, (int) Math.min(buf.length, left));
            if (n < 0) break;
            md.update(buf, 0, n);
            left -= n;
        }
    }

    private Row queryRow(String vol, long rawId) {
        Uri uri = MediaStore.Images.Media.getContentUri(vol);
        String[] proj = {
                MediaStore.MediaColumns._ID,
                MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.SIZE,
                MediaStore.MediaColumns.DATE_TAKEN,
                MediaStore.MediaColumns.DATE_ADDED,
                MediaStore.MediaColumns.RELATIVE_PATH,
                MediaStore.MediaColumns.VOLUME_NAME,
                MediaStore.MediaColumns.MIME_TYPE,
                MediaStore.MediaColumns.WIDTH,
                MediaStore.MediaColumns.HEIGHT
        };
        Cursor c = null;
        try {
            c = resolver.query(uri, proj, MediaStore.MediaColumns._ID + "=? AND "
                    + MediaStore.MediaColumns.IS_TRASHED + "=0 AND "
                    + MediaStore.MediaColumns.IS_PENDING + "=0",
                    new String[]{String.valueOf(rawId)}, null);
            if (c == null || !c.moveToFirst()) return null;
            int iName = c.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
            int iSize = c.getColumnIndex(MediaStore.MediaColumns.SIZE);
            int iTaken = c.getColumnIndex(MediaStore.MediaColumns.DATE_TAKEN);
            int iAdded = c.getColumnIndex(MediaStore.MediaColumns.DATE_ADDED);
            int iRel = c.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH);
            int iVol = c.getColumnIndex(MediaStore.MediaColumns.VOLUME_NAME);
            int iMime = c.getColumnIndex(MediaStore.MediaColumns.MIME_TYPE);
            int iW = c.getColumnIndex(MediaStore.MediaColumns.WIDTH);
            int iH = c.getColumnIndex(MediaStore.MediaColumns.HEIGHT);
            String name = iName >= 0 && !c.isNull(iName) ? c.getString(iName) : "";
            long size = iSize >= 0 && !c.isNull(iSize) ? c.getLong(iSize) : 0L;
            long taken = iTaken >= 0 && !c.isNull(iTaken) ? c.getLong(iTaken) : 0L;
            long added = iAdded >= 0 && !c.isNull(iAdded) ? c.getLong(iAdded) : 0L;
            long date = taken > 0 ? taken : added * 1000L;
            String rel = iRel >= 0 && !c.isNull(iRel) ? c.getString(iRel) : "";
            String v = iVol >= 0 && !c.isNull(iVol) ? c.getString(iVol) : "";
            if (v == null || v.isEmpty()) v = vol;
            String mime = iMime >= 0 && !c.isNull(iMime) ? c.getString(iMime) : "";
            int w = iW >= 0 && !c.isNull(iW) ? c.getInt(iW) : 0;
            int h = iH >= 0 && !c.isNull(iH) ? c.getInt(iH) : 0;
            if (mime == null || mime.isEmpty()) mime = "image/*";
            return new Row(new Identity(v, rel, name, size, date), mime, taken, added, Math.max(0, w), Math.max(0, h));
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
        }
    }
}
