package com.self.albumclean;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Display hints for confirmed, separate live-photo companions only. Never use a
 * hit to authorize media operations, play a file, or clear an unresolved guard.
 * One active index per app process. Run begin/finish/clear on a worker thread.
 */
final class LivePairCache {
    // Bump when pairing rules, header detection or key encoding changes.
    private static final int FORMAT = 0x4c504301; // LPC 1
    private static final int DIGEST = 32;
    private static final int HEADER = 8;
    static final int LIMIT = 16384;
    private static final String NAME = "live-pairs-v1.bin";
    private static Object generation;
    private static boolean ignoreDisk;

    private LivePairCache() {}

    /** uid is the existing packed id (photo even, video odd). Times as in MediaStore. */
    static final class Row {
        final long uid, size, takenMs, durationMs, modifiedSec, addedGen, modifiedGen;
        final String volume, path, name, mime;

        Row(long uid, String volume, String path, String name, String mime,
                long size, long takenMs, long durationMs, long modifiedSec,
                long addedGen, long modifiedGen) {
            this.uid = uid;
            this.volume = volume;
            this.path = path;
            this.name = name;
            this.mime = mime;
            this.size = size;
            this.takenMs = takenMs;
            this.durationMs = durationMs;
            this.modifiedSec = modifiedSec;
            this.addedGen = addedGen;
            this.modifiedGen = modifiedGen;
        }

        private boolean valid(boolean video) {
            if (uid < 2 || (uid & 1L) != (video ? 1L : 0L) || size <= 0 || takenMs <= 0
                    || modifiedSec <= 0 || addedGen <= 0 || modifiedGen < addedGen
                    || blank(volume) || blank(path) || blank(name) || blank(mime)
                    || mime.contains("*") || name.lastIndexOf('.') <= 0) return false;
            String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            if (video) return durationMs > 0 && durationMs <= 15000 && mime.startsWith("video/")
                    && (ext.equals("mp4") || ext.equals("mov"));
            return durationMs == 0 && mime.startsWith("image/")
                    && (ext.equals("jpg") || ext.equals("jpeg"));
        }

        private String stem() {
            return name.substring(0, name.lastIndexOf('.')).toLowerCase(Locale.ROOT);
        }

        private void write(DataOutputStream out) throws IOException {
            out.writeLong(uid);
            out.writeUTF(volume);
            out.writeUTF(path);
            out.writeUTF(name);
            out.writeUTF(mime);
            out.writeLong(size);
            out.writeLong(takenMs);
            out.writeLong(durationMs);
            out.writeLong(modifiedSec);
            out.writeLong(addedGen);
            out.writeLong(modifiedGen);
        }
    }

    static final class Key {
        private final Object token;
        private final ByteBuffer digest;
        private final long videoId;

        private Key(Object token, byte[] hash, long videoId) {
            this.token = token;
            digest = ByteBuffer.wrap(hash).asReadOnlyBuffer();
            this.videoId = videoId;
        }
    }

