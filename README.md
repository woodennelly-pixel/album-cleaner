# 遇影（Android 本地相册整理）

一个在手机本地运行的相册整理工具：像翻牌堆一样上滑丢弃、下滑保留，把攒了几年的照片和视频慢慢理干净；再用深度清理、色彩墙、回忆盲盒和那年今日，把值得留下的旧时光重新翻出来。界面以宋体、亚麻白与雾蓝为主，支持浅色与深色。

当前正式版：**v3.33**（versionCode 59）· 包名 `com.self.albumclean` · Android 11 及以上

![整理首页](docs/screens/01-home.png)

## 最近更新（v3.33）

- 新增「照片背后的故事」：可为照片和视频写下最多 500 字故事，只保存在本机；换图、删除后重建、备份恢复或同时保存时不会串写或复活已删文字，超过字数会保留全文并提示，不再悄悄截断。
- 新增回忆明信片分享：回忆盲盒、那年今日的单张图片可先看真实预览，填写最多 60 字手记并选择是否显示年份、地点，再生成明信片并通过系统分享；不会自动写入相册，成图不带 EXIF/GPS，也不预填照片故事。
- 回忆明信片使用两套配色与来源标题（回忆盲盒 / 那年今日），版式随照片比例调整，预览与最终成图使用同一组日期、时间、手记与地点。
- 实况照片识别结果默认缓存在本机，再次打开相册减少重复核对；旧待删箱里的实况项打开时补做一次核对，核对未完成仍会阻止危险删除。
- 已知 P2：快速翻页后立即点「上一张」或点图预览可能无响应（BUG-018），本轮未改该交互，不影响整理与删除数据。

## 界面一览

| 卡片整理 | 深度清理 | 色彩墙 | 回忆盲盒 |
| --- | --- | --- | --- |
| ![卡片整理](docs/screens/02-deck.png) | ![深度清理](docs/screens/03-deep-clean.png) | ![色彩墙](docs/screens/05-color-wall.png) | ![回忆盲盒](docs/screens/07-memory.png) |

还有：[大图预览](docs/screens/06-preview.png) · [截图整理](docs/screens/04-shot-clean.png) · [相簿](docs/screens/08-albums.png) · [设置](docs/screens/09-settings.png) · [深色首页](docs/screens/10-home-dark.png)

> 截图由 `ui_screenshots.mjs` 使用合成演示数据生成，展示当前界面，不含任何真实相册内容。

## 功能

- **卡片整理**：上滑丢弃（先进入 App 内待删箱，可撤销）、下滑保留、点图看全图；左右滑动像牌堆一样切上一张/下一张；可选整理顺序（继续上次 / 从最新 / 从最早）、随机整理、筛选（类型、相簿、年份月份）；顶部滑块快速翻到任意位置。整理进度保存在本机，重新打开可继续整理。
- **分类与时间**：仅照片、截图、视频、大文件（≥ 50 MB）分开整理；按年份、月份折叠浏览，月份整理完自动标记。支持按名称搜索相册。
- **深度清理**（本机分析）：重复与相似内容、内容完全相同、低质量照片（模糊/过暗/过曝）、截图整理（超过 1 年的标旧截图建议清理，其余手动挑）、视频与录屏、大文件（手动挑）。相似组会推荐保留最清晰的一张；收藏、已保留、已归档、受保护目录和近期原片受保护，不能被选中。待清理项先加入待删箱。
- **待删箱与系统回收站**：待删箱只是待删除清单，清空时才请求系统把文件移入回收站；移入后展示核对结果（已移入 / 仍在原处 / 待核实），并可在 App 内查看系统回收站中本应用可见的项目。在系统回收站列表中，可对单项或全部可核验项目点「彻底删除 / 一键彻底删除」，经 App 与 Android 系统双重确认后彻底删除，不可恢复、不进入最近删除；只覆盖本应用可见的回收项目，不代表已释放空间。
- **大图预览与视频**：左右滑动切图；保留 / 待删 / 归档 / 打开；实况照片（JPEG 内嵌 MotionPhoto）自动静音播放一次，可点「实况」带声音重播；视频在应用内全屏播放（独立居中播放区、等比完整显示、控件固定底部，可交系统播放器打开）。
- **旧时光**：回忆盲盒随机翻旧照片；那年今日列出往年今天的照片；色彩墙按颜色（红橙黄绿青蓝紫粉棕白灰黑）浏览全部照片，可切换每行 5 列。回忆卡片可为照片写故事，也可做成「回忆明信片」交给系统分享面板。
- **照片故事**：在照片信息面板或大图预览里留下一段文字（只存在本机、不写原图），预览与回忆卡片会显示它；可编辑、可删除。
- **相簿与归档**：按系统相册目录列出每个相簿还有多少待整理，进入后只整理该相簿；整理时「归档」可移动到 `Pictures/<相册名>`（视频为 `Movies/<相册名>`）。
- **整理统计**：在设置中查看整理进度与统计。
- **应用内检查更新**：点检查更新或启动 App 时自动检查一次 GitHub 最新正式版；有新版时弹出按遇影日/夜配色设计的更新说明弹窗（标题「发现新版本」，展示本次更新内容，左侧「下载并更新」、右侧「知道了」，知道了仅关闭本次，下次打开仍会提示）。确认后由系统下载 APK、发出下载通知并打开系统安装器（首次会引导开启「安装未知应用」）。只访问 GitHub 公开 Releases，不上传照片与整理数据。
- **外观与无障碍**：跟随系统 / 浅色 / 深色；适配「减少动态效果」「降低透明度」「增强对比度」；支持调整默认整理顺序、拍摄地点策略、深度清理灵敏度与受保护目录、滑动振动反馈、整理时保持屏幕常亮、显示照片详细信息等。
- **隐私**：不联网也能完整使用，无账号、无广告。照片默认只在本机处理；拍摄地点默认离线，只有手动打开「允许联网补充拍摄地点」并允许读取照片位置后，才把照片里的拍摄坐标发给公开地图服务（BigDataCloud，失败时回退 OpenStreetMap）反查城市和行政区，不上传照片本身。

