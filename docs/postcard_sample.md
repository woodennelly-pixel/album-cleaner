# 明信片模块｜最小调用样例与模拟输入输出

配套：`docs/postcard_module.md`（模块 API）、分支 `task/tmx3zs-postcard-render` @ `85dd61b` 及其后 P1 修复提交（基线 `dd8e544`）。
本文件给绛紫（tmpr1a 接入）与霁蓝（提前离线验模块）用；全部示例值由 `postcard_render_test.py` 的 `checkSample()` 断言，改动接口时测试会先红。

## 1. 责任边界（谁做什么）

| 项 | 秋香（模块内，已完成） | 绛紫（tmpr1a 接入时） | 霁蓝（提前验证） |
| --- | --- | --- | --- |
| 媒体读取 | `PostcardPhotos.isAllowedUri/decode`（仅图片项 `content://media/external/images/media/数字`，拒绝视频/音频，最长边 1080） | 从页面拿到已授权的照片 URI 传入 | 用合成 URI/替身验证 |
| 渲染/模板 | `PostcardSpec`/`PostcardLayout`/`PostcardText`/`PostcardRenderer` | 仅传 payload 字段与开关 | 用样例 payload 对渲染结果断言 |
| 临时文件 | `PostcardFiles`（`cacheDir/postcard/pc_<32hex>.(jpg|png)`，TTL 24h，安全删除） | App 启动调 `postcardCleanup()` | 验证不写相册、只删自有文件 |
| 分享 | `PostcardSharer.shareUri/buildSendIntent/buildChooser`（一期只传成图，无 `EXTRA_TEXT`）+ `PostcardFileProvider` | manifest 注册 provider、分享前复核票据、`startActivity(chooser)` | 验证 Intent/ClipData/只读模式/路径穿越/无文案 |
| 互斥与代次 | `PostcardJobGuard`（单飞 + 页面代次/媒体身份/模板版本复核；取消/结束即刻失效；票据绑定实例） | 主线程调 `begin`，UI 回显与分享前在 UI 线程复核 `matches/isCurrent` | 连点/取消后回调/换图/跨实例结束用例 |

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
// 成功: {"ok":true,"token":1,"uri":"content://com.self.albumclean.postcard/share/pc_...jpg","width":1080,"height":<自适应，如 1096/1661/2091>}
// 失败: {"ok":false,"code":"text_too_long","message":"..."}

// 分享：一期只传成图（卡面成图），不再传手记/文案，不读 StoryStore
bridge.postcardShare(1);
// 离开页面或重试前取消当前请求：排队中的预览回调不会再回显
bridge.postcardCancel(1);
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
        String result; File out = null;
        try {
            PostcardSpec spec = parseSpec(payloadJson); // JSON → Builder → build()
            if (!PostcardJobGuard.matches(t, pageGeneration, mediaIdentity, PostcardTemplate.VERSION)) {
                postcardGuard.finish(t);
                postcardCallbackOnUi(callbackId, errorJson("stale")); return; // 过期请求丢弃
            }
            Bitmap photo = PostcardPhotos.decode(getContentResolver(), Uri.parse(mediaUri));
            Bitmap card = PostcardRenderer.render(spec, photo);
            out = PostcardFiles.newTempFile(getCacheDir(), PostcardFiles.Format.JPEG);
            PostcardFiles.encode(card, out, PostcardFiles.Format.JPEG);
            card.recycle();
            result = "{\"ok\":true,\"token\":" + t.token
                    + ",\"uri\":\"" + PostcardSharer.shareUri(out) + "\""
                    + ",\"width\":1080,\"height\":1440,\"mime\":\"image/jpeg\"}";
        } catch (PostcardException e) {
            if (out != null) PostcardFiles.discard(getCacheDir(), out);
            result = "{\"ok\":false,\"code\":\"" + e.code + "\",\"message\":\"" + e.getMessage() + "\"}";
        }
        final boolean ok = out != null;
        final String r = result;
        final File created = out;
        runOnUiThread(() -> {
            // UI 回显前再复核：取消/换页/换图后排队回调不得显示预览
            if (!PostcardJobGuard.matches(t, pageGeneration, mediaIdentity, PostcardTemplate.VERSION)) {
                if (created != null) PostcardFiles.discard(getCacheDir(), created);
                postcardGuard.finish(t);
                postcardCallback(callbackId, errorJson("stale"));
                return;
            }
            postcardCallback(callbackId, r); // 成功则票据保持活动，直到分享/取消/离开
            if (!ok) postcardGuard.finish(t); // 失败释放单飞位可重试（上面已丢弃半成品）
        });
    }, "postcard-render").start();
}

