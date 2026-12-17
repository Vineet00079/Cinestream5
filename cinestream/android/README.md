# CineStream — Android APK

A thin Android client for **CineStream**, built with [Capacitor](https://capacitorjs.com/). The APK is essentially a branded WebView that loads the deployed Next.js app from `https://preview-chat-a4e666dc-cc60-49de-833d-2bbb962dadde.space-z.ai`.

## What's in the box

| File | What it is |
|------|------------|
| `cinestream-android.apk` | The built debug APK (12 MB, ready to install) |
| `android/` | The full Capacitor Android project (open in Android Studio or build with `gradlew`) |
| `capacitor.config.ts` | Capacitor config — sets the WebView URL, splash screen, and Android options |
| `scripts/build-android-apk.sh` | One-command rebuild script |
| `scripts/generate-icons.py` | Regenerates all icons + splash PNGs from `public/logo.png` |

## What the APK does

- **Launches with the branded splash screen** — the CineStream "film-strip C" logo on a dark navy background, fades to the app after 1.5s.
- **Loads the production URL** (`https://preview-chat-a4e666dc-cc60-49de-833d-2bbb962dadde.space-z.ai`) in a fullscreen WebView. All the heavy lifting — MovieBox API proxy, DASH unlock via `/api/dash-manifest`, subtitle translation, watch-party DB — happens on the server.
- **App icon** on the home screen is the CineStream logo (adaptive icon for Android 8+).
- **Back button** navigates the WebView's history instead of closing the app on first press.
- **HTTPS only** (`cleartext: false`) — no mixed content allowed.

## Install the APK on your phone

1. **Enable unknown sources** on your Android phone:
   - Settings → Apps → Special access → Install unknown apps → (your file manager) → Allow
2. **Copy the APK to your phone** (`cinestream-android.apk`, 12 MB).
3. **Tap the APK file** in your file manager → Install → Open.
4. The splash screen shows the CineStream logo, then the app loads.

The APK is signed with the Android debug key (Capacitor default), which is fine for personal use and testing. For Play Store distribution you'd need to sign with a release keystore.

## Build the APK yourself

Requirements:
- **Java 21 JDK** (must include `javac`, not just the JRE)
- **Android SDK** with `platforms;android-36` and `build-tools;36.0.0`

```bash
# 1. Set up environment
export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=/path/to/android-sdk
export ANDROID_SDK_ROOT=$ANDROID_HOME

# 2. Build
bash scripts/build-android-apk.sh

# 3. Install on a connected device (with USB debugging enabled)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

If you don't have the Android SDK installed, the easiest way is to install [Android Studio](https://developer.android.com/studio) which bundles everything. Or use the command-line tools:

```bash
# Download cmdline-tools from https://developer.android.com/studio#command-line-tools-only
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"
```

## Customize the brand

To regenerate all icons + splash screens after changing the logo:

```bash
# 1. Replace public/logo.png with your new logo (square PNG, ≥1024x1024)
# 2. Run the icon generator
python3 scripts/generate-icons.py
# 3. Sync + rebuild
bash scripts/build-android-apk.sh
```

The icon generator produces:
- `public/favicon-{16,32,48}.png` — browser tab icons
- `public/apple-touch-icon.png` — iOS home screen icon (180x180)
- `public/icon-{192,512}.png` — PWA manifest icons
- `android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png` — Android launcher icon at all density buckets
- `android/app/src/main/res/mipmap-*/ic_launcher_foreground.png` — adaptive icon foreground
- `android/app/src/main/res/drawable*/splash.png` — splash screen at all densities + orientations

## App configuration

The Capacitor config (`capacitor.config.ts`) sets:
- `appId: com.cinestream.app`
- `appName: CineStream`
- `server.url: https://preview-chat-a4e666dc-cc60-49de-833d-2bbb962dadde.space-z.ai` — the WebView target
- `android.backgroundColor: #0f0f17` — matches the app's dark theme background
- `SplashScreen.launchShowDuration: 1500` ms before auto-hiding
- `SplashScreen.androidScaleType: CENTER_CROP` — fills the screen with the logo

To point the APK at a different server URL (e.g. for staging), edit `capacitor.config.ts` → run `bun x cap sync android` → rebuild.

## Tech stack

- Capacitor 8.5.3 (Android platform)
- Android Gradle Plugin 8.x, Kotlin 1.9
- compileSdkVersion 36 (Android 16), minSdkVersion 24 (Android 7.0)
- AndroidX WebView with HEVC + MSE support (for the DASH 1080P unlock)
- Java 21 JDK (Temurin or OpenJDK)

See the parent `README.md` for the full CineStream web app documentation.
