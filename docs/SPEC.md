# DhikrPlay — Product & Technical Specification

**Version:** 1.1 · **Status:** build-ready · **Platform:** Android (React Native + Expo SDK 58)
**Scope:** local, offline-first, single-user. No backend, no accounts, no speech recognition.

---

## 1. Summary

DhikrPlay lets a person record a dhikr once, then have the phone play it on a
repeat loop while a large on-screen counter tracks each completed repetition.
It is designed for hands-busy, eyes-busy moments (cooking, cleaning, folding
laundry) and for older users who should never have to read a busy screen or tap
tiny buttons.

**Flows** extend the same engine to a personal sequence: several saved
recordings — short dhikr, or longer Surah and Dua clips — play one after another,
each with its own rounds and pause, while one overall progress bar shows how far
through the sequence the session is.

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
- Personal **flows**: any order of saved recordings, independent rounds and
  pause per item, drag-and-drop reordering.
- Pause / resume / reset without losing the current count; flows add skip and
  previous.
- Large, calm, monochrome UI usable at 1.3× font scale.

### 1.2 Non-goals (v1.1)

- Counting the user's live voice / speech recognition.
- Spoken count announcements (deliberately removed: the counter is visual).
- iOS, web, tablets, wearables.
- Cloud sync, accounts, analytics, ads, crash reporting.
- Sharing recordings or exporting audio.
- Prayer times, Quran reader, qibla.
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
| FR-15 | Delete a recording | Removes metadata and audio file after confirmation; removes its items from flows |
| FR-16 | Edit a recording | Rename, re-record the audio, and change target/pause/speed from the Library card; the editor previews the new speed in place |
| FR-17 | Create / rename / delete a flow | Named flow saved locally; delete asks first and never deletes the recordings |
| FR-18 | Add existing recordings to a flow | Any library recording, including long Surah/Dua clips; duplicates allowed |
| FR-19 | Reorder flow items | Drag by the handle; TalkBack move up/down actions work too |
| FR-20 | Per-item rounds and pause | 1–9999 rounds and 0.0–3.0 s pause, independent for every item |
| FR-21 | Automatic flow progression | Item plays its rounds, pauses, advances to the next item, completes after the last |
| FR-22 | Flow controls and progress | Current recording, its repetition count, item position, overall rounds/progress; pause, resume, skip, previous, stop |
| FR-23 | Flow notification | Previous, pause/resume, skip and stop actions; current recording and flow progress shown |
| FR-24 | Per-recording playback speed | 1.00× to 2.00× in 0.05 steps, set at record time and editable later; the native player keeps pitch; the editor previews it immediately |

### 3.1 Definitions

- **Repetition:** one complete playback of the recorded clip, start to end.
- **Count:** number of completed repetitions in the current session.
- **Pause between rounds:** silent gap after a clip finishes and before the next
  clip starts. Range 0–3000 ms, stored in 100 ms steps. 0 means back-to-back.
  Effective cycle = clip length + pause.
- **Target:** `null` = unlimited; otherwise a positive integer typed by the user.
- **Playback speed:** per-recording rate from 1.00× to 2.00× in 0.05 steps.
  Applied by the native `MediaPlayer` to every playback of that recording,
  including flow items; pitch is preserved.
- **Completion:** when count reaches target; the service vibrates a completion
  pattern, updates the notification, then stops the foreground service.
- **Flow:** an ordered list of saved recordings. Each entry is a **flow item**
  with its own **item rounds** (1–9999) and **item pause** (0–3000 ms). A single
  dhikr is treated internally as a one-item flow.
- **Overall progress:** rounds completed across the flow out of the sum of every
  item's rounds. Skipping an item moves progress to the end of that item.

---

## 4. Experience

Three tabs: **Dhikr** (one recording), **Flows** (saved sequences), and
**Library** (all recordings). There is no settings screen; every value belongs
to the recording or flow it affects.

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
Deleting a recording removes its items from any flow, so flows never point at a
missing file.

### 4.4 Flows

**Flows tab** lists saved flows with their recording count and total rounds.
“New flow” opens the editor. Each card has **Play this flow**, Edit and Delete.
A running flow is badged Playing / Paused / Done.

**Editor** (new or existing):

- Name prefilled with the next free default (“My flow”, “My flow 2”, …).
- “Add recording” opens the library picker; the same recording may be added
  more than once (for example a short opening and closing dhikr).
