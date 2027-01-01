# 回忆明信片渲染模块（独立模块）接入说明

任务：tmx3zs「明信片渲染模块开发」 · 负责人：秋香（dsh-rc5b7） · 基线：v3.27 `dd8e544`
分支：`task/tmx3zs-postcard-render`（本地提交，未推送、未发布、未合并 main）

本模块只负责「回忆明信片一期」的**独立渲染与分享能力**，不改主工程任何现有文件；
由绛紫在 tmpr1a（回忆明信片一期）时统一接入 app.js / MainActivity / AndroidManifest。

设计依据：`04_产品与设计/t0ls1d_回忆明信片方案.md` 阶段一。

## 1. 一期范围

做（本模块已提供）：
- 那年今日单张明信片，拾光模板（米白相纸 + 细边框 + 照片下方手记与小字元信息）；
- 可选一句话手记（单行、超长截断省略号、按 code point 计数不劈代理对）；
- 隐藏年份开关（默认显示年份；关闭后年份/完整日期都不绘制）；
- 地点开关（**默认关闭**；关闭时不绘制城市，不联网、不申请定位）；
- 本地临时成图（应用私有缓存 `cacheDir/postcard/`，`pc_<32hex>.(jpg|png)`，TTL 24h）；
- 系统分享（分享面板 / 自建只读 `ContentProvider`，`ACTION_SEND` + `EXTRA_STREAM` + `ClipData` + 临时读权限）；
- 取消与分享**都不写相册**；分享文案只使用用户当次输入，**从不读取/预填照片故事**。

明确不做（二期，勿在一期接入）：
- 回忆盲盒、远方与昨日、另存相册（MediaStore 写入）、微信 SDK、多图片拼版。

## 2. 文件清单

新增（仅此目录，全部在 `android/app/src/main/java/com/self/albumclean/postcard/`）：

| 文件 | 职责 |
| --- | --- |
| `PostcardException.java` | 可识别错误码异常（`code` 字段） |
| `PostcardTemplate.java` | 模板表（一期仅 `SHIGUANG` 拾光）+ 配色 + `VERSION` |
| `PostcardSpec.java` | 渲染请求数据（手记/年份/完整日期/来源/城市/开关），`metaLine()` 元信息规则 |
| `PostcardLayout.java` | 1080×1440 画布布局常量与 `compute()`（照片 contain 居中、不裁剪） |
| `PostcardText.java` | 单行适配 `fit()`（省略号、不劈代理对）与 `prefix()` |
| `PostcardRenderer.java` | `render(PostcardSpec, Bitmap)` → 1080×1440 ARGB_8888 |
| `PostcardPhotos.java` | `isAllowedUri()` 仅 `content://media`；`decode()` 用 `ImageDecoder` 最长边 ≤1080 |
| `PostcardFiles.java` | 临时目录/随机文件名/编码/过期清理/安全删除 |
| `PostcardSharer.java` | 分享 URI、MIME、`buildSendIntent()`、`buildChooser()` |
| `PostcardFileProvider.java` | 只读 ContentProvider（exported=false，仅 `share/<own-name>` 只读） |
| `PostcardPreviewView.java` | 原生预览 View（contain 居中绘制，不持有 bitmap 所有权） |
| `PostcardJobGuard.java` | 生成任务单飞 + 页面代次/媒体身份/模板版本复核票据（纯 Java） |

另有：`postcard_render_test.py`（仓库根，离线测试，见第 6 节）、`docs/postcard_module.md`（本文件）、`docs/postcard_sample.md`（最小调用样例与模拟输入输出，样例已由测试 `checkSample` 断言）。

零第三方依赖、零 AndroidX；主工程 `dependencies {}` 保持不变。

## 3. 主工程接入时需要你（绛紫）做的

### 3.1 AndroidManifest.xml

在 `<application>` 内增加 provider（本模块不改 manifest，由你加）：

```xml
<provider
    android:name=".postcard.PostcardFileProvider"
    android:authorities="com.self.albumclean.postcard"
    android:exported="false"
    android:grantUriPermissions="true" />
```

注意：与现有 `UpdateApkProvider`（authority `com.self.albumclean.update`）完全独立，不复用。

