# 遇影（Android 自用版）

一个在手机本地运行的相册清理工具：参考 Slidebox 的卡片整理方式，用「上滑丢弃、下滑保留、左右翻看」把攒了几年的照片慢慢清干净。界面按 Apple HIG / Soft Minimal 的方向重做，支持浅色与深色。

![界面预览](docs/preview.png)

## 功能

- **卡片式整理**：上滑丢弃（先进入待删箱，可撤销）、下滑保留；左右滑动卡片像牌堆一样切换上一张/下一张。
- **待删箱**：清空时才请求系统把文件移入回收站；Android 回收站约 30 天后自动清除。
- **相似内容**：照片、视频、截图可以分开比对，也可只扫描某个月份；默认保留画质最好的，一键把其余移入待删箱。
- **按时间清理**：按年份、月份分组；支持「随机一个没清理的时间段」，清完一个月自动跳下一个。
- **大图预览**：左右滑动或点箭头切换；视频可在应用内全屏播放；可保留、丢弃、归档到相册或交给系统应用打开。
- **实况照片**：识别 XMP 中带 MotionPhoto 的 JPEG，卡片、信息面板和大图预览带「实况」标记；预览时自动静音播放一次内嵌动态，点「实况」可带声音重播，播放失败时保留静态图并提示。
- **旧时光**：回忆盲盒随机翻开旧照片；那年今日列出往年今天拍的照片。两者都支持和主页一致的上下滑去留。
- **深浅色**：底部「更多 → 外观 → 主题」可选跟随系统 / 浅色 / 深色，选择会记住；状态栏和导航栏同步切换。
- **外观**：宋体界面、极淡雾蓝渐变背景、纯白卡片与墨色主按钮，图标统一为单色线性；底部导航与面板使用毛玻璃材质；适配系统「减少动态效果 / 降低透明度 / 增强对比度」。

默认不联网处理，无账号、无广告；拍摄地点优先只在本机缓存。只有手动打开「允许联网补充拍摄地点」并允许「读取照片位置」后，才会把照片里的拍摄坐标发送给公开地图服务反查城市和行政区，不上传照片本身。

## 下载与安装

- 在 [Releases](https://github.com/woodennelly-pixel/album-cleaner/releases/latest) 下载最新 APK。
- 直接下载 v3.5：[album-cleaner-v3.5.apk](https://github.com/woodennelly-pixel/album-cleaner/releases/download/v3.5/album-cleaner-v3.5.apk)
- 用文件管理器打开 APK，允许「安装未知应用」后安装；覆盖安装旧版会保留整理进度。
- 首次打开点「允许访问相册」，系统弹窗选「允许全部」（Android 14+ 若出现部分授权选项，选全部允许）。
- 开启联网补充地点时，系统还会询问「读取照片位置」；拒绝后地点会显示「未授权读取照片位置」，不影响整理和删除。
- 整理进度只保存在本机 App 内；卸载 App 不会恢复已移入回收站或已删除的文件。

完整操作说明见 [使用说明.md](使用说明.md)。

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
- `android/app/src/main/java/com/self/albumclean/MainActivity.java`：相册访问、缩略图解码、媒体操作、应用内视频播放
- `build.sh`：构建并复制 APK
- `使用说明.md`：功能与手势说明
- `docs/preview.png`：界面预览

## 说明

- 原始整理进度、已清理时间段等状态保存在 WebView 本地存储（App 私有目录）。
- 归档会把图片移到 `Pictures/<相册名>/`，视频移到 `Movies/<相册名>/`。
- 删除/移动通过 Android `MediaStore` 的回收站请求完成，系统会弹出确认框。