- Each item card shows the recording name, an editable **Rounds** field (1–9999),
  a **Pause** stepper (0.0–3.0 s, 0.1 s steps, default 0.2 s), and a delete
  button. Every card is draggable from its handle; TalkBack users get Move up /
  Move down actions.
- The editor scrolls normally. Only the handle starts a drag; a drag (finished,
  cancelled or interrupted) never leaves the page unscrollable. While dragging,
  the card's slot stays dimmed as a landing preview and the picked-up card
  follows the finger.
- The “Add a recording” picker list scrolls on its own inside the sheet, so a
  long library never hides recordings or the Close button.
- Save is fixed in the footer and explains what is missing when disabled.
- Editing a flow that is currently playing stops that session first, so the
  player never runs a stale order.

**Player** shows the flow name, the current recording title, that recording's
repetition count (`12 of 33`), the recording position (`Recording 2 of 4`), and
an overall progress card (`45 / 132 rounds` with a bar). Controls are previous,
pause/resume, skip, and a quiet stop. The first press is Start flow; completion
shows “Flow complete” and Start again. Leaving the screen does not stop playback.

### 4.5 Visual direction

- One warm-paper monochrome system: page `#F4F2EC`, surface `#FDFCF9`, ink
  `#17150F`, muted ink `#5F5B52`, hairline `#E6E2D8`, track `#E9E5DA`. No green,
  teal, gold or blue anywhere.
- Cards separate with a hairline plus a low warm shadow, not heavy outlines.
  Exactly one ink-filled primary action per screen; everything else is tonal.
- System sans for all UI; dhikr names may be typed in any script and render
  with the platform font.
- State is communicated with a dot plus a word, never colour alone.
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
  ▲                │                        │        (same item, or next)
  │                │ pause                  │ pause
  │                ▼                        ▼
  └──stop/reset── PAUSED ◀─────────────────┘
                   │ resume (replay current clip,
                   │ or advance if the item was already finished)
                   ▼
                 PLAYING
