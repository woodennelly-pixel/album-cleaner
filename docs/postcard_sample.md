# 明信片模块｜最小调用样例与模拟输入输出

配套：`docs/postcard_module.md`（模块 API）、分支 `task/tmx3zs-postcard-render` @ `85dd61b`（基线 `dd8e544`）。
本文件给绛紫（tmpr1a 接入）与霁蓝（提前离线验模块）用；全部示例值由 `postcard_render_test.py` 的 `checkSample()` 断言，改动接口时测试会先红。

## 1. 责任边界（谁做什么）

| 项 | 秋香（模块内，已完成） | 绛紫（tmpr1a 接入时） | 霁蓝（提前验证） |
| --- | --- | --- | --- |
| 媒体读取 | `PostcardPhotos.isAllowedUri/decode`（仅 `content://media`，最长边 1080） | 从页面拿到已授权的媒体 URI 传入 | 用合成 URI/替身验证 |
| 渲染/模板 | `PostcardSpec`/`PostcardLayout`/`PostcardText`/`PostcardRenderer` | 仅传 payload 字段与开关 | 用样例 payload 对渲染结果断言 |
| 临时文件 | `PostcardFiles`（`cacheDir/postcard/pc_<32hex>.(jpg|png)`，TTL 24h，安全删除） | App 启动调 `postcardCleanup()` | 验证不写相册、只删自有文件 |
| 分享 | `PostcardSharer.shareUri/buildSendIntent/buildChooser` + `PostcardFileProvider` | manifest 注册 provider、`startActivity(chooser)` | 验证 Intent/ClipData/只读模式/路径穿越 |
| 互斥与代次 | `PostcardJobGuard`（单飞 + 页面代次/媒体身份/模板版本复核） | 主线程调 `begin`，结果落地前调 `matches` | 连点/过期结果丢弃用例 |

## 2. 最小调用样例

### 2.1 JS（app.js）→ Java 桥

```js
// 打开明信片页（那年今日单张）：默认隐藏年份=false 即显示年份；地点默认关闭
const payload = {
  template: 'shiguang',
  caption: '',            // 可选一句话，≤60 码点
  year: '2023',           // 回忆卡已有拍摄年份；没有就传 ''
  showYear: true,         // 用户可关
  fullDate: '',           // 有完整拍摄日期时传，如 '2023年10月5日'
  sourceLabel: '那年今日', // 仅 '那年今日' | '回忆盲盒' | ''
  city: '',               // 可选城市名；不联网查、不申请定位
  showLocation: false     // 默认关闭
};
bridge.postcardPrepare(mediaUri, JSON.stringify(payload), 'cb-1'); // 后台线程渲染

// 回调 postcardPrepared('cb-1', jsonString)
// 成功: {"ok":true,"token":1,"uri":"content://com.self.albumclean.postcard/share/pc_...jpg","width":1080,"height":1440}
// 失败: {"ok":false,"code":"text_too_long","message":"..."}

// 分享（只传用户当次输入，不读 StoryStore）
bridge.postcardShare(1, '那天走到了日落');
```

### 2.2 Java（MainActivity）最小骨架

```java
private final PostcardJobGuard postcardGuard = new PostcardJobGuard();

@JavascriptInterface
public void postcardPrepare(String mediaUri, String payloadJson, String callbackId) {
    final long pageGeneration = pageGenerationOfWebView();
    final String mediaIdentity = mediaUri; // 页面代次与媒体身份在点击时绑定
    final PostcardJobGuard.Ticket t = postcardGuard.begin(
            pageGeneration, mediaIdentity, PostcardTemplate.VERSION);
    if (t == null) { postcardCallback(callbackId, errorJson("busy")); return; } // 连点只生成一次
    new Thread(() -> {
        String result;
        try {
            PostcardSpec spec = parseSpec(payloadJson); // JSON → Builder → build()
            if (!PostcardJobGuard.matches(t, pageGeneration, mediaIdentity, PostcardTemplate.VERSION)) {
                result = errorJson("stale"); return; // 过期请求丢弃
            }
            Bitmap photo = PostcardPhotos.decode(getContentResolver(), Uri.parse(mediaUri));
            Bitmap card = PostcardRenderer.render(spec, photo);
            File f = PostcardFiles.newTempFile(getCacheDir(), PostcardFiles.Format.JPEG);
            PostcardFiles.encode(card, f, PostcardFiles.Format.JPEG);
            card.recycle();
            result = "{\"ok\":true,\"token\":" + t.token
                    + ",\"uri\":\"" + PostcardSharer.shareUri(f) + "\""
                    + ",\"width\":1080,\"height\":1440,\"mime\":\"image/jpeg\"}";
        } catch (PostcardException e) {
            result = "{\"ok\":false,\"code\":\"" + e.code + "\",\"message\":\"" + e.getMessage() + "\"}";
        } finally {
            postcardGuard.finish(t);
        }
        final String r = result;
        runOnUiThread(() -> postcardCallback(callbackId, r));
    }, "postcard-render").start();
}

@JavascriptInterface
public void postcardShare(int token, String caption) {
    // 真实接入时还需校验 token 对应当前页面代次/媒体身份/模板版本与文件仍存在
    File f = postcardFileOf(token); // 当前成图文件
    Intent chooser = PostcardSharer.buildChooser(f, caption == null ? "" : caption);
    runOnUiThread(() -> startActivity(chooser)); // 只唤面板，不写相册、不写故事
}

@JavascriptInterface
public void postcardCancel(int token) { postcardGuard.cancel(); }
```

