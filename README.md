# 遇影（Android 本地相册整理）

一个在手机本地运行的相册整理工具：像翻牌堆一样上滑丢弃、下滑保留，把攒了几年的照片和视频慢慢理干净；再用深度清理、色彩墙、回忆盲盒和那年今日，把值得留下的旧时光重新翻出来。界面以宋体、亚麻白与雾蓝为主，支持浅色与深色。

当前版本：**v3.15**（versionCode 41）· 包名 `com.self.albumclean` · Android 11 及以上

![整理首页](docs/screens/01-home.png)

## 界面一览

| 卡片整理 | 深度清理 | 色彩墙 | 回忆盲盒 |
| --- | --- | --- | --- |
| ![卡片整理](docs/screens/02-deck.png) | ![深度清理](docs/screens/03-deep-clean.png) | ![色彩墙](docs/screens/05-color-wall.png) | ![回忆盲盒](docs/screens/07-memory.png) |

还有：[大图预览](docs/screens/06-preview.png) · [截图整理](docs/screens/04-shot-clean.png) · [相簿](docs/screens/08-albums.png) · [设置](docs/screens/09-settings.png) · [关于本应用](docs/screens/12-about.png) · [联系作者](docs/screens/11-contact.png) · [深色首页](docs/screens/10-home-dark.png)

> 常规界面截图由 `ui_screenshots.mjs` 使用合成演示数据生成（不含任何真实相册内容）；关于本应用与联系作者页截图为离线合成测试渲染。

## 功能

- **卡片整理**：上滑丢弃（先进入 App 内待删箱，可撤销）、下滑保留、点图看全图；左右滑动像牌堆一样切上一张/下一张；可选整理顺序（继续上次 / 从最新 / 从最早）、随机整理、筛选（类型、相簿、年份月份）、顶部滑块快速翻到任意位置。
- **分类与时间**：仅照片、截图、视频、大文件（≥50 MB）分开整理；按年份、月份折叠浏览，月份整理完自动标记。
- **深度清理**（本机分析）：重复与相似内容、内容完全相同、低质量照片（模糊/过暗/过曝）、截图整理（超过 1 年的标旧截图建议清理，其余手动挑）、视频与录屏、大文件（手动挑）。会推荐保留最清晰的一张；收藏、已保留、已归档、受保护目录和近期原片受保护，不能被选中。待清理项先加入待删箱。
- **待删箱与系统回收站**：待删箱只是待删除清单，清空时才请求系统把文件移入回收站；移入后展示核对结果（已移入/仍在原处/待核实），并在 App 内可查看系统回收站中本应用可见的项目。
- **关于本应用与更新**：版本号下方三枚圆形图标——邮箱（打开「联系作者」页）、GitHub（用浏览器打开项目主页 `https://github.com/woodennelly-pixel/album-cleaner`）、云朵（检查更新）；下方列表依次为使用说明、隐私与数据、开源许可，最下面一行是「联系作者」。点「检查更新」或云朵图标会读取 GitHub 最新正式版。每次打开 App 会自动检查一次，有新版时弹出更新说明弹窗（展示该版本的更新内容；左侧「下载并更新」、右侧「知道了」，知道了只关闭本次，下次打开仍会提示）；确认后在应用内下载 APK（显示下载进度，不再依赖系统下载管理器与通知栏），下载并校验完成后打开系统安装器（首次会引导开启「安装未知应用」）。只访问 GitHub 公开 Releases，不上传照片与整理数据。
- **系统回收站彻底删除**：在「待删箱 → 系统回收站」可对单项或全部可核验项目点「彻底删除 / 一键彻底删除」，经 App 与 Android 系统双重确认后由系统彻底删除，不可恢复、不进入最近删除；只覆盖本应用可见的回收项目，不代表已释放空间。
- **联系作者**：在「设置 → 关于本应用」页最下面一行「联系作者」或直接点版本号下方的邮箱图标进入，可查看反馈建议与作者支付宝二维码。上方可一键复制邮箱 `woodennelly@gmail.com` 手动反馈 Bug / 功能建议，下方可扫码鼓励一下作者；页面纯本地展示，不联网、不新增权限、不上传数据。
- **大图预览与视频**：左右滑动切图；保留/待删/归档/打开；实况照片（JPEG 内嵌 MotionPhoto）自动静音播放一次，可点「实况」带声音重播；视频在应用内全屏播放（独立播放区等比居中、控件固定底部，可交系统播放器打开）。
- **旧时光**：回忆盲盒随机翻旧照片；那年今日列出往年今天的照片；色彩墙按颜色（红橙黄绿青蓝紫粉棕白灰黑）浏览全部照片，可切换每行 5 列。
- **相簿**：按系统相册目录列出每个相簿还有多少待整理，进入后只整理该相簿；整理时「归档」可移动到 `Pictures/<相册名>`（视频为 `Movies/<相册名>`）。
- **深浅色与无障碍**：跟随系统 / 浅色 / 深色；适配「减少动态效果」「降低透明度」「增强对比度」。
- **隐私**：不联网也能完整使用，无账号、无广告。照片默认只在本机处理；拍摄地点默认离线，只有手动打开「允许联网补充拍摄地点」并允许读取照片位置后，才把照片里的拍摄坐标发给公开地图服务（BigDataCloud，失败时回退 OpenStreetMap）反查城市和行政区，不上传照片本身。

## 下载与安装

