# DhikrPlay — Product & Technical Specification

**Version:** 1.0 · **Status:** build-ready · **Platform:** Android (React Native + Expo SDK 58)
**Scope:** local, offline-first, single-user. No backend, no accounts, no speech recognition.

---

## 1. Summary

DhikrPlay lets a person record a dhikr once, then have the phone play it on a
repeat loop while a large on-screen counter tracks each completed repetition.
It is designed for hands-busy, eyes-busy moments (cooking, cleaning, folding
laundry) and for older users who should never have to read a busy screen or tap
tiny buttons.

**One-line pitch:** *Record your dhikr once. Enter how many rounds. The phone
repeats it and counts for you, even with the screen off.*

The app is **not** a speech recognizer. It counts its own playback, so the
count is deterministic and works in a noisy kitchen, offline, with no
microphone permission during a session. It also does not speak: the count is
shown, not announced.

### 1.1 Goals

- One recording → unlimited, reliable repeat sessions.
- Every completed repetition increments the count exactly once.
- The user types the number of rounds themselves; nothing is predefined.
- Playback and counting survive screen lock, backgrounding and the activity
  being destroyed.
- Target count or unlimited; pause between rounds from 0 to 3 s in 0.1 s steps.
- Multiple saved recordings, reusable and easy to pick again.
- Pause / resume / reset without losing the current count.
- Large, calm, monochrome UI usable at 1.3× font scale.

### 1.2 Non-goals (v1)

- Counting the user's live voice / speech recognition.
- Spoken count announcements (deliberately removed: the counter is visual).
- iOS, web, tablets, wearables.
- Cloud sync, accounts, analytics, ads, crash reporting.
- Sharing recordings or exporting audio.
- Chained multi-dhikr programs, prayer times, Quran, qibla.
- Play Store release; distribution is a sideloaded APK.

---

## 2. User & context

Primary user: an English-speaking adult, 60+, comfortable with calls and
WhatsApp, not with settings screens. The phone sits on a counter or in an apron
pocket, often with the screen off. The user may be moving and cannot reliably
look at or touch the phone.

Design consequences:

1. The count is the primary feedback; the screen must be readable at a glance.
2. One decision per screen; the session screen has one giant primary button.
3. No timers that auto-advance screens, no modals in the play path.
4. Every touch target ≥ 56 dp; the count is ≥ 112 sp and never clipped.
5. Clear English copy (Malayalam only if genuinely needed later), large
   type, high contrast, no technical jargon.
6. Count must never silently inflate or reset.

---

## 3. Functional requirements

| ID | Requirement | Acceptance |
|----|-------------|------------|
| FR-1 | Record a dhikr with the microphone and save it under a name | Recording saved to app storage, appears in library, duration shown |
| FR-2 | Save and reuse multiple recordings | Library lists all; select any one as active |
| FR-3 | Loop the active recording | Repeats until target reached or user stops |
| FR-4 | Increment count after each complete repetition | Count +1 exactly once per finished clip; verified over 20+ cycles |
| FR-5 | ~~Audibly announce the count~~ | Removed in v1.1 — the counter is visual only |
| FR-6 | Target count entered by the user | Numeric field at save time, 1–9999; completion stops the loop |
| FR-7 | Unlimited mode | Count keeps rising, no completion state, until stopped |
| FR-8 | Configurable pause between rounds | 0.0–3.0 s in 0.1 s steps, default 0.2 s, persisted per recording |
| FR-9 | Background / locked-screen playback | Loop continues ≥ 10 min with screen off and activity backgrounded |
| FR-10 | Pause / resume | Pause freezes the loop and count; resume replays the current repetition without incrementing the paused one |
| FR-11 | Reset | Count returns to 0 and playback stops; active recording/config is kept |
| FR-12 | Session survives process/activity loss | Service restores config + count and resumes after an OS restart while running (best effort, `START_STICKY`) |
| FR-13 | Ongoing notification | Shows dhikr name, count/target, pause/resume and stop actions; opens app |
| FR-14 | Fully offline | No network calls; works in airplane mode |
| FR-15 | Delete a recording | Removes metadata and audio file after confirmation |
| FR-16 | Edit a recording | Rename, change target/pause from the Library card |