@JavascriptInterface
public void postcardShare(int token) {
    runOnUiThread(() -> {
        // 主线程再核对票据（isCurrent/matches）与成图仍存在；一期只传成图
        File f = postcardFileOf(token); // 当前成图文件
        Intent chooser = PostcardSharer.buildChooser(f); // 只传成图，无 EXTRA_TEXT
        startActivity(chooser); // 只唤面板，不写相册、不写故事
        postcardGuard.finish(ticketOf(token));
    });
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

> 注意：下方样例 A/B/C 为 v3.30 拾光时期历史记录（已过时）；v3.31 起的现行样例见 `postcard_sample*.json` 与本轮交接 `12_Agent交接/v3.32_分享样式二期/`。

## 3. 模拟输入 → 模拟输出（已固定在测试里，v3.30 历史记录）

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

石青预审样例：60 码点手记 `"合"×59 + "尾"`、year=2025、fullDate=2025-01-01、showYear=false、city=TEST
→ 卡面只有 1 个文本 `"合"×19 + "…"`（`metaLine()` 为空，不含 2025/TEST），分享请求 `EXTRA_TEXT=null`
（`previewCodePoints=20 extraTextCodePoints=0`），全文不随分享外泄。

### 样例 E：错误输入 → 错误码

| 输入 | 输出 |
| --- | --- |
| caption 61 码点 | `{"ok":false,"code":"text_too_long"}` |
| sourceLabel `"DCIM/Camera"` | `{"ok":false,"code":"bad_source"}` |
| `template:"yuǎn"` / 空 | `{"ok":false,"code":"bad_template"}` |
| `mediaUri="file:///sdcard/DCIM/a.jpg"` | `{"ok":false,"code":"bad_uri"}` |
| `mediaUri="content://media/external/video/media/77"`（视频） | `{"ok":false,"code":"bad_uri"}` |
| 空媒体身份 / 0 页面代次 / 0 模板版本 | begin 返回 null，不入队 |
| 解码失败（合成注入） | `{"ok":false,"code":"photo_decode_failed"}` |
| JPEG 编码失败 | `{"ok":false,"code":"encode_failed"}`（半成品文件已删） |

### 样例 F：分享（一期只传成图）

输入：成图文件（`buildChooser(file)`）。

输出 Intent：`action=android.intent.action.SEND`，`type=image/jpeg`，`EXTRA_STREAM=content://com.self.albumclean.postcard/share/pc_<32hex>.jpg`，**无 `EXTRA_TEXT`**，`flags == FLAG_GRANT_READ_URI_PERMISSION`，`ClipData` 1 项同 URI，`createChooser` 包装。旧签名 `buildChooser(file, caption)`/`buildSendIntent(file, caption)` 忽略 caption，仍不放 `EXTRA_TEXT`。Provider 只接受 `mode="r"`；写模式、路径穿越、缺失文件、错误 authority 全部拒绝。

### 样例 G：模板列表

`postcardTemplates()` → `[{"id":"shiguang","name":"拾光","version":1}]`。

## 4. 离线验证入口

```bash
cd 01_代码/album-cleaner   # 或本模块工作树
python3 postcard_render_test.py
# 期望末尾：checks=<N> failures=0 / PASS
```

需要：JDK 17+（`javac`/`java`）、`/opt/android-sdk/platforms/android-34/android.jar`。脚本先真实 SDK 编译全部模块，再以手写 Android 内存替身跑原生探针（含本文件全部样例断言）、最后静态核对主工程现有文件未被改动。不触真实媒体、不写相册。

---

## 5. v3.31 改版样例（t6yinv，以此为准；上文 v3.30 样例已过时）

- 模板列表 `postcardTemplates()` → `[{"id":"blindbox","name":"回忆盲盒","version":2},{"id":"today","name":"那年今日","version":2}]`。
- 请求 payload 示例（盲盒 + 地点 + 文案）：
  `{"template":"blindbox","caption":"那天傍晚的西湖，风很大，但我们谁都没说冷。","year":"","showYear":false,"fullDate":"2025.11.14","time":"16:28","sourceLabel":"回忆盲盒","city":"杭州","showLocation":true}`
  → 标题「回忆盲盒」、日期 `11.14`、时间 `16:28`、附加行「杭州」与文案（34px、逐行 +46、末行 1400）、无「N 年前」标签；照片区因 2 行附加行底边上移到 1222。
- 2 行附加行时：日期/时间基线 1296，附加首行 1354，末行 1400，品牌 1400；4 行时日期 1204、照片底 1130。
- 失败样例：`template:"shiguang"` → `bad_template`；`sourceLabel:"那年今日"` 配 `template:"blindbox"` → `bad_source`；`time:"25:00"`/`"9:5"`/`"1660"` → `bad_time`；`caption` 61 码点或 `city` 21 码点 → `text_too_long`。
- 旧模板 id 与新字段对应：`shiguang` 已废弃（由接入方按入口映射为 `today` 或 `blindbox`）；`year` 可传数字或「N 年前」；新增 `time`。
- 样张 JSON（测试桩真实坐标）：`postcard_sample.json`、`postcard_sample_today.json`、`postcard_sample_blindbox_meta.json`。

## 多比例样张矩阵（v3.33 起）
`POSTCARD_MATRIX_DIR=/tmp/yy-matrix python3 postcard_render_test.py` 会额外导出
`matrix_<template>_<4x3|3x4|16x9|1x1>.json` 与 `matrix_blindbox_meta.json`、`matrix_today_meta_hideyear.json`（文案/地点/年份开关变体）。