### 3.2 桥接接口建议（MainActivity ↔ app.js）

建议新增桥接方法（字段名与校验都在模块内，可直接用）：

- `postcardTemplates()` → 返回 `[{id:"shiguang", name:"拾光", version:1}]`
- `postcardPrepare(mediaUri, payloadJson)` → 后台线程：校验 `PostcardSpec`、
  `PostcardPhotos.decode(contentResolver, Uri.parse(mediaUri))`、`PostcardRenderer.render(spec, photo)`、
  `PostcardFiles.newTempFile` + `encode`，返回 `{ok:true, token, uri:"content://com.self.albumclean.postcard/share/pc_...jpg", width, height}`；
  失败返回 `{ok:false, code, message}`（code 见第 4 节）。
- `postcardShare(token)` → 校验票据（页面代次、媒体身份、模板版本，`isCurrent`/`matches`）
  与文件仍存在后，调 `PostcardSharer.buildChooser(file)`，用 `startActivity(chooser)` 唤起系统面板；
  返回 `{ok:true}` 或 `{ok:false, code}`（取消/过期返回 `stale`）。**一期只传成图**：
  Intent 仅 `EXTRA_STREAM` + 同 URI 的 `ClipData` + `FLAG_GRANT_READ_URI_PERMISSION`，不带 `EXTRA_TEXT`；
  旧签名 `buildChooser(file, caption)`/`buildSendIntent(file, caption)` 仅为兼容保留，已忽略 caption。
- `postcardCancel(token)` → `PostcardJobGuard.cancel()`，当前票据立即失效，排队中的预览回调须在
  UI 线程用 `isCurrent`/`matches` 复核后才可回显；不删除已生成的文件（过期由清理负责）。
- `postcardCleanup()` → App 启动时调用 `PostcardFiles.cleanupExpired(cacheDir, now, TTL_MS)`。
- `postcardReadFile(resolver, uri)`（预览用）或直接用 `PostcardPreviewView.setBitmap(bitmap)`。

`payloadJson` 字段（与 `PostcardSpec.Builder` 一一对应）：
`template`(id)、`caption`、`year`、`showYear`、`fullDate`、`sourceLabel`、`city`、`showLocation`。
**首次进入页面时 `showLocation` 必须给 `false`，`showYear` 默认 `true`；手记 `caption` 只用于卡面绘制（超出 20 码点单行截断），绝不进入分享 Intent，也不查 StoryStore。**

安全约束（已在模块内实现，接入时不要绕过）：
- URI 只接受图片媒体项 `content://media/external/images/media/<数字>`（`PostcardPhotos.isAllowedUri`），
  拒绝视频/音频、任意路径/网址、非数字 ID；
- 点击时从当前授权照片行解析 `mediaIdentity`（不能为空）；生成、回显、分享前都用
  `PostcardJobGuard.matches()`/`isCurrent()` 复核页面代次 + 媒体身份 + 模板版本，取消/结束/换页/换图后返回 false；
- 票据只能结束本实例的当前任务（`finish` 校验属主与活动票据）；
- 渲染/解码/编码放后台线程，主线程只做 UI 与 `startActivity`；已生成文件在取消后由调用方用
  `PostcardFiles.discard` 丢弃；
- 失败留在预览页可重试，**绝不回退分享原图**；
- 系统分享面板出现不代表已发送；`startActivity` 成功不写任何状态到相册/数据库。

### 3.3 线程与生命周期示例