PLAYING/GAP ──item rounds reached──▶ next item (GAP → PLAYING)
PLAYING/GAP ──last item finished──▶ COMPLETED ──start──▶ IDLE → PLAYING
```

- **PLAYING:** MediaPlayer plays the current step's clip from position 0. Entry
  is guarded by a monotonically increasing `cycleToken`; stale completion
  callbacks are ignored. A completion increments exactly once.
- **GAP:** `Handler.postDelayed(itemPauseMs)` then either replays the current
  step or advances to the next flow item. Pause cancels it; `itemPauseMs` may
  be 0.
- **PAUSED:** MediaPlayer paused + callbacks removed + wake lock released.
  Count preserved. Resume restarts the *current* clip from 0 (an interrupted
  clip never counted). If pausing landed in the gap after an item's final
  round, resume advances to the next item instead of replaying the finished one.
- **Skip:** cancels the current clip/gap and moves to the next item, or
  completes the flow when it is the last one. **Previous:** moves back one item
  and restarts it; at the first item it restarts that item. Overall progress is
  recomputed from the item position so it can never exceed the flow total.
- **COMPLETED:** completion haptic; foreground service stops, notification is
  removed; state remains for the UI.
- **Error:** missing/corrupt file, MediaPlayer failure, service start failure →
  state `error` with a short English message; no count change.

### 5.3 Timing rules

- Count is incremented on `MediaPlayer.OnCompletion`, not on a timer.
- If the clip cannot be prepared, no increment.
- Every flow item has its own pause. The pause runs after each round, including
  after the last round of an item before the next recording starts.
- The pause is silent and starts the moment the clip ends; there is no speech
  step between rounds.
- Speed is a property of the recording, applied to the player after prepare and
  before start. Counting still follows `OnCompletion`, so a 2× clip counts
  exactly once even though it finishes sooner.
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
- Partial wake lock held only while PLAYING/GAP; released on
  pause/stop/completion.
- Platform `MediaSession` + `Notification.MediaStyle` so lock-screen controls
  work; actions map to previous / pause-resume / skip / stop for flows, and
  pause-resume / stop for a single dhikr. Notification:
  `setOngoing(true)`, `setOnlyAlertOnce(true)`, silent channel, public
  visibility, content title = current recording, text = flow position + rounds.
- `START_STICKY`; mode, single/flow config, current item, count and progress
  persisted to SharedPreferences on every count and phase change. On service
  recreation, restore and resume only if the last state was running (not
  paused/completed/stopped).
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
7. Flow progress is `rounds before the current item + rounds done in it`, so
   skip/previous/resume can never push it above the planned total.
8. Flow item rounds and pause are read from that item only; no global value can
   leak between items.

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
  speed: number;          // 1.00..2.00, 0.05 steps; default 1.00
  createdAt: number;
  updatedAt: number;
};

type FlowItem = {
  id: string;             // stable item id, unique inside the flow
  recordingId: string;    // points at a DhikrRecording
  repetitions: number;    // 1..9999
  pauseMs: number;        // 0..3000, 100 ms steps
};

type DhikrFlow = {
  id: string;
  name: string;
  items: FlowItem[];      // order is the playback order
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
  AsyncStorage-compatible API), one JSON key each: `dhikr.recordings.v1`,
  `dhikr.flows.v1`, `dhikr.settings.v1`, `dhikr.active.v1`.
- Audio: `.m4a` AAC in `DocumentDirectory/dhikr/`, created via `expo-audio`
  with `directory: 'document'`, copied/renamed to a stable id-based path.
- Deleting a recording deletes the file (best effort), clears
  `activeRecordingId` if needed, removes it from every flow, and stops a flow
  that was using it.
- Native session persistence: SharedPreferences (`dhikr_session`), keys
  `config` (single), `flow` (steps JSON), `mode`, `count`, `itemIndex`,
  `flowDone`, `status`.
- Flow items referencing a recording that no longer exists are dropped when the
  app loads, so a flow can never point at a missing file after a restart.
- Older recordings saved before v1.2 have no `speed` field; the loader accepts
  them and defaults `speed` to 1.00. Flows likewise restore missing speeds as
  1.00.

---

## 7. Architecture

```
┌──────────────────── JS / TypeScript (Expo Router) ──────────────────────┐
│ src/app/_layout.tsx        stack + bottom tab bar (Dhikr/Flows/Library) │
│ src/app/index.tsx          single-dhikr session screen                  │
│ src/app/flows.tsx          flow list                                    │
│ src/app/flow.tsx           flow editor (add, drag, rounds, pause)       │
│ src/app/flow-run.tsx       flow player + overall progress               │
│ src/app/library.tsx        saved recordings                             │
│ src/app/record.tsx         record / change (name, rounds, pause, save)  │
│ src/store/useDhikrStore.ts zustand store, native event subscription     │
│ src/lib/storage.ts         kv-store recordings + flows + settings       │
│ src/lib/nativePlayback.ts  typed wrapper over the Expo module           │
│ src/theme/                 monochrome tokens, type scale, layout        │
└───────────────▲──────────────────────────────────▲──────────────────────┘
                │ events: onSessionUpdate          │ start/startFlow/
                │ (mode, item, counts, progress)   │ pause/resume/reset/
                │                                  │ skip/previous/getState
┌───────────────┴──────────────────────────────────┴──────────────────────┐
│ modules/dhikr-playback (local Expo module, Kotlin)                      │
│  DhikrPlaybackModule   Expo ModuleDefinition + event bridge             │
│  DhikrPlaybackService  FGS, flow steps, notification, MediaSession      │
│  SessionModels         single/flow config, snapshot, bus, prefs         │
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
  count: number;          // completed rounds of the current recording
  target: number | null;  // planned rounds of the current recording
  recordingId: string | null;
  title: string;
  ttsAvailable: boolean;  // always false; kept for wire compatibility
  error: string | null;
  mode: 'single' | 'flow';
  flowId: string | null;
  flowName: string;
  itemIndex: number;      // zero-based current recording
  itemCount: number;
  flowDone: number;       // position-based rounds completed
  flowTotal: number | null;
};

type FlowItemConfig = {
  recordingId: string;
  title: string;
  filePath: string;
  repetitions: number;    // 1..9999
  intervalMs: number;     // 0..3000
};

