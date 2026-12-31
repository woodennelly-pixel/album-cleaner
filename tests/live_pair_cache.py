"""Run on a source checkout with JDK 17. No phone, real media or app data."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess

here = Path(__file__).resolve().parent
src = here.parent / 'android/app/src/main/java/com/self/albumclean'
main = (src / 'MainActivity.java').read_text(encoding='utf8')
start = main.index('    private void rebuildLivePairs()')
method = main[start:main.index('\n    }', start) + 6]
with TemporaryDirectory() as temp:
    stub = Path(temp) / 'NativePairs.java'
    stub.write_text('''package com.self.albumclean;
import java.util.*;
final class NativePairs {
    final Map<Long,String> idToName=new HashMap<>(), idToVol=new HashMap<>(), idToPath=new HashMap<>();
    final Map<Long,Long> idToTaken=new HashMap<>(), idToDur=new HashMap<>(),
        liveVideoByImage=new HashMap<>(), liveImageByVideo=new HashMap<>();
    void add(LivePairCache.Row a) {
        idToName.put(a.uid,a.name);
        idToVol.put(a.uid,a.volume);
        idToPath.put(a.uid,a.path);
        idToTaken.put(a.uid,a.takenMs);
        idToDur.put(a.uid,a.durationMs);
    }
    void refresh() { rebuildLivePairs(); }
''' + method + '\n}\n', encoding='utf8')
    subprocess.run(['javac', '--release', '17', '-encoding', 'UTF-8', '-Xlint:all', '-Werror',
                    '-d', temp, src / 'LivePairCache.java', stub, here / 'LivePairCacheTest.java'], check=True)
    for mode in ('test', 'restart'):
        subprocess.run(['java', '-cp', temp, 'com.self.albumclean.LivePairCacheTest', temp, mode], check=True)