```java
// 点击「生成」时（主线程）：
final PostcardJobGuard.Ticket t = guard.begin(pageGeneration, mediaIdentity, PostcardTemplate.VERSION);
if (t == null) return false; // 连点只生成一次
new Thread(() -> {
    File out = null;
    try {
        PostcardSpec spec = PostcardSpec.builder(PostcardTemplate.SHIGUANG)
            .caption(caption).year(year).showYear(showYear)
            .fullDate(fullDate).sourceLabel(sourceLabel)
            .city(city).showLocation(showLocation).build();
        Bitmap photo = PostcardPhotos.decode(getContentResolver(), uri);
        Bitmap card = PostcardRenderer.render(spec, photo);
        out = PostcardFiles.newTempFile(getCacheDir(), PostcardFiles.Format.JPEG);
        PostcardFiles.encode(card, out, PostcardFiles.Format.JPEG);
        card.recycle();
        final File ready = out;
        runOnUiThread(() -> {
            // UI 回调必须运行时复核：取消/换页/换图/换模板后排队回调不得再回显预览
            if (!PostcardJobGuard.matches(t, pageGeneration, mediaIdentity, PostcardTemplate.VERSION)) {
                PostcardFiles.discard(getCacheDir(), ready);
                guard.finish(t); // 已取消时幂等返回 false，不影响新任务
                return;
            }
            showPreview(ready); // 成功的票据保持活动，直到分享/取消/离开页面
        });
    } catch (PostcardException e) {
        runOnUiThread(() -> {
            if (out != null) PostcardFiles.discard(getCacheDir(), out);
            showError(e.code);  // 留在预览，可重试
            guard.finish(t);    // 失败后释放单飞位，允许重试
        });
    }
}, "postcard-render").start();

// 分享（主线程）：先复核票据与文件仍存在，再唤起系统面板；只传成图
public void postcardShare(Ticket t, long pageGeneration, String mediaIdentity) {
    if (!PostcardJobGuard.matches(t, pageGeneration, mediaIdentity, PostcardTemplate.VERSION)) return; // stale
    Intent chooser = PostcardSharer.buildChooser(fileOf(t)); // 无 EXTRA_TEXT
    startActivity(chooser);
    guard.finish(t);
}
// 取消/离开页面：guard.cancel()；已生成文件按需 PostcardFiles.discard
```

### 3.4 前端接入要点（给 app.js 侧）

- 入口放在回忆页（那年今日）单张详情，不改现有详情结构；
- 年份默认显示：日期字段来自回忆卡已有 `year`/`fullDate`；地点默认关闭且只在设备上显示所选城市名，不做地址查询、不申请定位、不联网；
- 手记输入框 `maxlength=60`，前后端都做 code point 计数（`Array.from(str).length`）；
- 点击生成期间禁用按钮并显示进度，失败显示可重试提示，不弹系统分享；
- 「分享」按钮只在成图完成后可用；分享文案输入框每次打开都从空开始，不读取、不预填、不回写照片故事存储。

## 4. 错误码

| 代码 | 含义 | 处理 |
| --- | --- | --- |
| `bad_template` | 模板为空或未知 | 回退到默认模板，用户不可见 |
| `bad_spec` | 请求对象损坏 | 留在预览页，提示重试 |
| `text_too_long` | 手记超 60 字 / 年份/日期/城市超长 | 提示缩短后重试 |
| `bad_source` | 来源标签不在「那年今日」「回忆盲盒」内 | 用空来源重新请求 |
| `bad_uri` | 非 MediaStore 内容 URI | 拒绝并提示 |
| `photo_decode_failed` | 解码失败 | 留在预览页可重试 |
| `photo_missing` | 位图为空或已回收 | 同一媒体重新解码 |
| `out_of_memory` | 内存不足 | 提示用户重试 |
| `render_failed` | 绘制异常 | 留在预览页可重试 |
| `encode_failed` | JPEG/PNG 编码失败（半成品已删除） | 留在预览页可重试 |
| `bad_file` | 文件名/父目录不合规 | 视为内部错误，不分享 |
| `share_failed` | 无可用分享面板/启动失败 | 留在预览页提示重试 |
| `busy` | 桥接层：已有生成进行中（连点被单飞拦下） | 忽略本次点击 |
| `stale` | 桥接层：票据已取消/结束、页面或媒体已变化、文件不存在 | 丢弃结果，不显示预览不分享 |

## 5. 隐私与数据安全对照（t0ls1d 方案）