### 3.1 Definitions

- **Repetition:** one complete playback of the recorded clip, start to end.
- **Count:** number of completed repetitions in the current session.
- **Pause between rounds:** silent gap after a clip finishes and before the next
  clip starts. Range 0–3000 ms, stored in 100 ms steps. 0 means back-to-back.
  Effective cycle = clip length + pause.
- **Target:** `null` = unlimited; otherwise a positive integer typed by the user.
- **Completion:** when count reaches target; the service vibrates a completion
  pattern, updates the notification, then stops the foreground service.

---

## 4. Experience

Two tabs only: **Dhikr** (the session) and **Library**. There is no settings
screen; every value belongs to the recording it affects.

### 4.1 First run

1. Dhikr tab shows a short line and one large button, “Record your first dhikr”.
2. Record screen, top to bottom: name prefilled with the next free default
   (“My dhikr”, “My dhikr 2”, …) but editable → big record button with a live
   timer → “How many rounds?” numeric field plus “No limit” → pause stepper
   (0.0–3.0 s, starts at 0.2 s) → a fixed footer with **Save** and a quiet
   “Discard”.
3. Save → the recording becomes active → Dhikr tab shows it at 0, ready to play.

### 4.2 Session

Dhikr tab shows: dhikr name, a light panel with the count as a huge numeral,
`of 33` / `No limit` with a state dot and the word Playing/Paused/Complete/Ready,
a slim progress bar, then one giant primary button (Start / Pause / Resume /
Start again), a secondary Reset, and a quiet “Change dhikr” link.

Start → notification permission requested once (API 33+) → foreground service
starts → clip plays → count increments → pause → clip… At target: completion
haptic, state `Complete`, primary button becomes “Start again”.

### 4.3 Library

Cards show name (with an “In use” badge for the active one), rounds and pause,
a full-width **Use this dhikr** button, and secondary Change / Delete actions.
Delete requires confirmation. A “New recording” button sits above the list.

### 4.4 Visual direction

- Strictly monochrome: paper `#F7F7F5`, white surfaces, ink `#0D0D0D` text,
  neutral borders and grays. No green, teal, gold or warm tints anywhere.
- Flat surfaces, 1.5 dp ink borders, no tinted shadows or decorative orbs.
- System sans for all UI; dhikr names may be typed in any script and render
  with the platform font.
- State is communicated with a filled/outlined dot plus a word, never colour.
- No animation that slows reading; count changes get a short scale spring only.

---

## 5. Playback & counting engine

### 5.1 Ownership

All loop timing, playback, counting and notifications live in a **Kotlin
foreground service** inside a local Expo module. JavaScript is a thin client:
it configures sessions, mirrors state for display, and never owns the timer.

Why: Android may pause/throttle JS when the activity is backgrounded, and JS
timers are not guaranteed to run while the screen is off. A `mediaPlayback`
foreground service with a partial wake lock is the only reliable place for the
loop. It also lets the notification remain authoritative when the UI is gone.

### 5.2 State machine

```
IDLE ──start──▶ PLAYING ──clip complete──▶ GAP ──pause elapsed──▶ PLAYING
  ▲                │                        │
  │                │ pause                  │ pause
  │                ▼                        ▼
  └──stop/reset── PAUSED ◀─────────────────┘
                   │ resume (replay current clip)
                   ▼
                 PLAYING
PLAYING/GAP ──count == target──▶ COMPLETED ──start──▶ IDLE → PLAYING
```

- **PLAYING:** MediaPlayer plays the clip from position 0. Entry is guarded by
  a monotonically increasing `cycleToken`; stale completion callbacks are
  ignored. A completion increments exactly once.
- **GAP:** `Handler.postDelayed(intervalMs)` then PLAYING. Pause cancels it.
  `intervalMs` may be 0.
- **PAUSED:** MediaPlayer paused + callbacks removed + wake lock released.
  Count preserved. Resume restarts the *current* clip from 0 (an interrupted
  clip never counted).
