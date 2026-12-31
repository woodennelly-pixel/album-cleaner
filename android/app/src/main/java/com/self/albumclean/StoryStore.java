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
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * 照片故事的本地私有存储。
 *
 * 仅保存用户为照片写下的纯文本；不写回原图、EXIF 或系统相册。
 * 记录按 (volume, assetId) 绑定媒体身份、行代次、卷库版本和内容 SHA-256；
 * 后台单线程串行读写，主文件与备用文件同代写入，失败不覆盖旧记录。
 */
public class StoryStore {
    public interface Callback { void onResult(String json); }

    private static final String FILE_NAME = "stories_v1.json";
    private static final int SCHEMA_VERSION = 2;
    private static final int MAX_TEXT_CHARS = 500;
    private static final int MAX_TEXT_BYTES = 2000;
    private static final int MAX_PROOFS = 256;
    private static final long PROOF_TTL_MS = 12L * 60L * 60L * 1000L;

    private final Context context;
    private final ContentResolver resolver;
    private final File file;
    private final File backupFile;
    private final File tempFile;
    private final File tempBackupFile;
    private final File epochFile;
    private final File tempEpochFile;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final LinkedHashMap<String, Proof> proofs = new LinkedHashMap<String, Proof>(32, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Proof> eldest) {
            return size() > MAX_PROOFS;
        }
    };

    public StoryStore(Context context) {
        this.context = context.getApplicationContext();
        this.resolver = this.context.getContentResolver();
        File dir = this.context.getNoBackupFilesDir();
        this.file = new File(dir, FILE_NAME);
        this.backupFile = new File(dir, FILE_NAME + ".bak");
        this.tempFile = new File(dir, FILE_NAME + ".tmp");
        this.tempBackupFile = new File(dir, FILE_NAME + ".bak.tmp");
        this.epochFile = new File(dir, FILE_NAME + ".epoch");
        this.tempEpochFile = new File(dir, FILE_NAME + ".epoch.tmp");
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

    /**
     * 旧版纯视频清理接口缺少卷库版本、行代次、故事 rid 和修订号，无法证明要删的是哪一条故事。
     * 保留签名用于兼容，但不再执行任何删除；MainActivity 使用带完整绑定的重载。
     */
    public void forgetDeleted(final String vol, final long rawId, final String rel,
                              final String name, final long size, final long taken,
                              final long added, final String mime) {
        // 故意不执行删除：仅有旧媒体属性时证据不足，应保留故事。
    }

    public void forgetDeleted(final String vol, final long rawId, final String rel,
                              final String name, final long size, final long taken,
                              final long added, final String mime,
                              final long genAdded, final long genModified,
                              final String volumeVersion, final String storyRid,
                              final long storyRev) {
        if (vol == null || vol.isEmpty() || rawId <= 0) return;
        if (name == null || name.isEmpty() || size < 0 || taken < 0 || added < 0) return;
        if (genAdded < 0 || genModified < 0 || volumeVersion == null || volumeVersion.isEmpty()) return;
        if (storyRid == null || storyRid.isEmpty() || storyRev <= 0) return;
        try {
            Future<?> done = io.submit(new Runnable() {
                @Override public void run() {
                    try {
                        Loaded loaded = load();
                        if (loaded == null) return;
                        String key = keyOfRaw(vol, rawId);
                        JSONObject rec = loaded.stories.optJSONObject(key);
                        if (rec == null || !completeRecord(rec)) return;
                        if (!storyRid.equals(rec.optString("rid", ""))) return;
                        if (rec.optLong("rev", -1L) != storyRev) return;
                        if (!matchesSnapshot(rec, vol, rawId, rel, name, size, taken, added, mime,
                                genAdded, genModified, volumeVersion)) return;
                        loaded.stories.remove(key);
                        if (!writeRoot(loaded.root)) loaded.stories.put(key, rec);
                    } catch (Throwable ignored) {}
                }
            });
            done.get(3, TimeUnit.SECONDS);
        } catch (Throwable ignored) {}
    }

    /**
     * 移入系统回收站前固定当前故事记录。仅当当前活动记录与本快照完全一致时返回
     * "rid\nrev"；证据不足、已隔离或记录仍在变化时返回 null。
     */
    public String bindForPurge(final String vol, final long rawId, final String rel,
                               final String name, final long size, final long taken,
                               final long added, final String mime,
                               final long genAdded, final long genModified,
                               final String volumeVersion) {
        if (vol == null || vol.isEmpty() || rawId <= 0) return null;
        if (name == null || name.isEmpty() || size < 0 || taken < 0 || added < 0) return null;
        if (genAdded < 0 || genModified < 0 || volumeVersion == null || volumeVersion.isEmpty()) return null;
        try {
            Future<String> done = io.submit(new Callable<String>() {
                @Override public String call() {
                    try {
                        Loaded loaded = load();
                        if (loaded == null) return null;
                        JSONObject rec = loaded.stories.optJSONObject(keyOfRaw(vol, rawId));
                        if (rec == null || !completeRecord(rec)) return null;
                        String rid = rec.optString("rid", "");
                        long rev = rec.optLong("rev", -1L);
                        if (rid.isEmpty() || rev <= 0) return null;
                        if (!matchesSnapshot(rec, vol, rawId, rel, name, size, taken, added, mime,
                                genAdded, genModified, volumeVersion)) return null;
                        return rid + "\n" + rev;
                    } catch (Throwable ignored) { return null; }
                }
            });
            return done.get(3, TimeUnit.SECONDS);
        } catch (Throwable ignored) { return null; }
    }

    /**
     * 在移入回收站（active=true）或恢复（active=false）前固定故事绑定。
     * 返回 JSON 字符串（rid/rev/ga/gm/gv），失败或没有故事时返回空串。
     */
    public String captureBinding(final String vol, final long rawId, final boolean active) {
        if (vol == null || vol.isEmpty() || rawId <= 0) return "";
        try {
            Future<String> done = io.submit(new Callable<String>() {
                @Override public String call() {
                    try {
                        Loaded loaded = load();
                        if (loaded == null) return "";
                        JSONObject rec = loaded.stories.optJSONObject(keyOfRaw(vol, rawId));
                        if (rec == null || !completeRecord(rec)) return "";
                        Row row = queryRow(vol, rawId, !active);
                        if (row == null) return "";
                        if (active) {
                            String sha;
                            try { sha = fullSha256(vol, rawId, row.identity.size); }
                            catch (Throwable t) { return ""; }
                            if (!recMatchesRow(rec, row, sha)) return "";
                        } else if (!recMatchesMeta(rec, row)) {
                            return "";
                        }
                        String rid = rec.optString("rid", "");
                        long rev = rec.optLong("rev", -1L);
                        if (rid.isEmpty() || rev <= 0) return "";
                        JSONObject b = new JSONObject();
                        b.put("rid", rid);
                        b.put("rev", rev);
                        b.put("ga", rec.optLong("ga", -1L));
                        b.put("gm", rec.optLong("gm", -1L));
                        b.put("gv", rec.optString("gv", ""));
                        return b.toString();
                    } catch (Throwable t) { return ""; }
                }
            });
            String out = done.get(3, TimeUnit.SECONDS);
            return out == null ? "" : out;
        } catch (Throwable t) {
            return "";
        }
    }

    /**
     * 回收站状态变化后，若媒体身份未变而生成代次/卷库版本变化，更新故事绑定的代次。
     * 只在故事 rid/rev 与旧代次仍和绑定时一致时执行，避免把迟到结果套到新记录上。
     */
    public void syncAfterMediaStateChange(final String bindingJson, final String vol, final long rawId) {
        if (bindingJson == null || bindingJson.isEmpty() || vol == null || vol.isEmpty() || rawId <= 0) return;
        try {
            Future<Boolean> done = io.submit(new Callable<Boolean>() {
                @Override public Boolean call() {
                    try {
                        JSONObject b = new JSONObject(bindingJson);
                        String rid = b.optString("rid", "");
                        long rev = b.optLong("rev", -1L);
                        long ga = b.optLong("ga", -1L);
                        long gm = b.optLong("gm", -1L);
                        String gv = b.optString("gv", "");
                        if (rid.isEmpty() || rev <= 0) return Boolean.FALSE;
                        Loaded loaded = load();
                        if (loaded == null) return Boolean.FALSE;
                        String key = keyOfRaw(vol, rawId);
                        JSONObject rec = loaded.stories.optJSONObject(key);
                        if (rec == null || !completeRecord(rec)) return Boolean.FALSE;
                        if (!rid.equals(rec.optString("rid", "")) || rec.optLong("rev", -1L) != rev) return Boolean.FALSE;
                        if (rec.optLong("ga", -1L) != ga || rec.optLong("gm", -1L) != gm
                                || !gv.equals(rec.optString("gv", ""))) return Boolean.FALSE;
                        Row row = queryRow(vol, rawId, true);
                        if (row == null || !recMatchesMeta(rec, row)) return Boolean.FALSE;
                        if (row.ga == ga && row.gm == gm && row.gv.equals(gv)) return Boolean.TRUE;
                        long oldGa = rec.optLong("ga", -1L);
                        long oldGm = rec.optLong("gm", -1L);
                        String oldGv = rec.optString("gv", "");
                        rec.put("ga", row.ga);
                        rec.put("gm", row.gm);
                        rec.put("gv", row.gv);
                        if (!writeRoot(loaded.root)) {
                            rec.put("ga", oldGa);
                            rec.put("gm", oldGm);
                            rec.put("gv", oldGv);
                            return Boolean.FALSE;
                        }
                        return Boolean.TRUE;
                    } catch (Throwable t) {
                        return Boolean.FALSE;
                    }
                }
            });
            done.get(3, TimeUnit.SECONDS);
        } catch (Throwable ignored) {}
    }

    private static boolean matchesSnapshot(JSONObject rec, String vol, long rawId,
                                           String rel, String name, long size, long taken,
                                           long added, String mime, long genAdded,
                                           long genModified, String volumeVersion) {
        if (rec == null) return false;
        try {
            return StoryIdentity.matches(
                    rec.optString("vol", ""), rec.optLong("rowId", -1L), rec.optLong("size", -1L),
                    rec.optLong("taken", -1L), rec.optLong("added", -1L), rec.optString("mime", ""),
                    rec.optString("nameHash", ""), rec.optString("pathHash", ""),
                    vol, rawId, size, taken, added, mime,
                    sha256Hex(name), sha256Hex(rel == null ? "" : rel),
                    rec.optLong("ga", -1L), rec.optLong("gm", -1L), rec.optString("gv", ""),
                    genAdded, genModified, volumeVersion);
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
    }

    private static class Row {
        final long rawId;
        final Identity identity;
        final String mime;
        final long taken;
        final long added;
        final int w;
        final int h;
        final long ga;
        final long gm;
        final String gv;

        Row(long rawId, Identity identity, String mime, long taken, long added, int w, int h,
            long ga, long gm, String gv) {
            this.rawId = rawId;
            this.identity = identity;
            this.mime = mime;
            this.taken = taken;
            this.added = added;
            this.w = w;
            this.h = h;
            this.ga = ga;
            this.gm = gm;
            this.gv = gv == null ? "" : gv;
        }
    }

    private static class Proof {
        final String token;
        final String vol;
        final long rawId;
        final String sha;
        final long ga;
        final long gm;
        final String gv;
        final String rid;
        final long createdAt;

        Proof(String token, String vol, long rawId, String sha, long ga, long gm, String gv,
              String rid, long createdAt) {
            this.token = token;
            this.vol = vol;
            this.rawId = rawId;
            this.sha = sha == null ? "" : sha;
            this.ga = ga;
            this.gm = gm;
            this.gv = gv == null ? "" : gv;
            this.rid = rid;
            this.createdAt = createdAt;
        }
    }

    private Proof issueProof(Row row, String sha, String rid) {
        long now = System.currentTimeMillis();
        pruneProofs(now);
        String token = UUID.randomUUID().toString().replace("-", "");
        Proof p = new Proof(token, row.identity.vol, row.rawId, sha, row.ga, row.gm, row.gv, rid, now);
        proofs.put(token, p);
        return p;
    }

    private void pruneProofs(long now) {
        Iterator<Map.Entry<String, Proof>> it = proofs.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<String, Proof> e = it.next();
            if (now - e.getValue().createdAt > PROOF_TTL_MS) it.remove();
        }
    }

    private Proof validProof(String token, Row row, String sha, String rid, boolean allowEmptySha) {
        if (token == null || token.isEmpty()) return null;
        Proof p = proofs.get(token);
        if (p == null) return null;
        long now = System.currentTimeMillis();
        if (now - p.createdAt > PROOF_TTL_MS) {
            proofs.remove(token);
            return null;
        }
        if (!p.vol.equals(row.identity.vol) || p.rawId != row.rawId) return null;
        if (p.ga != row.ga || p.gm != row.gm || !p.gv.equals(row.gv)) return null;
        if (rid == null || rid.isEmpty() || !p.rid.equals(rid)) return null;
        if (p.sha.isEmpty()) {
            return allowEmptySha ? p : null;
        }
        if (!p.sha.equals(sha)) return null;
        return p;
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
            if (row.ga < 0 || row.gm < 0 || row.gv.isEmpty()) {
                return fail(res, "unavailable", "当前设备无法确认这张照片的版本信息");
            }

            String sha = "";
            if (rec != null) {
                try {
                    sha = fullSha256(vol, row.rawId, row.identity.size);
                } catch (SecurityException se) {
                    return fail(res, "no_permission", "未获得读取这张照片的权限");
                } catch (Throwable t) {
                    return fail(res, "unavailable", "暂时无法核对这张照片的内容，故事已保留");
                }
                if (!recMatchesRow(rec, row, sha)) {
                    if (!quarantineRecord(loaded, key, rec)) {
                        return fail(res, "unavailable", "这张照片的内容与记录不符，旧故事暂时无法隔离");
                    }
                    rec = null;
                    sha = "";
                }
            }
            if (!row.identity.equalsIdentity(asked)) {
                return fail(res, "identity_changed", "这张照片的信息已经变化，未读取或写入故事");
            }

            if ("get".equals(op)) {
                if (rec == null) {
                    String rid = newRid();
                    Proof p = issueProof(row, "", rid);
                    res.put("ok", true);
                    res.put("status", "empty");
                    res.put("exists", false);
                    res.put("rev", 0);
                    res.put("rid", rid);
                    res.put("proof", p.token);
                    return res.toString();
                }
                long rev = rec.optLong("rev", 0L);
                String rid = rec.optString("rid", "");
                if (rid.isEmpty() || rev <= 0) {
                    return fail(res, "unavailable", "故事记录不完整，暂时无法读取");
                }
                Proof p = issueProof(row, sha, rid);
                res.put("ok", true);
                res.put("status", "stored");
                res.put("exists", true);
                res.put("rev", rev);
                res.put("updatedAt", rec.optLong("updatedAt", 0L));
                res.put("text", rec.optString("text", ""));
                res.put("rid", rid);
                res.put("proof", p.token);
                return res.toString();
            }

            String proofToken = req.optString("proof", "");
            String rid = req.optString("rid", "");
            long expectedRev = req.optLong("expectedRev", -1L);
            if (proofToken.isEmpty() || rid.isEmpty() || expectedRev < 0) {
                return fail(res, "stale", "故事会话凭据缺失，请关闭后重新打开");
            }
            Proof proof = validProof(proofToken, row, sha, rid, rec == null);
            if (proof == null) {
                return fail(res, "stale", "故事会话已失效，请关闭后重新打开");
            }

            if ("save".equals(op)) {
                String text = req.has("text") && !req.isNull("text") ? req.optString("text", "") : null;
                String normalized = normalizeText(text);
                if (normalized == null) {
                    return fail(res, "invalid", "故事包含不支持的字符，请修改后再保存");
                }
                if (isBlank(normalized)) {
                    return fail(res, "invalid", "故事内容不能为空；已有故事请使用删除故事");
                }
                if (normalized.codePointCount(0, normalized.length()) > MAX_TEXT_CHARS) {
                    return fail(res, "invalid", "故事最多 " + MAX_TEXT_CHARS + " 个字");
                }
                if (normalized.getBytes(StandardCharsets.UTF_8).length > MAX_TEXT_BYTES) {
                    return fail(res, "invalid", "故事内容过长");
                }
                if (rec != null) {
                    if (!rid.equals(rec.optString("rid", ""))) {
                        return fail(res, "stale", "故事记录已更新，请关闭后重新打开");
                    }
                    long rev = rec.optLong("rev", 0L);
                    if (expectedRev != rev) return failConflict(res, rec, "故事已被更新，请重新打开查看");
                    long nextRev = rev + 1;
                    long now = System.currentTimeMillis();
                    JSONObject out;
                    try {
                        out = buildRecord(row, normalized, nextRev, sha, rid,
                                rec.optLong("createdAt", now), now);
                    } catch (Throwable t) {
                        return fail(res, "error", "故事处理失败");
                    }
                    stories.put(key, out);
                    if (!writeRoot(loaded.root)) {
                        stories.put(key, rec);
                        return fail(res, "write_failed", "保存失败，原故事未被修改");
                    }
                    return afterSave(loaded, key, out, res, row, normalized, nextRev, rid, proof);
                }
                if (!proof.sha.isEmpty()) {
                    return fail(res, "stale", "故事记录已变化，请关闭后重新打开");
                }
                if (expectedRev != 0L) {
                    return fail(res, "conflict", "故事已被更新，请重新打开查看");
                }
                try {
                    sha = fullSha256(vol, row.rawId, row.identity.size);
                } catch (SecurityException se) {
                    return fail(res, "no_permission", "未获得读取这张照片的权限");
                } catch (Throwable t) {
                    return fail(res, "unavailable", "暂时无法核对这张照片的内容，故事未写入");
                }
                long now = System.currentTimeMillis();
                JSONObject out;
                try {
                    out = buildRecord(row, normalized, 1L, sha, rid, now, now);
                } catch (Throwable t) {
                    return fail(res, "error", "故事处理失败");
                }
                stories.put(key, out);
                if (!writeRoot(loaded.root)) {
                    stories.remove(key);
                    return fail(res, "write_failed", "保存失败，故事未被写入");
                }
                return afterSave(loaded, key, out, res, row, normalized, 1L, rid, proof);
            }

            if ("delete".equals(op)) {
                if (rec == null) {
                    if (!proof.sha.isEmpty()) {
                        return fail(res, "stale", "故事记录已变化，请关闭后重新打开");
                    }
                    if (expectedRev != 0L) return fail(res, "conflict", "故事已被更新，请重新打开再试");
                    res.put("ok", true);
                    res.put("status", "empty");
                    res.put("exists", false);
                    res.put("rev", 0);
                    res.put("rid", rid);
                    return res.toString();
                }
                if (!rid.equals(rec.optString("rid", ""))) {
                    return fail(res, "stale", "故事记录已更新，请关闭后重新打开");
                }
                long rev = rec.optLong("rev", 0L);
                if (expectedRev != rev) {
                    return failConflict(res, rec, "故事已被更新，请重新打开再试");
                }
                stories.remove(key);
                if (!writeRoot(loaded.root)) {
                    stories.put(key, rec);
                    return fail(res, "write_failed", "删除失败，原故事仍保留");
                }
                res.put("ok", true);
                res.put("status", "deleted");
                res.put("exists", false);
                res.put("rev", 0);
                res.put("rid", rid);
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

    private String afterSave(Loaded loaded, String key, JSONObject out, JSONObject res,
                             Row row, String text, long rev, String rid, Proof proof) {
        if (!rowStillSame(row)) {
            if (quarantineRecord(loaded, key, out)) {
                return fail(res, "identity_changed", "保存时照片发生变化，故事已隔离，未绑定到新照片");
            }
            loaded.stories.remove(key);
            if (writeRoot(loaded.root)) {
                return fail(res, "identity_changed", "保存时照片发生变化，故事未绑定到新照片");
            }
            try {
                loaded.stories.put(key, out);
            } catch (Throwable ignored) {}
            return fail(res, "unavailable", "保存后照片状态变化且记录无法保存，请重新打开");
        }
        try {
            res.put("ok", true);
            res.put("status", "saved");
            res.put("rev", rev);
            res.put("updatedAt", out.optLong("updatedAt", 0L));
            res.put("text", text);
            res.put("rid", rid);
            Proof next = issueProof(row, out.optString("sha", ""), rid);
            res.put("proof", next.token);
        } catch (Throwable ignored) {}
        return res.toString();
    }

    private static String keyOf(String vol, long id) {
        return keyOfRaw(vol, id >> 1);
    }

    private static String keyOfRaw(String vol, long rawId) {
        return vol + ":i:" + rawId;
    }

    private static String newRid() {
        return UUID.randomUUID().toString().replace("-", "");
    }

    private static boolean completeRecord(JSONObject rec) {
        if (rec == null) return false;
        try {
            return "i".equals(rec.optString("t", ""))
                    && !rec.optString("vol", "").isEmpty()
                    && rec.optLong("rowId", -1L) > 0
                    && !rec.optString("nameHash", "").isEmpty()
                    && !rec.optString("pathHash", "").isEmpty()
                    && rec.optLong("size", -1L) >= 0
                    && rec.optLong("taken", -1L) >= 0
                    && rec.optLong("added", -1L) >= 0
                    && rec.optInt("w", -1) >= 0
                    && rec.optInt("h", -1) >= 0
                    && !rec.optString("mime", "").isEmpty()
                    && rec.optLong("ga", -1L) >= 0
                    && rec.optLong("gm", -1L) >= 0
                    && !rec.optString("gv", "").isEmpty()
                    && rec.optString("sha", "").length() == 64
                    && !rec.optString("rid", "").isEmpty()
                    && rec.optLong("rev", -1L) > 0
                    && rec.has("text") && !rec.isNull("text");
        } catch (Throwable t) {
            return false;
        }
    }

    private boolean recMatchesRow(JSONObject rec, Row row, String sha) {
        if (!recMatchesIdentity(rec, row, true)) return false;
        try {
            return sha.equals(rec.optString("sha", ""));
        } catch (Throwable t) {
            return false;
        }
    }

    private boolean recMatchesMeta(JSONObject rec, Row row) {
        return recMatchesIdentity(rec, row, false);
    }

    private boolean recMatchesIdentity(JSONObject rec, Row row, boolean includeGens) {
        if (!completeRecord(rec)) return false;
        try {
            long recGa = rec.optLong("ga", -1L);
            long recGm = rec.optLong("gm", -1L);
            String recGv = rec.optString("gv", "");
            return StoryIdentity.matches(
                    rec.optString("vol", ""), rec.optLong("rowId", -1L), rec.optLong("size", -1L),
                    rec.optLong("taken", -1L), rec.optLong("added", -1L), rec.optString("mime", ""),
                    rec.optString("nameHash", ""), rec.optString("pathHash", ""),
                    row.identity.vol, row.rawId, row.identity.size, row.taken, row.added,
                    row.mime, sha256Hex(row.identity.name), sha256Hex(row.identity.rel),
                    recGa, recGm, recGv,
                    includeGens ? row.ga : recGa,
                    includeGens ? row.gm : recGm,
                    includeGens ? row.gv : recGv);
        } catch (Throwable t) {
            return false;
        }
    }

    /** 读取图片流全部字节并核对大小；短读、超读或异常都视为无法确认内容。 */
    private String fullSha256(String vol, long rawId, long expectedSize) throws Exception {
        Uri uri = ContentUris.withAppendedId(MediaStore.Images.Media.getContentUri(vol), rawId);
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = resolver.openInputStream(uri);
        if (in == null) throw new IOException("no stream");
        long total = 0;
        byte[] buf = new byte[64 * 1024];
        try {
            int zeroReads = 0;
            while (true) {
                int n = in.read(buf);
                if (n < 0) break;
                if (n == 0) {
                    if (++zeroReads > 1024) throw new IOException("stalled stream");
                    continue;
                }
                zeroReads = 0;
                total += n;
                if (total > expectedSize) throw new IOException("size mismatch");
                md.update(buf, 0, n);
            }
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
        if (total != expectedSize) throw new IOException("size mismatch");
        return hex(md.digest());
    }

    private static String hex(byte[] out) {
        StringBuilder sb = new StringBuilder(out.length * 2);
        for (byte x : out) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    private static String normalizeText(String raw) {
        if (raw == null) return null;
        StringBuilder b = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); ) {
            char c = raw.charAt(i);
            if (c == '\r') {
                b.append('\n');
                i++;
                if (i < raw.length() && raw.charAt(i) == '\n') i++;
                continue;
            }
            int cp = raw.codePointAt(i);
            int n = Character.charCount(cp);
            if (cp == '\n' || cp == '\t') {
                b.appendCodePoint(cp);
            } else if (cp < 0x20 || cp == 0x7f || (cp >= 0x80 && cp <= 0x9f)) {
                return null;
            } else {
                b.appendCodePoint(cp);
            }
            i += n;
        }
        return b.toString();
    }

    private static boolean isBlank(String s) {
        for (int i = 0; i < s.length(); ) {
            int cp = s.codePointAt(i);
            if (!(Character.isWhitespace(cp) || Character.isSpaceChar(cp) || cp == 0xfeff)) return false;
            i += Character.charCount(cp);
        }
        return true;
    }

    private JSONObject buildRecord(Row row, String text, long rev, String sha, String rid,
                                   long createdAt, long now) throws Exception {
        JSONObject o = new JSONObject();
        o.put("vol", row.identity.vol);
        o.put("t", "i");
        o.put("rowId", row.rawId);
        o.put("text", text);
        o.put("rev", rev);
        o.put("rid", rid);
        o.put("size", row.identity.size);
        o.put("taken", row.taken);
        o.put("added", row.added);
        o.put("w", row.w);
        o.put("h", row.h);
        o.put("mime", row.mime);
        o.put("nameHash", sha256Hex(row.identity.name));
        o.put("pathHash", sha256Hex(row.identity.rel));
        o.put("ga", row.ga);
        o.put("gm", row.gm);
        o.put("gv", row.gv);
        o.put("sha", sha);
        o.put("createdAt", createdAt);
        o.put("updatedAt", now);
        return o;
    }

    private static String sha256Hex(String s) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        return hex(md.digest((s == null ? "" : s).getBytes(StandardCharsets.UTF_8)));
    }

    private boolean rowStillSame(Row before) {
        try {
            Row now = queryRow(before.identity.vol, before.rawId);
            if (now == null) return false;
            return now.identity.equalsIdentity(before.identity)
                    && now.taken == before.taken && now.added == before.added
                    && now.mime.equals(before.mime)
                    && now.w == before.w && now.h == before.h
                    && now.ga == before.ga && now.gm == before.gm
                    && now.gv.equals(before.gv);
        } catch (Throwable t) {
            return false;
        }
    }

    private boolean quarantineRecord(Loaded loaded, String key, JSONObject rec) {
        if (rec == null) return true;
        String qk = key + "|" + rec.optString("rid", "legacy") + "|" + System.currentTimeMillis()
                + "|" + (loaded.quarantine.length() + 1);
        try {
            loaded.quarantine.put(qk, new JSONObject(rec.toString()));
            loaded.stories.remove(key);
            if (!writeRoot(loaded.root)) {
                loaded.stories.put(key, rec);
                loaded.quarantine.remove(qk);
                return false;
            }
            return true;
        } catch (Throwable t) {
            loaded.quarantine.remove(qk);
            return false;
        }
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
            res.put("rid", rec.optString("rid", ""));
        } catch (Throwable ignored) {}
        return res.toString();
    }

    private static class Loaded {
        final JSONObject root;
        final JSONObject stories;
        final JSONObject quarantine;
        final long epoch;
        Loaded(JSONObject root, JSONObject stories, JSONObject quarantine, long epoch) {
            this.root = root;
            this.stories = stories;
            this.quarantine = quarantine;
            this.epoch = epoch;
        }
    }

    private Loaded load() {
        long marker = readEpochMarker();
        if (!file.exists()) {
            Loaded b = parseFile(backupFile);
            if (b != null && (marker < 0 || b.epoch >= marker)) {
                writeRoot(b.root);
                return b;
            }
            if (b != null) return null;
            if (marker >= 0) return null;
            try {
                JSONObject root = new JSONObject();
                root.put("version", SCHEMA_VERSION);
                root.put("epoch", 0);
                root.put("stories", new JSONObject());
                root.put("quarantine", new JSONObject());
                return new Loaded(root, root.getJSONObject("stories"), root.getJSONObject("quarantine"), 0L);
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
        if (backup != null && (marker < 0 || backup.epoch >= marker)) {
            writeRoot(backup.root);
            return backup;
        }
        return null;
    }

    private long readEpochMarker() {
        try {
            if (!epochFile.exists()) return -1L;
            String s = new String(Files.readAllBytes(epochFile.toPath()), StandardCharsets.UTF_8).trim();
            long v = Long.parseLong(s);
            return v > 0 ? v : -1L;
        } catch (Throwable t) {
            return -1L;
        }
    }

    private Loaded parseFile(File f) {
        try {
            if (!f.exists()) return null;
            String s = new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
            JSONObject root = new JSONObject(s);
            JSONObject stories = root.optJSONObject("stories");
            if (stories == null) return null;
            JSONObject quarantine = root.optJSONObject("quarantine");
            if (quarantine == null) {
                quarantine = new JSONObject();
                root.put("quarantine", quarantine);
            }
            if (root.optInt("version", 1) < SCHEMA_VERSION) root.put("version", SCHEMA_VERSION);
            long epoch = Math.max(0L, root.optLong("epoch", 0L));
            return new Loaded(root, stories, quarantine, epoch);
        } catch (Throwable t) {
            return null;
        }
    }

    private static void writeTemp(File f, byte[] bytes) throws IOException {
        FileOutputStream fos = new FileOutputStream(f);
        try {
            fos.write(bytes);
            fos.getFD().sync();
        } finally {
            try { fos.close(); } catch (Throwable ignored) {}
        }
    }

    private static void moveReplace(File from, File to) throws IOException {
        try {
            Files.move(from.toPath(), to.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(from.toPath(), to.toPath(), StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private boolean writeRoot(JSONObject root) {
        long prevEpoch = root.optLong("epoch", 0L);
        long nextEpoch = prevEpoch + 1L;
        try {
            root.put("epoch", nextEpoch);
            byte[] mainBytes = root.toString().getBytes(StandardCharsets.UTF_8);
            byte[] epochBytes = Long.toString(nextEpoch).getBytes(StandardCharsets.UTF_8);
            writeTemp(tempFile, mainBytes);
            writeTemp(tempBackupFile, mainBytes);
            writeTemp(tempEpochFile, epochBytes);
            try {
                moveReplace(tempFile, file);
            } catch (Throwable t) {
                cleanupTemps();
                root.put("epoch", prevEpoch);
                return false;
            }
            boolean backupOk = true;
            try {
                moveReplace(tempBackupFile, backupFile);
            } catch (Throwable t) {
                backupOk = false;
                try { if (backupFile.exists()) backupFile.delete(); } catch (Throwable ignored) {}
            }
            try {
                moveReplace(tempEpochFile, epochFile);
            } catch (Throwable ignored) {}
            cleanupTemps();
            return true;
        } catch (Throwable t) {
            cleanupTemps();
            try { root.put("epoch", prevEpoch); } catch (Throwable ignored) {}
            return false;
        }
    }

    private void cleanupTemps() {
        try { if (tempFile.exists()) tempFile.delete(); } catch (Throwable ignored) {}
        try { if (tempBackupFile.exists()) tempBackupFile.delete(); } catch (Throwable ignored) {}
        try { if (tempEpochFile.exists()) tempEpochFile.delete(); } catch (Throwable ignored) {}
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

    private Row queryRow(String vol, long rawId) {
        return queryRow(vol, rawId, false);
    }

    private Row queryRow(String vol, long rawId, boolean includeTrash) {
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
                MediaStore.MediaColumns.HEIGHT,
                MediaStore.MediaColumns.GENERATION_ADDED,
                MediaStore.MediaColumns.GENERATION_MODIFIED
        };
        Cursor c = null;
        try {
            String selection = MediaStore.MediaColumns._ID + "=? AND "
                    + MediaStore.MediaColumns.IS_PENDING + "=0"
                    + (includeTrash ? "" : " AND " + MediaStore.MediaColumns.IS_TRASHED + "=0");
            c = resolver.query(uri, proj, selection,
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
            int iGa = c.getColumnIndex(MediaStore.MediaColumns.GENERATION_ADDED);
            int iGm = c.getColumnIndex(MediaStore.MediaColumns.GENERATION_MODIFIED);
            String name = iName >= 0 && !c.isNull(iName) ? c.getString(iName) : "";
            long size = iSize >= 0 && !c.isNull(iSize) ? c.getLong(iSize) : -1L;
            long taken = iTaken >= 0 && !c.isNull(iTaken) ? c.getLong(iTaken) : -1L;
            long added = iAdded >= 0 && !c.isNull(iAdded) ? c.getLong(iAdded) : -1L;
            String rel = iRel >= 0 && !c.isNull(iRel) ? c.getString(iRel) : "";
            String v = iVol >= 0 && !c.isNull(iVol) ? c.getString(iVol) : "";
            if (v == null || v.isEmpty()) v = vol;
            String mime = iMime >= 0 && !c.isNull(iMime) ? c.getString(iMime) : "";
            int w = iW >= 0 && !c.isNull(iW) ? c.getInt(iW) : 0;
            int h = iH >= 0 && !c.isNull(iH) ? c.getInt(iH) : 0;
            long ga = iGa >= 0 && !c.isNull(iGa) ? c.getLong(iGa) : -1L;
            long gm = iGm >= 0 && !c.isNull(iGm) ? c.getLong(iGm) : -1L;
            if (mime == null || mime.isEmpty()) mime = "image/*";
            if (name == null || name.isEmpty() || size < 0 || taken < 0 || added < 0) return null;
            long date = taken > 0 ? taken : added * 1000L;
            String gv = "";
            try {
                String tmp = MediaStore.getVersion(context, v);
                if (tmp != null) gv = tmp;
            } catch (Throwable ignored) {}
            return new Row(rawId, new Identity(v, rel, name, size, date), mime, taken, added,
                    Math.max(0, w), Math.max(0, h), ga, gm, gv);
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
        }
    }
}