- 隐藏年份：`showYear=false` 时 `metaLine()` 不再包含年份与完整日期（测试 `meta.hideYear*`、`render.hiddenTextCount=0` 覆盖）；
- 地点默认关闭：`PostcardSpec` 默认 `showLocation=false`，关闭时即使有 `city` 也不绘制、不拼接（`meta.cityHiddenByDefault`、`render.metaNoCity`）；
- 不携带元数据：只把像素绘制到新建 `ARGB_8888` 位图，再编码新文件；从不复制原图 EXIF/定位/路径/文件名/实况视频（模块内不引用 `MediaStore`、`StoryStore`、外部存储 API）；
- 仅本地临时文件：`cacheDir/postcard/pc_<32hex>.jpg|png`，`TTL_MS=24h`，App 启动清理过期（`cleanupExpired`）；只删匹配自有命名的文件，绝不动其他文件（`discard` canonical 校验）；
- 分享只读：`PostcardFileProvider.openFile` 只接受 mode `r`（写模式抛 `SecurityException`），authority 只暴露 `share/<合法文件名>`，先 canonical 校验父目录是 `cacheDir/postcard`（防路径穿越）；
- 点击绑定：`PostcardJobGuard.begin()` 忙则返回 null（单飞），结果落地/分享前 `matches()` 复核页面代次、媒体身份、模板版本；取消/结束会使票据立即失效，排队中的 UI 回调须在 UI 线程复核后才可回显；过期结果丢弃并删文件；
- 分享只传成图：`buildChooser(file)` 不设置 `EXTRA_TEXT`；60 码点手记在卡面截断为 20 码点（含省略号）后，全文不会经 Intent 外泄；
- 不写相册、不写照片故事：本模块无任何 `MediaStore` 写路径，无 `StoryStore` 引用。

## 6. 离线测试

`postcard_render_test.py`（仓库根，`python3 postcard_render_test.py`）：

1. 真实 Android 34 SDK `javac --release 17` 编译全部 12 个模块源码（API 兼容）；
2. 用 JDK 17 编译模块 + 手写 android 内存替身，运行 Probe：
   - 模板 / Spec（默认值、隐私默认、来源白名单、字长、`metaLine` 各组合）
   - 布局（竖 9:16 / 3:4 / 横 4:3 / 全景 3:1 / 超长竖图 1:3：居中、不裁剪、超界中心裁剪、比例保持、边界）
   - 文本（截断、省略号、emoji 不劈代理对、空值）
   - JobGuard（单飞、取消/结束即刻失效、过期代次/媒体/模板、旧票据不能结束新任务或其他实例、空身份拒绝、UI 回调运行时复核、成功回显后保持活动）
   - Renderer 绘制操作记录（纸色、边框、照片矩形、手记/小字位置字号颜色、隐私隐藏、超长截断、失败码）
   - Files（随机名、JPEG/PNG 编码、失败清理、拒绝外部名/父目录、过期清理、删除边界）
   - Photos（URI 白名单：仅 external/images/media/数字 图片项，拒绝视频/音频/穿越路径、最长边 1080、软件分配、低内存策略、失败码）
   - Sharer（Intent/ClipData/仅成图无 EXTRA_TEXT/chooser/旧签名忽略 caption/坏文件）
   - Provider（getType/openFile 只读/路径穿越/缺失/写操作拒绝）
   - Preview（contain 缩放、空/回收/零尺寸不画）
3. 静态核对：模块不引用 MediaStore/StoryStore/外部存储/AndroidX FileProvider；主工程现有文件与 `dd8e544` 无差异。

结果（本次运行 · v3.34 上限调整后）：`checks=499 failures=0`，`PASS`；
另 `gradle --no-daemon compileReleaseJavaWithJavac` 整工程编译 `BUILD SUCCESSFUL`。
真机未验；无真实媒体参与（全部合成位图/内存替身）。

## 7. 回滚

本模块是独立分支上的新增文件，未改现有文件；回滚 = 不合并该分支（或 `git revert` 对应提交）。
接入后若需回退：删除 manifest 中 provider 声明与桥接方法，删除 `postcard/` 目录即可，不影响既有功能。

---

## 8. v3.31 改版（t6yinv，以此为准；上文 v3.30「拾光」说明已过时）

任务：t6yinv「v3.31 分享样式与模块改版」 · 负责人：秋香（dsh-rc5b7）。
完整视觉规范与集成清单见工作区 `04_产品与设计/v3.31_分享样式方案.md` 与 `12_Agent交接/v3.31_分享改版/`。