- **COMPLETED:** completion haptic; foreground service stops, notification is
  removed; state remains for the UI.
- **Error:** missing/corrupt file, MediaPlayer failure, service start failure →
  state `error` with a short English message; no count change.

### 5.3 Timing rules

- Count is incremented on `MediaPlayer.OnCompletion`, not on a timer.
- If the clip cannot be prepared, no increment.
- The pause is silent and starts the moment the clip ends; there is no speech
  step between rounds.
- Vibration tick (40 ms) on every count and a distinct double pulse at
  completion. Vibration is native, so it works backgrounded.

### 5.4 Audio focus

- Request `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` for the clip (never exclusive for
  the whole session).
- On focus loss: pause the session and post a notification state; resume when
  the user taps resume. On transient duck, keep playing.
- Audio attributes: `USAGE_MEDIA`, `CONTENT_TYPE_SPEECH`.

### 5.5 Background service

- `startForeground` with type `mediaPlayback` immediately on start.
- Permissions: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`,
  `POST_NOTIFICATIONS`, `WAKE_LOCK`, `VIBRATE`, `RECORD_AUDIO` (recording only,
  granted at record time).
- Partial wake lock held only while PLAYING/ANNOUNCING/GAP; released on
  pause/stop/completion.
- Optional platform `MediaSession` + `Notification.MediaStyle` so lock-screen
  controls work; actions map to pause/resume and stop. Notification:
  `setOngoing(true)`, `setOnlyAlertOnce(true)`, silent channel, public
  visibility, big text `SubhanAllah · 12 / 33`.
- `START_STICKY`; config + count persisted to SharedPreferences on every count
  and phase change. On service recreation, restore and resume only if the last
  state was running (not paused/completed/stopped).
- `android:stopWithTask="false"` so swiping the activity away does not kill the
  loop.
- Android 15 (API 35): audio focus may only be requested while the app is top
  or has a foreground service — the service starts before requesting focus.
  No `dataSync`/`mediaProcessing` timeouts apply to `mediaPlayback`.

### 5.6 Count integrity rules

1. Increment only inside the completion callback, once per `cycleToken`.
2. Ignore callbacks after pause/reset/stop (token mismatch).
3. Never auto-decrement.
4. Persist immediately after each increment, so a crash cannot lose a counted
   round.
5. On restore, count is trusted; a partially played clip is not counted.
6. If target ≤ count on start, start from 0 (fresh session).

---

## 6. Data model & storage

All data is app-private. No network permission is required for app logic
(React Native debug builds add `INTERNET`; release does not need it).

```ts
type DhikrRecording = {
  id: string;             // timestamp + random
  name: string;           // display name
  filePath: string;       // absolute path in app documents dir
  durationMs: number;     // measured at save time
  target: number | null;  // null = unlimited
  intervalMs: number;     // pause after the clip, 0..3000, 100 ms steps
  createdAt: number;
  updatedAt: number;
};

type Settings = {
  hapticsEnabled: boolean; // default true
};

type PersistedState = {
  activeRecordingId: string | null;
};
```

- Metadata/settings: `expo-sqlite/kv-store` (synchronous, transactional,
  AsyncStorage-compatible API), one JSON key each.
- Audio: `.m4a` AAC in `DocumentDirectory/dhikr/`, created via `expo-audio`
  with `directory: 'document'`, copied/renamed to a stable id-based path.
- Deleting a recording deletes the file (best effort) and clears
  `activeRecordingId` if needed.
- Native session persistence: SharedPreferences (`dhikr_session`), keys
  `config`, `count`, `status`.

---

## 7. Architecture

```
┌──────────────────── JS / TypeScript (Expo Router) ──────────────────────┐
│ src/app/_layout.tsx        stack + bottom tab bar (Dhikr / Library)     │
│ src/app/index.tsx          session screen                               │
│ src/app/library.tsx        saved recordings                             │
│ src/app/record.tsx         record / change (name, rounds, pause, save)  │
│ src/store/useDhikrStore.ts zustand store, native event subscription     │
│ src/lib/storage.ts         kv-store metadata + settings                 │
│ src/lib/nativePlayback.ts  typed wrapper over the Expo module           │
│ src/theme/                 monochrome tokens, type scale, layout        │
└───────────────▲──────────────────────────────────▲──────────────────────┘
                │ events: onSessionUpdate          │ start/pause/resume/
                │ (status, count, target)          │ reset/getState
