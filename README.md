# Nightbell

An AMOLED dark bedside alarm clock built with React 19, TypeScript, Tailwind CSS v4, and Capacitor 9. The same codebase runs in the browser for quick development and packages into native iOS (App Store) and Android (Google Play) apps via Capacitor.

**Live Preview:** [https://nightbell.ai.studio](https://nightbell.ai.studio)

---

## App Preview

| Alarm List | Edit Alarm | Ringing Screen | Bedside Mode |
| :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/alarm-list.jpg" alt="Nightbell alarm list screen" width="200" /> | <img src="./docs/screenshots/alarm-editor.jpg" alt="Nightbell edit alarm bottom sheet" width="200" /> | <img src="./docs/screenshots/ringing.jpg" alt="Nightbell full-screen ringing screen" width="200" /> | <img src="./docs/screenshots/bedside-mode.jpg" alt="Nightbell dimmed bedside nightstand mode" width="200" /> |

*(Rendered preview images of the four primary screens. Regenerate from live simulator/device captures before final App Store / Google Play listing submission.)*

---

## How It Works (Big Picture)

There is no backend or database. `App.tsx` owns all state (`alarms`, `snoozes`, `prefs`, `ringing`), persists every change straight to `localStorage`, and mirrors the schedule into the OS via Capacitor's `LocalNotifications` plugin when running on a phone.

```mermaid
flowchart LR
  subgraph UI["UI Layer (src/components)"]
    Row["AlarmRow"]
    Editor["AlarmEditorModal"]
    Ring["RingingOverlay"]
    Bedside["BedsideMode"]
  end

  App["App.tsx\n(state + 1s scheduler tick)"]

  subgraph Services["Service Layer (src/services)"]
    Storage["storage.ts\nlocalStorage"]
    Audio["audioEngine.ts\nWeb Audio API"]
    Bridge["nativeBridge.ts\nCapacitor wrapper"]
  end

  subgraph Native["Native OS (iOS / Android only)"]
    LN["@capacitor/local-notifications\nAlarmManager / UNUserNotificationCenter"]
    Haptics["@capacitor/haptics"]
    StatusBar["@capacitor/status-bar"]
    AppLife["@capacitor/app\nappStateChange"]
  end

  UI -->|user actions| App
  App -->|props| UI
  App -->|read / write| Storage
  App -->|start / stop / preview| Audio
  App -->|sync / perms / vibrate| Bridge
  Editor -->|preview tone| Audio
  Bridge --> LN
  Bridge --> Haptics
  Bridge --> StatusBar
  AppLife -->|foreground refresh| App
```

On the web, `nativeBridge.ts` checks `Capacitor.isNativePlatform()` and turns notification scheduling into a safe no-op while falling back to `navigator.vibrate()` for haptics. The 1-second foreground clock loop in `App.tsx` handles ringing directly in both environments.

---

## Key Runtime Flows

### 1. Creating, Editing, or Toggling an Alarm

We intentionally do **not** ask for notification permissions on cold start (Apple App Store review guidelines discourage premature prompts). Permissions are requested lazily the first time a user saves or turns on an alarm on a native device.

```mermaid
sequenceDiagram
  actor User
  participant Editor as AlarmEditorModal
  participant App as App.tsx
  participant Store as storage.ts
  participant Bridge as nativeBridge.ts
  participant OS as iOS / Android OS

  User->>Editor: Set 12h time, repeats, snooze, tone
  opt User taps Preview
    Editor->>Editor: audioEngine.start(toneId, fadeIn, preview=true)
    Note over Editor: Preview fade-in is clamped to max 2.5s
  end
  User->>Editor: Tap Save
  Editor->>App: onSave(alarm)
  App->>App: Update alarms state & clear stale snooze for alarm.id
  App->>Store: saveAlarms(alarms) & saveSnoozes(snoozes)
  App->>Bridge: requestAlarmPermissions() [only if status === 'prompt']
  Bridge->>OS: LocalNotifications.requestPermissions()
  Note over App,Bridge: useEffect([alarms, snoozes]) fires automatically
  App->>Bridge: syncNativeAlarms(alarms, snoozes)
  Bridge->>OS: Cancel all pending notifications
  Bridge->>Bridge: Build queue (snoozes + once + next weekday per repeat)
  Bridge->>Bridge: Sort soonest first & cap at 60 alerts (iOS 64 limit)
  Bridge->>OS: LocalNotifications.schedule(limited)
```

### 2. Alarm Firing (Foreground Tick vs. Background Notification)

Because an alarm can fire either while the app is open (or in Bedside Mode) or when the app is backgrounded/closed on a phone, there are two entry paths into `startRinging()`.

```mermaid
sequenceDiagram
  participant Clock as 1s setInterval (App.tsx)
  participant OS as iOS / Android OS
  participant Bridge as nativeBridge.ts
  participant App as App.tsx
  participant Audio as audioEngine.ts
  participant Ring as RingingOverlay

  alt Path A: App is open (web or Bedside Mode)
    Clock->>App: Tick every 1000ms
    App->>App: Check due snoozes first (targetTimestamp <= now)
    App->>App: Else check enabled alarms matching hour, min, weekday
    App->>App: Guard with lastTriggeredKey ("YYYY-MM-DD-HH:mm")
    App->>App: Save lastTriggeredKey so it won't re-fire this minute
    App->>Audio: start(toneId, fadeInSeconds, preview=false)
    App->>Bridge: triggerAlarmVibration() every 2.4s
    App->>Ring: Render full-screen ringing screen
  else Path B: Native OS notification arrives or is tapped
    OS->>Bridge: localNotificationReceived / localNotificationActionPerformed
    Bridge->>App: onTrigger(notification.extra)
    App->>App: Ignore if ringingRef.current is already active
    App->>Audio: start(toneId, fadeInSeconds, preview=false)
    App->>Bridge: triggerAlarmVibration() every 2.4s
    App->>Ring: Render full-screen ringing screen
  end
```

### 3. Snooze & Dismiss Lifecycle

```mermaid
sequenceDiagram
  actor User
  participant Ring as RingingOverlay
  participant App as App.tsx
  participant Audio as audioEngine.ts
  participant Bridge as nativeBridge.ts

  alt User taps Snooze
    User->>Ring: Tap "Snooze X min"
    Ring->>App: onSnooze()
    App->>Audio: stop() + clear vibration interval
    App->>App: Replace any existing snooze for this alarmId
    App->>App: targetTimestamp = Date.now() + snoozeMinutes * 60_000
    App->>Bridge: syncNativeAlarms() schedules snooze notification
  else User taps Dismiss
    User->>Ring: Tap "Dismiss"
    Ring->>App: onDismiss()
    App->>Audio: stop() + clear vibration interval
    App->>App: Remove active snooze for this alarmId
    opt One-time alarm (repeatDays.length === 0)
      App->>App: Set enabled = false
    end
    Note over App: Repeating alarms stay enabled for their next weekday
    App->>Bridge: syncNativeAlarms() updates pending OS queue
  end
```

---

## Core Data Model (`src/types/alarm.ts`)

Everything revolves around three persisted records in `localStorage`:

| Storage Key | Type | Notes |
| --- | --- | --- |
| `nightbell.alarms.v1` | `Alarm[]` | `hour` is always `1–12` + `period: 'AM' \| 'PM'`; `repeatDays` holds `0–6` (`Sun–Sat`); `[]` means one-time |
| `nightbell.snoozes.v1` | `SnoozedAlarm[]` | One entry per snoozed alarm; entries older than 60s past `targetTimestamp` are pruned on load |
| `nightbell.prefs.v1` | `AppPreferences` | `keepScreenAwake` (Bedside Wake Lock) and `bedsideHintDismissed` |

Two starter alarms (`7:00 AM` Weekdays and `8:30 AM` Weekends) are loaded disabled by default so the UI feels clear on first launch without surprising the user with armed alarms.

---

## Engineering Decisions & Gotchas

Read these before changing scheduler or audio code:

1. **Deterministic Notification IDs (`src/utils/time.ts`)**  
   Capacitor's `LocalNotifications` requires positive 32-bit integer IDs. `getNotificationId(seed)` hashes strings (`once-<id>`, `rep-<id>-<weekday>`, `snooze-<id>`) using FNV-1a into `1 .. 2,000,000,000`. That avoids storing OS IDs separately and keeps cancel/reschedule deterministic.

2. **iOS 64 Pending Notification Limit (`src/services/nativeBridge.ts`)**  
   iOS silently drops alerts beyond 64 pending local notifications per app. `syncNativeAlarms()` cancels all pending alerts, sorts snoozes + upcoming occurrences chronologically, and schedules at most **60** (`IOS_MAX_PENDING_NOTIFICATIONS`).

3. **Full Cancel-and-Reschedule Strategy**  
   Every change to `alarms` or `snoozes` triggers a full clear + reschedule in `syncNativeAlarms()`. With a handful of personal alarms, this is simpler and less bug-prone than diffing individual weekday IDs.

4. **Preventing Double-Triggers (`lastTriggeredKey`)**  
   Because the foreground loop ticks every second, an alarm stays true for 60 ticks during its trigger minute. Storing `YYYY-MM-DD-HH:mm` in `lastTriggeredKey` guarantees it fires once per minute. Toggling an alarm back on clears `lastTriggeredKey` so users can re-test the same minute if needed.

5. **Web Audio Unlock & Fade-In (`src/services/audioEngine.ts`)**  
   Mobile browsers (especially iOS Safari) block `AudioContext` until a user gesture occurs, so `audioEngine.unlock()` is called on taps like Add, Edit, Toggle, Save, and Bedside. Real alarms ramp gain over `0s`, `15s`, or `30s`; in-editor previews clamp the ramp to `2.5s` so users hear the tone right away.

6. **App-State Refresh & Permissions**  
   When the user returns from OS Settings on iOS/Android, `CapacitorApp.addListener('appStateChange')` re-runs `checkPlatformHealth()` to refresh notification and Android exact-alarm status (`checkExactNotificationSetting()`), showing or hiding the warning banner in `App.tsx`.

7. **Native Platform Caveat (Audio & Silent Switch)**  
   While the app is open (or in Bedside Mode), `audioEngine.ts` plays synthesized tones with true fade-in. When the app is closed in the background, the OS plays the bundled notification sound (`dawn_chime.wav` on Android / `dawn_chime.caf` on iOS). Standard iOS local notifications respect the hardware silent switch (bypassing it requires Apple's restricted Critical Alerts entitlement).

---

## Project Map

```text
capacitor.config.ts           App ID (com.nightbell.alarm), dark status bar & notification config
STORE_RELEASE.md              Step-by-step App Store & Google Play submission checklist
docs/screenshots/             App preview images embedded in this README
src/
├── App.tsx                   Root state, 1s scheduler tick, permission banner, overlay orchestration
├── index.css                 Tailwind v4 theme tokens, AMOLED colors, safe-area & motion helpers
├── types/alarm.ts            Types, tone catalog, snooze/fade-in constants, default starter alarms
├── utils/time.ts             12h AM/PM conversion, repeat summaries, countdowns, FNV-1a ID hash
├── services/
│   ├── storage.ts            Safe localStorage load/save helpers
│   ├── audioEngine.ts        Procedural Web Audio synth (6 tones + fade-in + unlock)
│   └── nativeBridge.ts       Capacitor LocalNotifications, Haptics, StatusBar wrapper
└── components/
    ├── AlarmRow.tsx          Alarm row UI + accessible switch (>= 48px hitbox)
    ├── AlarmEditorModal.tsx  Bottom sheet / dialog for time, repeats, snooze, fade-in, preview
    ├── RingingOverlay.tsx    Full-screen Snooze / Dismiss view
    ├── BedsideMode.tsx       Dimmed nightstand clock + Screen Wake Lock toggle
    └── StoreSetupModal.tsx   In-app copyable Capacitor build guide
```

---

## Quick Start

### Run Locally (Web Preview)

```bash
npm install
npm run dev      # http://localhost:3000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Start Vite dev server on port `3000` |
| `npm run build` | Bundle production files into `dist/` |
| `npm run preview` | Serve the `dist/` build locally |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm run clean` | Remove `dist/` |

### Build Native iOS & Android Projects

```bash
npm run build
npx cap add ios
npx cap add android
npx cap sync
```

After code changes:

```bash
npm run build && npx cap sync
```

Open in the native IDE to sign and publish:
- **iOS (macOS + Xcode):** `npx cap open ios`
- **Android (Android Studio):** `npx cap open android`

For `AndroidManifest.xml` exact-alarm permissions (`SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM`), Play Console declarations, bundled sound files (`dawn_chime.wav` / `dawn_chime.caf`), and app icons, see [`STORE_RELEASE.md`](./STORE_RELEASE.md).

---

## Common Changes

- **Add a new alarm tone:** Add metadata to `TONE_CATALOG` (`src/types/alarm.ts`) and a matching oscillator case in `playPattern()` (`src/services/audioEngine.ts`).
- **Change snooze or fade-in presets:** Edit `SNOOZE_OPTIONS` or `FADE_IN_OPTIONS` in `src/types/alarm.ts`.
- **Change bundle ID / app name:** Edit `appId` and `appName` in `capacitor.config.ts`, then re-run `npx cap sync`.
- **Adjust colors / fonts:** Edit `@theme` tokens in `src/index.css` and Google Fonts links in `index.html`.