### 8.1 模板与标题
- `PostcardTemplate`：`BLINDBOX`（回忆盲盒，纸 `#F8E8D9`，墨 `#172E54`）、`TODAY`（那年今日，纸 `#E5EAE4`，墨 `#253E42`）；`VERSION = 4`（v3.33 版式常数校对后递增，v3.32 为 3，v3.31 为 2）。旧 `SHIGUANG` 已删除；`fromId` 严格匹配，其它 id → `bad_template`。
- 新增 `PostcardIcons.java`：页首图标（盲盒/台历）与右下「遇影」叠片标记，纯矢量 Path，无位图/字体外资源。
- 标题强制 = 模板中文名，不接受自定义。

### 8.2 payload 与校验（`PostcardSpec`）
字段：`template`、`caption`、`year`、`showYear`(默认 true)、`fullDate`、`time`(新增)、`sourceLabel`、`city`、`showLocation`(默认 false)。
- `sourceLabel`：空 或 等于模板中文名；白名单外或与模板不一致 → `bad_source`。
- `time`：接受 `H:mm`/`HH:mm` 并规范化为 `HH:mm`，非法 → `bad_time`；空串不画。
- `caption` ≤60 码点、`city` ≤20 码点、`year` ≤8、`fullDate` ≤20；超长 → `text_too_long`（不静默截断）。
- `relativeYearLabel()`：showYear=false 或 year ∈ {"", "0", "今年", "0 年前", "0年前"} → ""；纯数字 >0 → "N 年前"；其它文本原样。
- `footerDate()`：showYear=true 用 `fullDate`；false 时若形如 `YYYY.` 开头则去掉前 5 字符（`2025.11.14` → `11.14`），否则原样。
- 旧 `metaLine()` 已删除（v3.30 的「手记/元信息单行」不再使用）。

### 8.3 布局（`PostcardLayout`，v3.32 改版，以下为现行）
- **自适应画布（方案 A，Ori #734 确认）**：宽固定 1080，高度由照片比例与附加行数决定，不再固定 3:4/1440。
- 页首：标题 74px（x/baseline 随模板）；相对标签 44px 右对齐 x=1018；图标同模板。
- 照片区：宽固定 968（x=56..1024），顶 PHOTO_TOP=196（按例图换算 193–199 取居中）；高 = 968 × 照片高/宽，夹在 16:9（544.5）与 9:16（1720.8889）之间（v3.34 上限由 3:4 扩到 9:16）。
  比例在 9:16~16:9 内整图不裁剪（9:16 竖图完整保留）；超宽/超长图（3:1 以上全景、超过 9:16 的竖图）按中心裁剪覆盖（cover），`Metrics.photoSource` 给出源位图裁剪矩形，渲染用 `Canvas.drawBitmap(photo, src, dst, paint)`，整图时 src=null。
- 页脚：`PHOTO_FOOTER_GAP=100`（照片底 → 日期基线；按例图换算 93–107 取居中）；日期 72px x=56；时间 46px 紧跟日期 48px；品牌「遇影」46px 右端 1024 + 52×37 叠片，与日期同基线。
- 附加行：`META_SIZE=34`、`META_LINE_HEIGHT=46`、`DATE_TO_META_GAP=58`、`META_MAX_WIDTH=778`、`META_MAX_LINES=4`；第一行基线 = 日期基线 + 58，逐行 +46；品牌与最后一行附加行同基线。
- 画布高度：`ceil(最后一个文字基线 + BOTTOM_PADDING(74))`。`Metrics` 新增 `canvasWidth/canvasHeight/photoSource`，并删除 `HEIGHT/PHOTO_BOTTOM/FOOTER_BASELINE/META_BOTTOM_BASELINE`。
- 典型值（附加行 0）：4:3 照片 → 高 1096；3:4 照片 → 1661；16:9 → 915；9:16 → 2091（v3.34 起完整保留，不再裁到 3:4）；超过 9:16（如 1:3 长图、1:2）→ 裁到 9:16，画布仍 2091；1:1 → 1338。附加行 n ≥ 1 时画布再加 58 + (n−1)×46。9:16 照片加 2 行时画布高 2195，加 4 行时为 2287。

