# DhikrPlay

An offline Android app for hands-free dhikr. Record a dhikr once, choose how
many rounds you want, and the app loops it, counts each completed repetition,
and keeps playing with the screen off or the app in the background.

Flows go further: chain several saved recordings — short dhikr or longer Surah
and Dua clips — each with its own rounds and pause, and play them in order.

Built for an older user: huge count, large controls, monochrome palette, no
account, no network, no settings screen to get lost in.

## Features

- Record any dhikr once and reuse it from a small library.
- Type the number of rounds yourself (1–9999) or choose **No limit**.
- Pause between rounds from **0.0 s to 3.0 s** in 0.1 s steps, default 0.2 s.
- Play each recording at **1.00×–2.00×** in 0.05 steps. Set it while recording
  or later; pitch is preserved, and the editor previews the exact saved speed.
- Edit a recording in place: rename, change rounds/pause/speed, or record a new
  take without breaking the flows that use it.
- Count each completed round. The count is shown, not spoken.
- Pause, resume, reset, and a completion state with haptics.
- **Flows:** create, rename, edit and delete playlists of recordings.
  - Add existing recordings in any order and drag them to reorder.
  - Set rounds and pause independently for every item.
  - Previous / pause / skip from the player and the notification.
  - Live per-recording repetition count and overall flow progress.
- Foreground service + wake lock + media session: playback survives screen-off,
  backgrounding and swiping the task away, for single dhikr and flows.
- 100% offline. Metadata in SQLite key-value storage, audio in app documents.
- Three tabs: **Dhikr**, **Flows**, and **Library**.

## Stack

- Expo SDK 58 / React Native 0.88 / React 19 / TypeScript 6
- `expo-router` for file-based navigation (`src/app/`)
- `expo-audio` for recording (HIGH_QUALITY, app documents directory)
- `expo-sqlite/kv-store` for small JSON records
- Local Expo module `modules/dhikr-playback`: a Kotlin `Service` that owns the
  MediaPlayer loop, step/flow progression, gap timing, vibration, notification
  and count state. JS is only a mirror of the native snapshot.

## Project layout

```
src/app/            routes: index (dhikr), flows, flow (editor), flow-run, library, record
src/components/     counter panel, buttons, tab bar, background
src/lib/            file persistence, kv storage, native bridge, permissions
src/store/          zustand store wiring native events into the UI
src/types/          recording and flow models + interval/round helpers
modules/dhikr-playback/   local Expo module (Kotlin foreground service)
docs/SPEC.md        product + engine + architecture + test plan
docs/TASKS.md       phased task board and verification log
```

## Build

Prerequisites: WSL Ubuntu with JDK 17, Node 20+, and the Android SDK at
`$HOME/Android/Sdk` (build-tools + a platform matching the Expo SDK).

```sh
npm install
npx expo prebuild --platform android --clean
bash scripts/build-release.sh x86_64      # or arm64-v8a
```

The APK lands in `dist/DhikrPlay-<abi>-release.apk`. The script builds one ABI
at a time with a single worker and a 1.2 GB Gradle heap, because five parallel
native builds will otherwise exhaust an 8 GB machine.

Release builds are signed with the debug keystore in this template, so the APK
can be sideloaded directly but is not Play-Store ready.

## Install and test

```sh
adb install -r -t dist/DhikrPlay-x86_64-release.apk
adb shell am start -n com.dhikrplay.app/.MainActivity
```

Emulator note: the WSL SDK has no system images. Run the AVD on Windows and use
the Windows `adb.exe`; the APK is self-contained (no Metro required). The AVD
needs host audio enabled (`-allow-host-audio`) for the microphone to capture
anything.

## Known limitations

- The count is visual only. There is no text-to-speech.
- Editing a flow while it is playing stops that session; start it again to use
  the new order or rounds.
- Android 13+ asks for notification permission the first time a session starts.
  Playback still runs if it is denied, but the ongoing controls are hidden.
- Audio focus is requested per clip (`GAIN_TRANSIENT_MAY_DUCK`). If another app
  takes exclusive focus, the session pauses and can be resumed.
- Android only. No iOS implementation.

## Conventions

- CNG: `android/` is generated. Native changes belong in `app.json`, the local
  module, or `modules/dhikr-playback/android`.
- Install with `npx expo install <pkg>`.
- Expo Go will not work (custom native module). Use a development or release
  build.
- `npx tsc --noEmit` must stay clean.