- 最新版见 [Releases](https://github.com/woodennelly-pixel/album-cleaner/releases/latest)。
- 直接下载 v3.15：[album-cleaner-v3.15.apk](https://github.com/woodennelly-pixel/album-cleaner/releases/download/v3.15/album-cleaner-v3.15.apk)
- 从 v3.10 起支持应用内检查更新（v3.12 起启动有新版时弹窗展示更新内容）；更早的已发布版本（如 v3.5）需先手动安装一次 v3.10+，之后才能收到 App 内更新提示。
- 用文件管理器打开 APK，允许「安装未知应用」后安装；覆盖安装同签名旧版会保留整理进度。
- 首次打开点「允许访问相册」，系统弹窗选「允许全部」（Android 14+ 若出现「选择照片和视频」的部分授权，选全部允许；之后也可在首页横幅或设置里改回全部）。
- 整理进度只保存在本机 App 内；卸载 App 不会恢复已移入回收站或已删除的文件。

历史迭代版本也保留在 Releases：
[v1.2](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/v1.2) · [v1.3](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/v1.3) · [v1.4](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/v1.4)（早期「相册整理」）· [v3.2 / v3.3 / v3.4 归档](https://github.com/woodennelly-pixel/album-cleaner/releases/tag/apk-history)（v3.4 原包丢失，由同一源码提交 `daab984` 重建，未改代码；校验和见该页说明）。

完整操作说明见 [使用说明.md](使用说明.md)。

## 最近更新

### v3.15（versionCode 41，2026-12-30）
- 关于本应用页改版：移除版本号下方的帆船插画；版本号下方新增三枚圆形图标——邮箱（打开联系作者页）、GitHub（用浏览器打开项目主页 `https://github.com/woodennelly-pixel/album-cleaner`）、云朵（检查更新）；「联系作者」从设置页移到关于本应用页最下面一行。「请作者喝奶茶」相关文案统一改为「鼓励一下作者」。其余功能未改；离线合成测试通过，真机待验。

### v3.14（versionCode 40，2026-12-30）
- 新增「联系作者」页：设置 → 关于本应用 下方进入；上栏「反馈建议」可复制作者邮箱 `woodennelly@gmail.com` 反馈 Bug 或功能建议；下栏「请作者喝个奶茶」展示支付宝收款二维码。页面纯本地展示，不联网、不新增权限、不收集数据；日/夜模式自适应。

### v3.13（versionCode 39，2026-12-30）
- 深度清理设置页界面整理：与「整理统计」统一为「灰色小标题 + 白色卡片 + 细分隔线」层级，卡片底色由米色改为白色；选项（灵敏度、近期原片、受保护目录）改为带描边的胶囊并自动换行，不再出现被截断的横向滚动；开关行增加分隔线与间距；修复按钮/文字糊在一起的问题。功能、数据与存储逻辑未改。

### v3.12（versionCode 38，2026-12-30）
- 启动更新弹窗：打开 App 检测到新版时弹出（配色随遇影日/夜主题），展示该版本更新内容；左侧「下载并更新」，右侧「知道了」（只关闭本次，下次打开仍提示）。
- 每次打开 App 自动检查一次 GitHub 最新正式版（不再 24 小时节流、不再跳过版本）；更新说明来自 Release 说明，按纯文本安全渲染。

### v3.10（versionCode 36，2026-12-30）
- 应用内更新：设置 → 关于本应用 → 检查更新（启动时每 24 小时最多自动检查一次，可跳过版本）；只选 GitHub 最新正式版 Release 的 APK，显示版本/大小确认后在应用内下载并交给系统安装器安装，升级不丢数据。
- 系统回收站：支持单项/一键彻底删除（经系统确认，不可恢复、不进入最近删除，不代表释放空间）；回收站说明合并为可折叠卡片，首次打开自动展开。
- 归档搜索：修复搜索框输入不生效的问题（按相册名称/路径，不区分大小写）。

### v3.5（versionCode 31，2026-12-30）
- 移除 OCR：删除 ML Kit 中文文字识别（依赖、原生桥、识别界面和识别文本缓存），APK 从约 21.5 MB 降到 486 KB。
- 截图整理改为按拍摄时间列出，超过 1 年的旧截图标注建议清理，其余手动勾选。

### v3.4（versionCode 30，2026-12-30）
- 视频播放器改为独立居中播放区：视频等比完整显示并水平、垂直居中，播放控件固定在底部安全区上方，不再跟随视频高度停在屏幕中间。

## 自行构建

环境要求：Android SDK Platform 34、Build-Tools 34.0.0、JDK 17、Gradle 8.7。

```bash
export ANDROID_HOME=/path/to/android-sdk
bash build.sh
# 产物：android/app/build/outputs/apk/release/app-release.apk
```

当前 Release 构建使用 debug 签名，适合个人自用；如果要做长期分发或上架，请换成自己的签名证书。

## 项目结构

- `android/app/src/main/assets/www/`：WebView 前端（原生 JS + CSS，含弹簧动效 `motion.js`）
- `android/app/src/main/java/com/self/albumclean/`：`MainActivity.java`（相册访问、缩略图解码、媒体操作）、`PlayerActivity.java`（应用内视频播放）、`DeepScan.java` / `DeepCache.java`（深度清理扫描与缓存）等
- `build.sh`：构建并复制 APK
- `使用说明.md`：用户操作说明
- `docs/screens/`：当前界面截图；`docs/preview.png` 为首页图
- `ui_screenshots.mjs`：生成界面截图（合成演示数据）
- `ocr_removal_test.mjs`、`preview_test.mjs`、`stage4_test.mjs`、`deck_sync_test.mjs`、`trash_verify_test.mjs`、`touch_probe.mjs`：前端 Playwright 回归脚本