┌───────────────┴──────────────────────────────────┴──────────────────────┐
│ modules/dhikr-playback (local Expo module, Kotlin)                      │
│  DhikrPlaybackModule   Expo ModuleDefinition + event bridge             │
│  DhikrPlaybackService  FGS, notification, MediaSession, actions         │
│  SessionModels         config, snapshot, bus, SharedPreferences         │
│  AndroidManifest.xml   permissions + service (merged by autolinking)    │
└─────────────────────────────────────────────────────────────────────────┘
```

- **CNG only:** `android/` is generated by `npx expo prebuild`; native
  configuration lives in `app.json`, the module manifest and (if needed) a
  small config plugin. No hand-edited native directories.
- **Expo SDK 58 / RN 0.88 / React 19.3 / TypeScript 6**. Expo Modules API
  Kotlin; React Native New Architecture compatible.
- **No speech recognition, no TTS, no ML, no network.**
- **Recording:** `expo-audio` `useAudioRecorder` with `RecordingPresets.HIGH_QUALITY`
  and `directory: 'document'`; mic permission via `AudioModule.requestRecordingPermissionsAsync()`.
- **Playback:** platform `MediaPlayer` in the service (not expo-audio), because
  the loop and service lifetime must be native.
- **UI:** Expo Router, zustand, `expo-haptics` (foreground only), Ionicons.
  No gradients and no SVG ring; the counter is a plain panel.
- **Fonts:** system sans for all UI; no bundled font required.

### 7.1 Native module API (TypeScript)

```ts
export type SessionStatus =
  | 'idle' | 'playing' | 'paused' | 'completed' | 'error';

export type SessionSnapshot = {
  status: SessionStatus;
  phase: 'idle' | 'clip' | 'gap';
  count: number;
  target: number | null;
  recordingId: string | null;
  title: string;
  ttsAvailable: boolean; // always false; kept for wire compatibility
  error: string | null;
};

