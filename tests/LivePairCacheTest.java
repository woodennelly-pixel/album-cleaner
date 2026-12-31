package com.self.albumclean;

import static com.self.albumclean.LivePairCache.*;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

public final class LivePairCacheTest {
    private static File dir;
    private static int checks;
    private static final String VOL = "demo-volume", PATH = "demo-folder/", DB = "db-version-1";
    private static final String JPEG = "image/jpeg", MP4 = "video/mp4";
    private static final long TIME = 1700000000000L;
    private static final Row PHOTO = photo(1), VIDEO = video(1);
    private static Scan scan;

    private static void check(boolean ok, String label) {
        checks++;
        if (!ok) throw new AssertionError(label);
    }

    private static Row photo(int i) {
        return new Row(2L*i, VOL, PATH, "demo"+i+".jpg", JPEG, 1024, TIME, 0, 10, 4, 5);
    }

    private static Row video(int i) {
        return new Row(2L*i+1, VOL, PATH, "demo"+i+".mp4", MP4, 2048, TIME+5000, 15000, 10, 4, 5);
    }

    private static Key pair(Row p, Row v, String db) {
        return scan.key(p, v, db, Map.of(p.uid, v.uid), Map.of(v.uid, p.uid));
    }

    private static Key original() { return pair(PHOTO, VIDEO, DB); }

    private static Scan start() { scan = begin(dir, true, "full"); return scan; }

    private static void seed() {
        Scan s = start();
        check(s.confirm(original(), original(), true, "paired", VIDEO.uid), "seed confirmed");
        check(s.finish(), "seed persisted");
    }

    private static void runLibrary(int pairs, int expectedMisses, String label) {
        NativePairs n = new NativePairs();
        for (int i = 1; i <= pairs; i++) {
            n.add(photo(i));
            n.add(video(i));
        }
        for (int i = pairs+1; i <= 10000-pairs; i++) n.add(photo(i));
        n.refresh();
        check(n.liveVideoByImage.size() == pairs, "production pair count");
        Scan s = start();
        int misses = 0;
        for (Map.Entry<Long, Long> entry : n.liveVideoByImage.entrySet()) {
            int i = (int)(entry.getKey()/2);
            Key k = s.key(photo(i), video(i), DB, n.liveVideoByImage, n.liveImageByVideo);
            if (!s.hit(k)) {
                misses++;
                check(s.confirm(k, k, true, "paired", entry.getValue()), "confirmed");
            }
        }
        check(s.finish(), "finish");
        check(misses == expectedMisses, label);
        System.out.println(label + " candidates=" + pairs + " misses=" + misses);
    }

    private static void ambiguity() {
        for (boolean thirdPhoto : new boolean[]{false,true}) {
            seed();
            NativePairs n = new NativePairs();
            n.add(PHOTO);
            n.add(VIDEO);
            n.add(new Row(thirdPhoto ? 6 : 7, VOL, PATH, thirdPhoto ? "DEMO1.jpeg" : "DEMO1.mov",
                    thirdPhoto ? JPEG : "video/quicktime", 2048, TIME, thirdPhoto ? 0 : 5000, 10, 4, 5));
            n.refresh();
            Scan s = start();
            check(n.liveVideoByImage.isEmpty() && n.liveImageByVideo.isEmpty(), "third peer invalidates");
            check(!s.hit(s.key(PHOTO, VIDEO, DB, n.liveVideoByImage, n.liveImageByVideo)), "ambiguous");
            check(s.finish() && !start().hit(original()), "prune disappeared pair");
        }
        seed();
        check(start().finish() && !start().hit(original()), "empty index prunes snapshot");
    }

    private static Row change(Row r, int field) {
        return new Row(field == 0 ? r.uid + 6 : r.uid, field == 1 ? "other" : r.volume,
                field == 2 ? "changed/" : r.path, field == 3 ? r.name.toUpperCase(java.util.Locale.ROOT) : r.name,
                field == 4 ? r.mime + "-new" : r.mime, field == 5 ? r.size + 1 : r.size,
                field == 6 ? TIME + 10 : r.takenMs, field == 7 ? 7000 : r.durationMs,
                field == 8 ? r.modifiedSec + 1 : r.modifiedSec, field == 9 ? 5 : r.addedGen,
                field == 10 ? 9 : r.modifiedGen);
    }

