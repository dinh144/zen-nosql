# zen for Android

This build uses a small native Android WebView shell for the existing online Studio. The web sign-in and server-authorized buyer, seller and administrator experiences remain the shared source of truth. The shell adds Android back navigation, the system document picker for photo upload, adaptive icon art and a retry screen for lost connectivity.

| Approach | Fit for this online-only build |
| --- | --- |
| Expo or React Native | Best if zen needs substantial native screens, offline state or deep platform APIs. Today it would either wrap the same site with another runtime or duplicate three role experiences. [Expo](https://docs.expo.dev/) |
| Trusted Web Activity | Good production candidate after hosting exists. Retains Chrome capabilities and full-screen presentation, but origin ownership must be verified via Digital Asset Links and an HTTPS deployment with the real certificate. No deployment is part of this task. [Chrome](https://developer.chrome.com/docs/android/trusted-web-activity/overview/) |
| Native WebView | Direct debug APK now, reuses all web routes, and supports the system photo picker. No JavaScript bridge, file navigation or third-party cookies are enabled. Only the configured origin and Stripe's payment host open in the app. [Android](https://developer.android.com/develop/ui/views/layout/webapps) |

Use the existing Android SDK 36 and JDK 17. From `android/`, run `JAVA_HOME=/usr/lib/jvm/java-17-openjdk gradle assembleDebug`. The debug APK normally builds with `http://10.0.2.2:4418` for the emulator. Select an existing HTTPS server with `-PzenOrigin=https://your-server.example` for sideloading on a physical device. The Android package does not include server secrets or an offline copy of the site. The local cleartext build is intended for development only.

The debug APK is at `android/app/build/outputs/apk/debug/app-debug.apk`. Android SDK 36's apksigner verifies the v2 signature. The build runs on the existing `pixel_api36` emulator and launches the native shell with the live local Studio.
