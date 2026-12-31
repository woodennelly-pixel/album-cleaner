package com.self.albumclean;

import java.util.Objects;

/** 删除后清理故事前的纯函数身份核对，便于在没有 Android 运行时的环境中单测。 */
final class StoryIdentity {
    private StoryIdentity() {}

    static boolean matches(String recVol, long recRowId, long recSize, long recTaken, long recAdded,
                           String recMime, String recNameHash, String recPathHash,
                           String vol, long rowId, long size, long taken, long added,
                           String mime, String nameHash, String pathHash) {
        if (recVol == null || recVol.isEmpty() || !recVol.equals(vol)) return false;
        if (recNameHash == null || recNameHash.isEmpty() || !recNameHash.equals(nameHash)) return false;
        if (recPathHash == null || recPathHash.isEmpty() || !recPathHash.equals(pathHash)) return false;
        return recRowId == rowId
                && recSize == size
                && recTaken == taken
                && recAdded == added
                && Objects.equals(recMime, mime == null ? "" : mime);
    }

    static boolean matches(String recVol, long recRowId, long recSize, long recTaken, long recAdded,
                           String recMime, String recNameHash, String recPathHash,
                           String vol, long rowId, long size, long taken, long added,
                           String mime, String nameHash, String pathHash,
                           long recGenAdded, long recGenModified, String recVolumeVersion,
                           long genAdded, long genModified, String volumeVersion) {
        if (!matches(recVol, recRowId, recSize, recTaken, recAdded, recMime,
                recNameHash, recPathHash, vol, rowId, size, taken, added, mime,
                nameHash, pathHash)) return false;
        if (recVolumeVersion == null || recVolumeVersion.isEmpty()
                || volumeVersion == null || volumeVersion.isEmpty()
                || !recVolumeVersion.equals(volumeVersion)) return false;
        return recGenAdded == genAdded && recGenModified == genModified;
    }
}