    private static void invalidation() {
        seed();
        Scan s = start();
        check(s.hit(original()), "warm hit");
        for (int field = 0; field <= 10; field++) {
            check(!s.hit(pair(change(PHOTO, field), VIDEO, DB)), "photo field " + field);
            check(!s.hit(pair(PHOTO, change(VIDEO, field), DB)), "video field " + field);
        }
        check(!s.hit(pair(change(PHOTO,1), change(VIDEO,1), DB)), "other volume");
        check(!s.hit(pair(change(PHOTO,2), change(VIDEO,2), DB)), "move both");
        check(!s.hit(pair(PHOTO, VIDEO, "rebuilt")), "rebuilt volume");
        check(pair(PHOTO, VIDEO, "") == null, "missing version");
        check(s.key(PHOTO, VIDEO, DB, Map.of(2L,3L), Map.of(3L,8L)) == null, "one-way");
        check(pair(new Row(2,VOL,PATH,PHOTO.name,JPEG,1024,TIME,0,10,0,0),VIDEO,DB)==null, "missing generations");
        check(pair(new Row(2,VOL,PATH,PHOTO.name,JPEG,1024,TIME-1,0,10,4,5),VIDEO,DB)==null, "5001 ms");
        check(pair(PHOTO,new Row(3,VOL,PATH,VIDEO.name,MP4,2048,TIME,15001,10,4,5),DB)==null, "15001 ms");
        check(pair(PHOTO,new Row(3,VOL,PATH,VIDEO.name,MP4,2048,0,1000,10,4,5),DB)==null, "missing taken");
        for (String scope : new String[]{"partial","none",null,"unknown","full"}) {
            seed();
            Scan old = start();
            Scan blocked = begin(dir, !"full".equals(scope), scope);
            check(!old.hit(original()) && !old.finish(), "prior scan expired");
            check(!blocked.hit(original()) && !blocked.confirm(original(), original(), true,"paired",3), "scope");
            check(!start().hit(original()), "permission reset evicts");
        }
    }

    private static void callbacks() {
        clear(dir);
        Scan old = start();
        Key stale = original();
        Scan current = start();
        check(!current.confirm(stale,original(),true,"paired",3), "old key sent to new scan");
        check(!old.confirm(stale,stale,true,"paired",3) && !old.finish(), "late callback");
        check(!current.confirm(original(),original(),false,"paired",3), "header failed");
        check(!current.confirm(original(),original(),true,"embedded",3), "embedded");
        check(!current.confirm(original(),original(),true,"paired",5), "wrong video");
        check(!current.confirm(original(),null,true,"paired",3), "no longer present");
        check(!current.confirm(original(),pair(change(PHOTO,9),VIDEO,DB),true,"paired",3), "reused id");
        check(current.finish() && !start().hit(original()), "failures never persisted");
        Scan retry = start();
        check(!retry.confirm(original(),original(),false,"paired",3), "no negative entry");
        check(retry.confirm(original(),original(),true,"paired",3) && retry.finish(), "retry");
        Key prior = original();
        check(!retry.hit(prior) && !retry.finish(), "already closed");
        check(!start().hit(prior), "prior key cannot bypass fresh reciprocal check");
        Scan interrupted = start();
        cancel();
        check(!interrupted.hit(original()) && !interrupted.finish() && start().hit(original()), "cancel keeps committed");
    }

    private static void storage() throws IOException {
        seed();
        Path file = dir.toPath().resolve("live-pairs-v1.bin");
        byte[] valid = Files.readAllBytes(file);
        String raw = new String(valid, StandardCharsets.ISO_8859_1);
        check(valid.length == 72 && !raw.contains(PATH) && !raw.contains(VOL)
                && !raw.contains(PHOTO.name) && !raw.contains(DB), "digest only");
        for (int pos : new int[]{0, 7, 10, valid.length-1}) {
            byte[] corrupted = valid.clone();
            corrupted[pos] ^= 1;
            Files.write(file, corrupted);
            check(!start().hit(original()), "corruption " + pos);
        }
        Files.write(file, new byte[4]);
        check(!start().hit(original()), "truncated");
        Files.write(file, new byte[600000]);
        check(!start().hit(original()), "oversized");
        seed();
        Path temp = file.resolveSibling("live-pairs-v1.bin.tmp");
        Files.createDirectory(temp);
        Scan broken = start();
        Key second = pair(photo(2),video(2),DB);
        check(broken.confirm(second,second,true,"paired",5) && !broken.finish(), "write failure");
        check(java.util.Arrays.equals(valid,Files.readAllBytes(file)), "previous snapshot intact");
        check(!start().hit(original()), "bypass after write failure");
        Scan cap = start();
        for (int i = 1; i <= LIMIT + 1; i++) {
            Key k = pair(photo(i),video(i),DB);
            check(cap.confirm(k,k,true,"paired",2L*i+1) == (i <= LIMIT), "bounded");
        }
        check(cap.finish() && Files.size(file)==40L+32L*LIMIT, "file limit");
        Scan hot = start();
        check(hot.hit(original()) && !hot.hit(pair(photo(LIMIT+1),video(LIMIT+1),DB)), "limit fallback");
        check(hot.finish() && Files.size(file)==72, "evict all but one");
    }

    public static void main(String[] args) throws IOException {
        dir = new File(args[0], "private");
        Files.createDirectories(dir.toPath());
        if ("restart".equals(args[1])) {
            check(start().hit(original()), "new process");
        } else {
            for (int run = 1; run <= 3; run++) {
                clear(dir);
                runLibrary(500,500,"cold-" + run);
                runLibrary(500,0,"warm-" + run);
                runLibrary(501,1,"add-" + run);
            }
            ambiguity();
            invalidation();
            callbacks();
            storage();
        }
        System.out.println(args[1] + " checks=" + checks + " PASS");
    }
}