## 下载与安装

- 最新版见 [Releases](https://github.com/woodennelly-pixel/album-cleaner/releases/latest)。
- 直接下载 v3.33：[album-cleaner-v3.33.apk](https://github.com/woodennelly-pixel/album-cleaner/releases/download/v3.33/album-cleaner-v3.33.apk)
- 从 v3.10 起支持应用内检查更新（v3.12 起启动有新版时弹窗展示更新内容）；更早的已发布版本（如 v3.5）需先手动安装一次 v3.10+，之后才能收到 App 内更新提示。
- 用文件管理器打开 APK，允许「安装未知应用」后安装；覆盖安装同签名旧版会保留整理进度。
- 首次打开点「允许访问相册」，系统弹窗选「允许全部」（Android 14+ 若出现「选择照片和视频」的部分授权，选全部允许；之后也可在首页横幅或设置里改回全部）。
- 整理进度只保存在本机 App 内；卸载 App 不会恢复已移入回收站或已删除的文件。

历史迭代版本也保留在 Releases：
[v1.2](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/v1.2) · [v1.3](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/v1.3) · [v1.4](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/v1.4)（早期「相册整理」）· [v3.2 / v3.3 / v3.4 归档](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/apk-history)（v3.4 原包丢失，由同一源码提交 `daab984` 重建，未改代码；校验和见该页说明）。

完整操作说明见 [使用说明.md](使用说明.md)。

## 自行构建

环境要求：Android SDK Platform 34、Build-Tools 34.0.0、JDK 17、Gradle 8.7。

```bash
export ANDROID_HOME=/path/to/android-sdk
bash build.sh
# 产物：android/app/build/outputs/apk/release/app-release.apk
```

当前 Release 构建使用 debug 签名；如需长期分发或上架，请换成自己的签名证书。

## 项目结构

- `android/app/src/main/assets/www/`：WebView 前端（原生 JS + CSS，含弹簧动效 `motion.js`）
- `android/app/src/main/java/com/self/albumclean/`：`MainActivity.java`（相册访问、缩略图解码、媒体操作）、`PlayerActivity.java`（应用内视频播放）、`DeepScan.java` / `DeepCache.java`（深度清理扫描与缓存）等
- `build.sh`：构建并复制 APK
- `使用说明.md`：用户操作说明
- `docs/screens/`：当前界面截图；`docs/preview.png` 为首页图
- `ui_screenshots.mjs`：生成界面截图（合成演示数据）
- `ocr_removal_test.mjs`、`preview_test.mjs`、`stage4_test.mjs`、`deck_sync_test.mjs`、`trash_verify_test.mjs`、`touch_probe.mjs`：前端 Playwright 回归脚本