start(config: {
  recordingId: string;
  title: string;
  filePath: string;
  target: number | null;
  intervalMs: number; // 0..3000
  vibrate: boolean;
}): Promise<void>;
startFlow(config: {
  flowId: string;
  title: string;
  items: FlowItemConfig[];
  vibrate: boolean;
}): Promise<void>;
pause(): Promise<void>;
resume(): Promise<void>;
reset(): Promise<void>;
stop(): Promise<void>;
skip(): Promise<void>;
previous(): Promise<void>;
getState(): Promise<SessionSnapshot>;
// events: onSessionUpdate(SessionSnapshot)
```

`stop` = reset + service shutdown; `reset` = count 0, idle, service shutdown
(the UI treats both as “Reset”). A single dhikr is converted internally to a
one-item flow, so both modes share one engine and one set of integrity rules.

---

## 8. Accessibility & usability

- English-first copy; left-to-right layout with a generous page padding.
- Count 112–136 sp, `adjustsFontSizeToFit` + `allowFontScaling={false}` on the
  numeral so it never clips; all other text ≥ 16 sp and scales with the system
  font size (the fixed-height flow cards keep their labels and numerals at a
  stable size so drag geometry cannot break).
- Primary actions 64 dp tall, secondary 56 dp, stepper keys 56 dp, flow drag
  handle and delete 56 dp. Nothing actionable is below 56 dp.
- Contrast ≈ 16.5:1 ink on paper and ≈ 6:1 muted ink on paper; monochrome only.
- TalkBack labels on every control; state is a dot plus a word, not colour.
  Flow drag handles expose Move up / Move down actions as a non-drag path.
- Haptics respect the native default; there is no toggle in the UI.
- No timeouts, no auto-navigation, no double-tap-only actions.
- Destructive delete (recording or flow) uses an explicit confirmation.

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
| T21 | Create a flow with 2 recordings | Names, item rounds and pauses persist after app restart |
| T22 | Drag reorder / TalkBack move | Order changes, saves, and playback follows the new order |
| T23 | Flow progression | Item 1 plays its rounds → pause → item 2; completes after the last round |
| T24 | Flow per-item settings | Different rounds and pauses are honoured for each item |
| T25 | Flow skip / previous | Skip advances or completes at the last item; previous restarts the prior item |
| T26 | Flow pause during an item gap | Resume advances to the next item instead of replaying the finished one |
| T27 | Flow overall progress | Never exceeds the planned total after skip, previous and resume |
| T28 | Flow notification | Previous / pause / skip / stop work without opening the app |
| T29 | Screen off during a flow | Flow advances, count and notification stay live |
| T30 | Delete a recording used by a flow | Item disappears from the flow; active flow stops safely |
| T31 | Scroll the flow editor after a drag attempt | Page still scrolls; a finished drag reorders and clears the drag state |
| T32 | Open “Add a recording” with a long library | Picker list scrolls inside the sheet; Close stays reachable |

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
| Flow progress drifts after skip/previous | Misleading progress | Progress is derived from item position + rounds in that item, clamped by the total; T27 |

---

## 12. Acceptance criteria (v1.2)

- [ ] First run → recorded dhikr playing in under 90 s.
- [x] 20 repetitions: count exactly 20, one increment per completed clip.
- [ ] Target 3 completes at 3; unlimited passes 10 without stopping.
- [ ] Screen off 10 min: count advances and notification stays live.
- [ ] Pause 60 s: count/audio frozen; resume continues correctly.
- [x] Reset returns to 0 and stops audio/notification.
- [x] Two recordings selectable, each with its own rounds/pause/speed.
- [x] Rounds are typed by the user; no preset is required.
- [ ] Pause accepts 0.0 s and 0.1 s steps up to 3.0 s.
- [x] Speed accepts 1.00×–2.00× in 0.05 steps, persists, and is previewable in
      the editor at the selected rate.
- [x] Editing a recording can replace its audio with a new take and keep its id,
      so flows keep working.
- [x] Notification controls work (pause/resume verified from the media card;
      the emulator has no keyguard, so the lock-screen copy was not testable).
- [x] Airplane mode: full session works.
- [x] 1.3× font scale: nothing clipped.
- [ ] Delete removes the audio file.
- [x] Create/edit/delete a flow; items keep their own rounds and pause.
- [x] Drag-and-drop reorder (and TalkBack move actions) persist.
- [x] A flow advances automatically through its recordings and completes.
- [x] Skip, previous, pause and resume work in the app and notification.
- [x] Overall flow progress is accurate and never exceeds the total.
- [x] Flow playback survives screen-off and backgrounding.
- [x] `npx tsc --noEmit` clean; Kotlin release build successful.
