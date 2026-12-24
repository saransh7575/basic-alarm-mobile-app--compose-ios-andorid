# Publishing Nightbell to the Apple App Store & Google Play Store

Nightbell uses **Capacitor** (`com.nightbell.alarm`) on top of React, TypeScript, and Tailwind CSS so you can compile and publish one codebase to both the **Google Play Store** and the **Apple App Store**.

## 1. Prerequisites on Your Machine

- **Node.js 20+**
- **Android Studio** (for Google Play Store `.aab` builds)
- **macOS with Xcode 15+** and an **Apple Developer Account** (for iOS App Store `.ipa` builds)

## 2. Generate Native iOS & Android Projects

Export or clone this repository, install dependencies, build the web bundle, and add both native platforms:

```bash
npm install
npm run build
npx cap add ios
npx cap add android
npx cap sync
```

Whenever you update UI or alarm logic later, re-sync with:

```bash
npm run build && npx cap sync
```

## 3. Google Play Store Setup (Android)

1. Open the Android project:
   ```bash
   npx cap open android
   ```
2. In `android/app/src/main/AndroidManifest.xml`, add the exact alarm permissions inside `<manifest>`:
   ```xml
   <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
   <uses-permission android:name="android.permission.USE_EXACT_ALARM" />
   <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
   <uses-permission android:name="android.permission.VIBRATE" />
   ```
3. Place your alarm sound file at `android/app/src/main/res/raw/dawn_chime.wav` (and a small white monochrome status icon at `android/app/src/main/res/drawable/ic_stat_nightbell.png`).
4. In **Google Play Console → App content → Exact alarm permission declaration**, select **Alarm clock** as the app's core functionality so `USE_EXACT_ALARM` passes review.
5. Generate a signed App Bundle (`.aab`) via **Build → Generate Signed Bundle / APK** and upload to Google Play Console.

## 4. Apple App Store Setup (iOS)

1. Open the iOS project in Xcode:
   ```bash
   npx cap open ios
   ```
2. Under **Signing & Capabilities**, select your Apple Developer team and confirm Bundle Identifier `com.nightbell.alarm`.
3. Add a short custom alarm sound file named `dawn_chime.caf` (under 30 seconds) to the Xcode **App** target resources so local notifications play your custom tone.
4. Note on Apple limits: Nightbell automatically keeps scheduled notifications under Apple's 64 pending local notification limit by prioritizing the soonest upcoming occurrences.
5. Archive with **Product → Archive** and upload to **App Store Connect** / TestFlight.

## 5. App Icons & Splash Screens

Place a `1024x1024` icon at `assets/icon.png` (pure black background `#000000` with warm amber `#F59E0B` mark) and a matching splash image at `assets/splash.png`, then run:

```bash
npx @capacitor/assets generate --iconBackgroundColor '#000000' --splashBackgroundColor '#000000'
```
