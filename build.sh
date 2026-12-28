#!/bin/bash
set -e
cd "$(dirname "$0")"
export ANDROID_HOME=${ANDROID_HOME:-/opt/android-sdk}
export ANDROID_SDK_ROOT=$ANDROID_HOME
if [ -z "$JAVA_HOME" ] && [ -d /usr/lib/jvm/java-17-openjdk-arm64 ]; then
  export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-arm64
fi
GRADLE=${GRADLE:-$(command -v gradle || true)}
if [ -z "$GRADLE" ] && [ -x /opt/gradle-8.7/bin/gradle ]; then
  GRADLE=/opt/gradle-8.7/bin/gradle
fi
if [ -z "$GRADLE" ]; then
  echo "请先安装 Gradle 8.7，或设置 GRADLE 环境变量" >&2
  exit 1
fi
AAPT2_ARG=()
# 本机（ARM Ubuntu proot）需要 qemu 包装的 aapt2；普通开发机不会走这里
if [ -x /opt/aapt2-bin/aapt2 ]; then
  AAPT2_ARG=(-Pandroid.aapt2FromMavenOverride=/opt/aapt2-bin/aapt2)
fi
cd android
"$GRADLE" --no-daemon "${AAPT2_ARG[@]}" assembleRelease
APK=app/build/outputs/apk/release/app-release.apk
echo "APK: $(pwd)/$APK"
if [ -d /sdcard/Download/DSH-Go ]; then
  cp "$APK" /sdcard/Download/DSH-Go/相册整理.apk
  echo "Copied: /sdcard/Download/DSH-Go/相册整理.apk"
fi