### 8.4 渲染（`PostcardRenderer`，v3.32 改版）
- 附加行顺序：地点（showLocation=true 且 city 非空）→ 一句话（caption 非空）。`PostcardText.wrap(text, 778, measure)` 按码点折行、不截断不丢字。
- 绘制顺序：标题 → 相对标签 → 日期 → 时间 → 附加行（34px，x=56，逐行 +46）→ 品牌。
- **字体层级（参考 Ori 例图 #734）**：标题与品牌「遇影」用衬线 + `setFakeBoldText(true)`（各 ROM 中文衬线一致加粗）；日期/时间/相对标签/附加行用衬线常规；日期、时间、相对标签设 `setFontFeatureSettings("lnum")` 等高数字。调色板沿用模板常量（与例图采样一致），未改。
- 分享/文件/Provider/Preview/Guard 未改；`PostcardPhotos` 解码最长边仍为 1080。

### 8.6 v3.32 分享样式二期（秋香，2026-12-31）
- 依据：Ori room/745lj #734「方案 A 可以 + 按例图改字体层级和颜色」。分支 `task/v332-postcard-style`（基于模块 main 04206f9）。
- 改动文件：`PostcardLayout.java`（自适应画布 + photoSource）、`PostcardRenderer.java`（动态高度 + cover 绘制 + 字体层级）、`PostcardTemplate.java`（VERSION 3）、`postcard_render_test.py`（桩扩展 source/paint 记录 + 断言重写 + 样张 JSON 增加 paths/color/cmds）。
- 测试：`checks=484 failures=0`，真实 android.jar（API 34）编译通过；三份样张 JSON 与示意预览见工作区 `04_产品与设计/v3.32_分享样式二期/`（预览为离线 PIL 示意，真机以 PostcardRenderer 为准）。
- 集成注意（绛紫）：
  1. 渲染回调返回的 `height` 现在是动态值（1080×自适应，1470 内），预览层不要写死 3:4 容器，用返回的 width/height 或图片 intrinsic 比例；
  2. 若预览用缩略图/容器固定高度，请改为 `height:auto` / `aspect-ratio` 自动；
  3. 分享 MIME/Provider/Files 无需改；模板版本号变为 3（job guard 用同一常量，无感）。

### 8.5 测试
`postcard_render_test.py` 本次：`checks=456 failures=0` + 真实 SDK 编译通过 + 四项静态核对通过；样张 JSON：`postcard_sample.json`（盲盒默认）、`postcard_sample_today.json`（那年今日默认）、`postcard_sample_blindbox_meta.json`（盲盒+地点+文案+隐藏年份）。


### 8.7 v3.33 分享版式字体校对（秋香，2026-12-31）
依据：Ori 补充「照片和画布的边距也按例图来」；天青实测两张例图（1086×1448，含缩放至 1080 宽换算）：
- 回忆盲盒：纸底 #F8E8D9，墨芯 #132647~#173162（选定模板墨 #172E54）；照片 x55–1030、y194–1266（左/右 55、顶 193、底到画布底 181）；页头图标+标题墨迹 y53–146；页脚日期 y1324–1373（行高 50）、时间 y1342–1373、遇影 y1335–1373；日期/时间/遇影与例图对齐。
- 那年今日：纸底 #E5EAE4，墨芯 #2C322E~#343A36（选定模板墨 #253E42）；照片 x57–1028、y200–1278（左/右 57、顶 199、底到画布底 169）；页头标题 y78–146；页脚日期 y1328–1372、时间 y1343–1368、遇影 y1329–1371。
- 换算取值：画布宽 1080；左右边距 56（例图 55–57）；照片宽 968；照片顶 PHOTO_TOP=196（例图 193–199）；页脚照片底→日期基线 PHOTO_FOOTER_GAP=100（例图 93–107）；底留白 74（例图 74–76）；左右边距/页眉高/页脚高固定不随照片缩放，仅照片高=968×h/w 随比例变化（夹 16:9~9:16，超出中心裁剪；v3.34 前为 16:9~3:4）。