`payloadJson` 解析示例（与模块字段一一对应；未知字段报 `bad_spec`，`template` 为 id 字符串）：

```java
PostcardSpec.build(PostcardTemplate.fromId(tpl), caption, year, showYear, fullDate, sourceLabel, city, showLocation)
// 等价于：PostcardSpec.builder(PostcardTemplate.fromId(tpl)).caption(..).year(..).showYear(..)
//         .fullDate(..).sourceLabel(..).city(..).showLocation(..).build()
```

## 3. 模拟输入 → 模拟输出（已固定在测试里）

### 样例 A：默认（显示年份、地点关闭）— 成功

输入：`mediaUri = "content://media/external/images/media/1"`（合成 4000×3000，解码最长边 1080）+ 上述 payload（caption 为空）。

输出：
- 成图 `1080×1440`，纸色 `0xFFF7F2E8`，边框 `(24,24)-(1056,1416)` 线宽 2；
- 照片按 contain 居中：源 4000×3000 → 目标 1080×810，绘制矩形 `(72,235)-(1008,937)`；
- 小字元信息 `"2023 · 那年今日"`，字号 30，基线 y=1310，颜色 `0xFF8A8073`；
- 文件 `cacheDir/postcard/pc_<32hex>.jpg`，MIME `image/jpeg`，URI `content://com.self.albumclean.postcard/share/pc_<32hex>.jpg`。

### 样例 B：隐藏年份 + 无来源 + 地点关闭（隐私默认态）

输入 payload：`{"template":"shiguang","caption":"","year":"2023","showYear":false,"fullDate":"","sourceLabel":"","city":"杭州","showLocation":false}`

输出：`metaLine() == ""` → 成图内**不绘制任何文字**（测试 `render.hiddenTextCount=0`），不出现 2023、不出现杭州。

### 样例 C：地点开启

输入 payload：`showYear=true, year="2023", city="杭州", showLocation=true` → 小字 `"2023 · 杭州"`。

### 样例 D：手记截断

输入 caption 60 个汉字 → 单行宽度上限 936，字号 46 → 绘制 `前 19 字 + "…"`（共 20 码点）；emoji 不劈代理对。

### 样例 E：错误输入 → 错误码

| 输入 | 输出 |
| --- | --- |
| caption 61 码点 | `{"ok":false,"code":"text_too_long"}` |
| sourceLabel `"DCIM/Camera"` | `{"ok":false,"code":"bad_source"}` |
| `template:"yuǎn"` / 空 | `{"ok":false,"code":"bad_template"}` |
| `mediaUri="file:///sdcard/DCIM/a.jpg"` | `{"ok":false,"code":"bad_uri"}` |
| 解码失败（合成注入） | `{"ok":false,"code":"photo_decode_failed"}` |
| JPEG 编码失败 | `{"ok":false,"code":"encode_failed"}`（半成品文件已删） |

### 样例 F：分享

输入：成图文件 + 文案 `"那天走到了日落"`。

输出 Intent：`action=android.intent.action.SEND`，`type=image/jpeg`，`EXTRA_STREAM=content://com.self.albumclean.postcard/share/pc_<32hex>.jpg`，`EXTRA_TEXT="那天走到了日落"`，`flags` 含 `FLAG_GRANT_READ_URI_PERMISSION`，`ClipData` 1 项同 URI，`createChooser` 包装；文案为空时不放 `EXTRA_TEXT`。Provider 只接受 `mode="r"`；写模式、路径穿越、缺失文件、错误 authority 全部拒绝。

### 样例 G：模板列表

`postcardTemplates()` → `[{"id":"shiguang","name":"拾光","version":1}]`。

## 4. 离线验证入口

```bash
cd 01_代码/album-cleaner   # 或本模块工作树
python3 postcard_render_test.py
# 期望末尾：checks=<N> failures=0 / PASS
```

需要：JDK 17+（`javac`/`java`）、`/opt/android-sdk/platforms/android-34/android.jar`。脚本先真实 SDK 编译全部模块，再以手写 Android 内存替身跑原生探针（含本文件全部样例断言）、最后静态核对主工程现有文件未被改动。不触真实媒体、不写相册。