start(config: {
  recordingId: string;
  title: string;
  filePath: string;
  target: number | null;
  intervalMs: number; // 0..3000
  vibrate: boolean;
}): Promise<void>;
pause(): Promise<void>;
resume(): Promise<void>;
reset(): Promise<void>;
stop(): Promise<void>;
getState(): Promise<SessionSnapshot>;
// events: onSessionUpdate(SessionSnapshot)
```

`stop` = reset + service shutdown; `reset` = count 0, idle, service shutdown
(the UI treats both as “Reset”).

---

## 8. Accessibility & usability

- English-first copy; left-to-right layout with a centered composition.
- Count 112–136 sp, `adjustsFontSizeToFit` + `allowFontScaling={false}` on the
  numeral so it never clips; all other text ≥ 16 sp and scales with the system
  font size.
- Primary control 90 dp; secondary controls 64 dp; header pills 60 dp.
- Contrast ≥ 4.5:1 for text, ≥ 3:1 for large text; monochrome only.
- TalkBack labels on every control; state is a dot plus a word, not colour.
- Haptics respect the native default; there is no toggle in the UI.
- No timeouts, no auto-navigation, no double-tap-only actions.
- Destructive delete uses an explicit confirmation.

---

## 9. Offline & privacy

- No backend, no network requests, no analytics, no crash reporting.
- Airplane-mode session test is part of acceptance.
- Only permissions needed: microphone (recording only), notifications
  (ongoing session), foreground service, wake lock, vibrate.
- Recordings never leave the device; uninstall removes them.
- No `allowBackup` reliance; documents are app-private.

---

## 10. Testing plan (Android emulator)

Environment: build in WSL Ubuntu with the existing Linux Android SDK at
`$HOME/Android/Sdk`; emulator is started **after** the APK is built, on the
Windows host (`Medium_Phone_API_35`, Android 15), and reached with `adb`.
The UI is driven with `adb shell input` and verified with screenshots,
`uiautomator dump`, `dumpsys activity services`, `dumpsys notification` and
logcat.

| # | Test | Pass criteria |
|---|------|---------------|
| T1 | Fresh install → empty state | One clear CTA, no crash |
| T2 | Record + enter rounds + save | File exists, duration > 0, card in library |
| T3 | Start session | Clip plays; notification appears; count goes 0→1 after clip |
| T4 | 5 manual cycles (1 s pause) | Count = 5, each increment once, no speech |
| T5 | Pause mid-session, wait 30 s | Count frozen; no audio; notification shows paused |
| T6 | Resume | Next clip plays, count continues from frozen value |
| T7 | Reset | Count 0, idle, service stopped, notification gone |
| T8 | Target 3 | Completes at 3, state `completed`, no further increments |
| T9 | Unlimited | Count passes 5 and keeps going; stop works |
| T10 | Screen off 10 min | Count advances, service alive; wake lock present |
| T11 | Home/background 10 min | Same as T10; activity can be killed and service continues |
| T12 | Notification actions | Pause/resume/stop work without opening app |
| T13 | Lock screen media controls | Play/pause reflected; session survives |
| T14 | Force-stop service process | On reopen, count/config restored and session resumes if it was running |
| T15 | Two recordings | Switch active; each loops its own file/config |
| T16 | Delete recording | File removed, active cleared, no crash |
| T17 | Font scale 1.3× | Nothing clipped; count legible |
| T18 | Airplane mode | Full session works |
| T19 | Mic permission denied | Clear English explanation, can retry |
| T20 | Pause 0.0 s and 0.2 s | Clips run back-to-back / 0.2 s apart, settings persist |

Evidence: screenshots in `docs/evidence/`, logcat excerpts in `docs/evidence/`,
and a short report appended to `docs/TASKS.md`.

Build:

```bash
npx expo prebuild --platform android --clean
bash scripts/build-release.sh x86_64     # signed with debug key for sideload
adb install -r dist/DhikrPlay-x86_64-release.apk
```

The release APK embeds the JS bundle, so no Metro is needed on the emulator.

---

## 11. Risks & mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| OEM kills the service | Loop stops | `mediaPlayback` FGS, wake lock, START_STICKY, notification; document battery-optimization exemption for the user |
| MediaPlayer completion callbacks duplicated/late | Inflated count | `cycleToken` guard, single callback, tests T4/T8 |
| Android 15 audio-focus restriction | No audio | Start FGS before requesting focus; focus requests from service |
| Large font scale clips UI | Unusable | `adjustsFontSizeToFit` on the numeral, flex layouts, T17 |
| Emulator mic silent | Cannot verify audio content | `DhikrPlayback` log line reports clip byte size; verify file + duration; note host-audio requirement |
| Low-RAM build machine | Gradle/native OOM kills the VM | Single worker, 1.2 GB Gradle heap, no parallel builds |
| Custom native module build issues | No APK | Keep module minimal, build early, use local SDK, validate manifest merge |

---

## 12. Acceptance criteria (v1)

- [ ] First run → recorded dhikr playing in under 90 s.
- [ ] 20 repetitions: count exactly 20, one increment per completed clip.
- [ ] Target 3 completes at 3; unlimited passes 10 without stopping.
- [ ] Screen off 10 min: count advances and notification stays live.
- [ ] Pause 60 s: count/audio frozen; resume continues correctly.
- [ ] Reset returns to 0 and stops audio/notification.
- [ ] Two recordings selectable, each with its own rounds/pause.
- [ ] Rounds are typed by the user; no preset is required.
- [ ] Pause accepts 0.0 s and 0.1 s steps up to 3.0 s.
- [ ] Notification and lock-screen controls work.
- [ ] Airplane mode: full session works.
- [ ] 1.3× font scale: nothing clipped.
- [ ] Delete removes the audio file.
- [ ] `npx tsc --noEmit` clean.