字体与配色（覆盖 v3.32 草稿，例图为唯一准绳）：全中文衬线宋体同一字族——渲染用 Android `Typeface.SERIF`（`android:style/TextAppearance` 的 system serif 回退 Noto Serif CJK）；标题与「遇影」`setFakeBoldText(true)` 模拟加粗，日期/时间/相对年/附加行常规；日期/时间/相对年 `setFontFeatureSettings("lnum")` 等宽数字；模板调色板不变（盲盒纸 #F8E8D9 墨 #172E54；今日纸 #E5EAE4 墨 #253E42）。字号：标题 74、日期 72、时间 46、相对年 44、遇影 46、附加行 34。

内置开源字体子集评估（任务要求）：Noto Serif CJK SC / Source Han Serif（SIL OFL 1.1 许可）完整 TTC 在本机为 Regular 26.3 MB + Bold 27.3 MB ≈ 53.6 MB，直接内置会让 APK 增约 50 MB+；子集化不可行——附加行文案与地点是用户每次输入的中文（最多 60+20 字），子集无法覆盖未预见汉字，会出现缺字回退破坏统一字族。结论：不内置字体，继续用系统 serif；风险是不同厂商 ROM 的中文 serif 回退字形/粗细存在差异（真机待验，若 Ori 真机观感不一致再评估单独的内置书法宋体方案与包体权衡）。

改动清单（v3.33 相对 v3.32 666f5cd）：`PostcardLayout.java` PHOTO_TOP 198→196、PHOTO_FOOTER_GAP 98→100；`PostcardTemplate.java` VERSION 3→4；`postcard_render_test.py` 期望值同步（196 / 1486.6666 / 100 / 922 / VERSION=4）并新增矩阵样张导出（env `POSTCARD_MATRIX_DIR` → 4:3/3:4/16:9/1:1 × 两模板 + 文案/地点/年份开关变体），`checks=484 failures=0`；`docs/postcard_module.md` 本段与 §8.3/8.4 同步。矩阵样张与测量表见工作区 `04_产品与设计/v3.33_分享版式字体改版/` 与 `12_Agent交接/v3.33_分享版式字体改版/`。

### 8.8 v3.34 竖图上限 3:4→9:16（tlg0og，2027-01-01）
依据：Ori 04:01 决定——明信片照片高度上限从 3:4 扩到 9:16，9:16 及以内竖图完整保留不裁切；横图/方图不变；3:1 以上全景与 1:3 以上长图仍中心裁剪；预览不在本任务（由集成方同步 JS 预览上限）。
- `PostcardLayout.java`：`MAX_PHOTO_HEIGHT` 由 `CONTENT_WIDTH * 4f / 3f`（1290.6667）改为 `CONTENT_WIDTH * 16f / 9f`（1720.8889，即 968×16/9）；`MIN_PHOTO_HEIGHT` 保持 16:9（544.5）；相关注释由「3:4」更新为「9:16」。
- `PostcardTemplate.java`：版式变化按模块约定递增 `VERSION` 4→5（该常量用于生成后/分享前票据复核）。
- `PostcardRenderer.java`：仅注释口径同步（9:16~16:9 内整图不剪裁）；裁剪逻辑不变。
- `postcard_render_test.py`：期望更新 + 新增用例：2:3（1000×1500）也完整保留，画布高 1822；9:16（900×1600）完整保留、photoH=1720.8889、画布=2091、源矩形=整图；>9:16（900×1800，1:2）中心裁剪到 9:16（源 900×1600、top=100）；1:3（1000×3000）改为夹到 9:16（源 1000×1777.7778、top=611.1111）；极端 10×10000 更新为 photoH=1720.8889、源高 17.7778、top=4991.1111；保留 3:1 全景（544.5，裁到 16:9）、4:3/3:4/16:9/1:1 用例；9:16+2 行附加行画布=2195。矩阵导出新增 `9x16`（900×1600）与 `1x3`（1000×3000）两组比例。
- 测试：`checks=505 failures=0`（`python3 postcard_render_test.py`，真实 android-34 javac + JDK17 内存替身），静态四项核对通过。样张与集成注意事项见 `04_产品与设计/v3.34_明信片9x16上限/` 与 `12_Agent交接/v3.34_明信片9x16上限/`。