    private static boolean blank(String s) {
        return s == null || s.trim().isEmpty();
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    /** Invalidate callbacks immediately on index/permission changes, before dispatching more work. */
    static synchronized void cancel() {
        generation = null;
    }

    /** dir is a dedicated app-private no-backup directory or getNoBackupFilesDir(). */
    static synchronized void clear(File dir) {
        generation = null;
        ignoreDisk = true;
        if (dir == null) return;
        try {
            Path file = dir.toPath().resolve(NAME);
            Files.deleteIfExists(file);
            Files.deleteIfExists(tmp(file));
        } catch (IOException | SecurityException ignored) {
            // The next successful full scan can replace an inaccessible snapshot.
        }
    }

    static synchronized Scan begin(File dir, boolean enabled, String permission) {
        if (!enabled || !"full".equals(permission) || dir == null) {
            clear(dir);
            return new Scan(null, null, new HashSet<>());
        }
        generation = new Object();
        Path file = dir.toPath().resolve(NAME);
        return new Scan(generation, file, ignoreDisk ? new HashSet<>() : read(file));
    }

    static final class Scan {
        private final Object token;
        private final Path file;
        private final Set<ByteBuffer> previous;
        private final Set<ByteBuffer> next = new HashSet<>();

        private Scan(Object token, Path file, Set<ByteBuffer> previous) {
            this.token = token;
            this.file = file;
            this.previous = previous;
        }

        private boolean active() {
            return token != null && token == generation;
        }

        /** Pass this index's complete reciprocal maps from rebuildLivePairs, never old maps.
         * null means bypass the cache and use the normal guarded detection path. */
        Key key(Row photo, Row video, String volumeVersion,
                Map<Long, Long> videoByImage, Map<Long, Long> imageByVideo) {
            if (token == null || photo == null || video == null || blank(volumeVersion)
                    || !photo.valid(false) || !video.valid(true)
                    || videoByImage == null || imageByVideo == null
                    || !Long.valueOf(video.uid).equals(videoByImage.get(photo.uid))
                    || !Long.valueOf(photo.uid).equals(imageByVideo.get(video.uid))
                    || !photo.volume.equals(video.volume) || !photo.path.equals(video.path)
                    || !photo.stem().equals(video.stem())
                    || Math.abs(photo.takenMs - video.takenMs) > 5000L) return null;
            // Length-prefixed fields avoid delimiter collisions. Only digests reach disk.
            ByteArrayOutputStream bytes = new ByteArrayOutputStream(256);
            try (DataOutputStream out = new DataOutputStream(bytes)) {
                out.writeInt(FORMAT);
                out.writeUTF(volumeVersion);
                photo.write(out);
                video.write(out);
            } catch (IOException invalidField) {
                return null;
            }
            return new Key(token, sha256().digest(bytes.toByteArray()), video.uid);
        }

        /** Check each currently eligible candidate once. Only current hits survive. */
        boolean hit(Key key) {
            synchronized (LivePairCache.class) {
                if (!active() || key == null || key.token != token
                        || !previous.contains(key.digest)) return false;
                if (next.size() < LIMIT) next.add(key.digest);
                return true;
            }
        }

        /** Call on the original Scan, after verifying both rows again against the
         * current index. A read error, embedded result or mismatched peer is never cached. */
        boolean confirm(Key requested, Key current, boolean headerReadOk,
                String source, long companionId) {
            synchronized (LivePairCache.class) {
                if (!active() || requested == null || current == null
                        || requested.token != token || current.token != token || !headerReadOk
                        || !"paired".equals(source) || current.videoId != companionId
                        || !requested.digest.equals(current.digest) || next.size() >= LIMIT) return false;
                next.add(current.digest);
                return true;
            }
        }

        /** Complete only after a successful enumeration. An interrupted scan calls cancel instead. */
        boolean finish() {
            synchronized (LivePairCache.class) {
                if (!active()) return false;
                generation = null;
                if (!ignoreDisk && next.equals(previous) && !next.isEmpty()) return true;
                ignoreDisk = !write(file, next);
                return !ignoreDisk;
            }
        }
    }

    private static Path tmp(Path file) {
        return file.resolveSibling(NAME + ".tmp");
    }

    private static Set<ByteBuffer> read(Path file) {
        Set<ByteBuffer> rows = new HashSet<>();
        try {
            if (!Files.isRegularFile(file)) return rows;
            long size = Files.size(file);
            if (size < HEADER + DIGEST || size > HEADER + (LIMIT + 1L) * DIGEST) return rows;
            byte[] data = Files.readAllBytes(file);
            if (data.length != size) return rows;
            ByteBuffer in = ByteBuffer.wrap(data);
            if (in.getInt() != FORMAT) return rows;
            int count = in.getInt();
            if (count < 0 || count > LIMIT || size != HEADER + (count + 1L) * DIGEST) return rows;
            MessageDigest check = sha256();
            check.update(data, 0, data.length - DIGEST);
            if (!ByteBuffer.wrap(check.digest()).equals(ByteBuffer.wrap(data, data.length - DIGEST, DIGEST)))
                return rows;
            for (int i = 0; i < count; i++) {
                rows.add(ByteBuffer.wrap(data, HEADER + i * DIGEST, DIGEST).asReadOnlyBuffer());
            }
            if (rows.size() != count) rows.clear();
        } catch (IOException | SecurityException unreadable) {
            rows.clear();
        }
        return rows;
    }

    private static boolean write(Path file, Set<ByteBuffer> rows) {
        Path temp = tmp(file);
        try {
            if (rows.isEmpty()) {
                Files.deleteIfExists(file);
                return true;
            }
            ByteBuffer out = ByteBuffer.allocate(HEADER + (rows.size() + 1) * DIGEST);
            out.putInt(FORMAT).putInt(rows.size());
            for (ByteBuffer hash : rows) out.put(hash.duplicate());
            MessageDigest check = sha256();
            check.update(out.array(), 0, out.position());
            out.put(check.digest());
            Files.write(temp, out.array());
            Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            return true;
        } catch (IOException | SecurityException | UnsupportedOperationException unavailable) {
            return false;
        } finally {
            try { Files.deleteIfExists(temp); } catch (IOException | SecurityException ignored) {}
        }
    }
}
