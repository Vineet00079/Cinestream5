#!/usr/bin/env bash
# Build the CineStream Android APK.
#
# Requirements:
#   - Java 21 JDK (with javac) on PATH or set JAVA_HOME
#   - Android SDK with platforms;android-36 and build-tools;36.0.0
#     (set ANDROID_HOME or ANDROID_SDK_ROOT)
#
# Output:
#   android/app/build/outputs/apk/debug/app-debug.apk
#
# After a successful build, install on a connected device with:
#   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
#
# Or copy the APK to your phone and tap to install (enable "Install from
# unknown sources" in Android settings first).

set -e

cd "$(dirname "$0")/.."

# Make sure Capacitor's web assets are up to date (copies public/ →
# android/app/src/main/assets/public/ and updates capacitor.config.json).
bun x cap sync android

# Build the debug APK. Capacitor ships its own gradle wrapper, so we
# don't need a system Gradle install.
cd android
chmod +x gradlew
./gradlew assembleDebug --no-daemon

# Show the path to the built APK
APK=app/build/outputs/apk/debug/app-debug.apk
if [ -f "$APK" ]; then
  echo ""
  echo "✓ APK built successfully:"
  echo "  $(pwd)/$APK"
  echo "  size: $(du -h "$APK" | cut -f1)"
  echo ""
  echo "Install on a connected device with:"
  echo "  adb install -r $APK"
else
  echo "✗ Build failed — APK not found at $APK"
  exit 1
fi
