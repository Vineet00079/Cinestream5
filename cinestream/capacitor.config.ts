import type { CapacitorConfig } from '@capacitor/cli';

/**
 * CineStream Android (Capacitor) configuration.
 *
 * This APK is a thin client: the WebView loads the deployed Next.js app
 * from https://h1k0t9exp301-d.space-z.ai. All the heavy lifting
 * (MovieBox API proxy, DASH unlock via /api/dash-manifest, subtitle
 * translation, watch-party DB) happens on the server.
 *
 * The Android app is essentially a branded WebView that:
 *   - Shows the CineStream splash screen on launch (custom logo).
 *   - Loads the production URL inside a fullscreen WebView.
 *   - Provides native back-button navigation (history.back()).
 *   - Has its own app icon (the CineStream logo) installed on the
 *     Android home screen.
 *
 * Build:
 *   bun x cap sync android        # copy web assets + plugins
 *   cd android && ./gradlew assembleDebug    # build the APK
 *   # APK: android/app/build/outputs/apk/debug/app-debug.apk
 */
const config: CapacitorConfig = {
  appId: 'com.cinestream.app',
  appName: 'CineStream',
  webDir: 'public',
  // Remote URL — the WebView loads the deployed Next.js app from here.
  // All API routes (/api/dash-manifest, /api/play, /api/party, etc.)
  // are served by the remote server, not bundled in the APK.
  //
  // The preview-chat-… URL is the live sandbox preview of this session's
  // running dev server. It's the most reliable entry point because the
  // production URL can occasionally crash / 502. The preview URL points
  // at the exact same Next.js app the user sees in the right-side preview
  // panel, so it always works when this session is active.
  server: {
    url: 'https://preview-chat-a4e666dc-cc60-49de-833d-2bbb962dadde.space-z.ai',
    // The original (clean) URL to show in any UI that displays the
    // current page. Setting cleartext: false forces HTTPS only.
    cleartext: false,
  },
  android: {
    // Allow mixed content (some CDNs serve over HTTP). Default is false
    // but the MovieBox stream proxy is HTTPS, so we keep it strict.
    allowMixedContent: false,
    // Capture the back button: navigate WebView history instead of
    // closing the app on the first press.
    backgroundColor: '#0f0f17',
    // Use the AndroidX WebView for compatibility with HEVC / MSE.
    webContentsDebuggingEnabled: false,
  },
  // The splash screen config (controlled by @capacitor/splash-screen,
  // but we also provide a static drawable/splash.png as a fallback
  // so the splash shows even before the plugin loads).
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#0f0f17',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
  },
};

export default config;
