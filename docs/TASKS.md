# DhikrPlay — Task Board

**Legend:** `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked
**Rule:** a task is done only when its Definition of Done (DoD) is met and the
evidence is recorded. Keep this file updated as work lands.

Environment constants:

- Project: `~/DhikrPlay` in WSL Ubuntu (source of truth).
- Build SDK: existing Linux SDK at `$HOME/Android/Sdk` (do **not** install or
  switch SDKs).
- Emulator: **Windows** AVD `Medium_Phone_API_35` (Android 15). Start it only
  after the APK is built. Reach it with the Windows `adb.exe`.
- App package: `com.dhikrplay.app` (configurable in `app.json`).

---

## P0 — Research & planning

- [x] **P0.1** Confirm current Expo SDK (58.1), RN 0.88, Android target/compile
      levels from `package.json` and SDK docs. DoD: versions documented in
      SPEC §7.
- [x] **P0.2** Decide background architecture: native Kotlin FGS owns the loop
      (not JS timers). DoD: rationale + API in SPEC §5/§7.
- [x] **P0.3** Confirm recording API (`expo-audio`), storage (`expo-sqlite/kv-store`),
      routing (`expo-router`), UI libs. DoD: dependency list in SPEC §7.
- [x] **P0.4** Document Android 15 constraints (FGS types, audio focus while
      backgrounded) and mitigations. DoD: SPEC §5.5/§11.
- [x] **P0.5** Write `docs/SPEC.md` (product, engine, architecture, tests).
- [x] **P0.6** Write `docs/TASKS.md` (this file).

## P1 — Project setup

- [x] **P1.1** Install SDK-compatible dependencies with `npx expo install`.
      DoD: `package.json` updated, no peer warnings that matter, `node_modules`
      present.
- [x] **P1.2** Convert entry to Expo Router: `main: "expo-router/entry"`,
      `src/app/` routes, `scheme`, plugin. DoD: `npx expo config --type public`
      resolves and app builds.
- [x] **P1.3** App identity: name `DhikrPlay`, package `com.dhikrplay.app`,
      portrait, dark/light system UI, English app label. DoD: `app.json` valid.
- [x] **P1.4** Theme + typography foundation (colors, spacing, scale, system
      font stack). DoD: tokens imported by screens, no hard-coded colors.
- [x] **P1.5** Remove starter `App.tsx`/`index.ts` if unused; verify
      `npx tsc --noEmit` after scaffolding.

## P2 — Native playback engine (local Expo module)

Directory: `modules/dhikr-playback/`.

- [x] **P2.1** Scaffold local Expo module (`expo-module.config.json`,
      `android/build.gradle`, `AndroidManifest.xml`, `index.ts`, Kotlin source).
      DoD: autolinking sees it in `npx expo-modules-autolinking search`.
- [x] **P2.2** Manifest: `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`,
      `POST_NOTIFICATIONS`, `WAKE_LOCK`, `VIBRATE`; service
      `android:foregroundServiceType="mediaPlayback"`,
      `android:stopWithTask="false"`, `exported=false`. DoD: merged manifest
      contains all of it after prebuild.
- [x] **P2.3** `SessionEngine`: MediaPlayer prepare/play/seek, `OnCompletion`
      with `cycleToken` guard, count increment, phase machine. DoD: state
      transitions match SPEC §5.2.
- [x] ~~**P2.4** TTS: init, device locale, speak count, utterance listener,
      4 s watchdog, queue latest.~~ **Removed in v1.1**: the user rejected a
      spoken counter. Kotlin no longer imports `TextToSpeech`; the cycle is
      clip → gap → clip.
- [x] **P2.5** Interval scheduling with `Handler`; pause/resume/reset cancel
      callbacks and release wake lock correctly. DoD: no stale callbacks after
      reset/pause in tests.
- [x] **P2.6** Foreground service + notification channel + ongoing notification
      with count, actions (pause/resume, stop), content intent. DoD:
      `dumpsys activity services` shows FGS; `dumpsys notification` shows
      actions.
- [x] **P2.7** MediaSession + `Notification.MediaStyle` for lock-screen
      controls. DoD: session active, playback state updates.
- [x] **P2.8** Audio focus request/abandon + focus-loss pause. DoD: focus
      request succeeds from service (Android 15), loss pauses.
- [x] **P2.9** Battery: partial wake lock while active; start before focus;
      stop on pause/completion. DoD: `dumpsys power` shows lock only while
      playing.
- [x] **P2.10** Persist config/count/status in SharedPreferences; `START_STICKY`
      restore-and-resume only if previously running. DoD: force-stop process,
      service restarts and resumes; paused/completed do not.
- [x] **P2.11** Expo module bridge: `start/pause/resume/reset/stop/getState`,
      `onSessionUpdate` events, serialize snapshot. DoD: JS can start a loop
      and receives count updates.
- [x] **P2.12** Native vibration tick + completion pattern behind flags. DoD:
      config respected; no crash without vibrator.
- [~] **P2.13** Build the module: `npx expo prebuild --platform android` then
      `./gradlew :app:assembleDebug`. DoD: Kotlin compiles, APK produced.

## P3 — JS data, state & bridge

- [x] **P3.1** `src/lib/storage.ts`: kv-store JSON for recordings + settings,
      CRUD, active recording resolution, migration-free default. DoD: unit
      sanity via a small script or UI reload.
- [x] **P3.2** Recorder: permission request, start, stop, save to
      `DocumentDirectory/dhikr/<id>`, duration probe, delete (implemented in
      `src/app/record.tsx` plus `src/lib/files.ts`).
      DoD: file survives app restart; delete removes it.
- [x] **P3.3** `src/lib/nativePlayback.ts`: typed module wrapper + event
      subscription + snapshot normalization. DoD: TS types match Kotlin payload.
- [x] **P3.4** `src/features/session/store.ts` (zustand): recordings, settings,
      active id, native snapshot, derived progress/status labels; hydrate on
      launch; resync `getState()` on foreground. DoD: state survives navigation
      and app resume.
- [~] **P3.5** Session commands: start (validates file/target), pause/resume,
      reset with confirmation, stop, notification permission request. DoD:
      buttons drive native state with no race.
- [x] ~~**P3.6** Count announcements/haptics toggles wired through config.~~
      **Superseded**: no settings screen; haptics use the native default and
      there are no announcements.
- [ ] **P3.7** Keep-screen-on option (optional): `expo-keep-awake` while
      session runs. Deferred — the native wake lock covers playback; keeping the
      display on is not required by the brief.

## P4 — UI

- [x] **P4.1** Design tokens + app shell (`_layout.tsx`, safe area, status bar,
      centered layout).
- [x] **P4.2** Home/session screen: title, progress ring (SVG), 96+ sp count,
      target/unlimited label, phase text, giant primary button, reset, library
      shortcut, empty state. DoD: matches SPEC §4, all targets ≥ 56 dp.
- [x] **P4.3** Library screen: cards with name/duration/target/interval, select,
      edit, delete confirm, add button. DoD: all CRUD flows work.
- [x] **P4.4** Record/edit screen: name field, record/stop with timer + pulse,
      target presets 33/100/No limit, pause stepper 1–30 s, save validation,
      re-record. DoD: creates/updates a playable recording.
- [x] **P4.5** Playing/paused/completed visual states + subtle animation
      (respect reduce motion). DoD: state is obvious at a glance.
- [~] **P4.6** Accessibility: labels, live region for count, font scaling,
      contrast, 1.3× test. DoD: TalkBack dump shows labels; no clipping.
- [x] **P4.7** English copy pass (short, calm, no technical jargon).
- [x] **P4.8** Error surfaces: missing file, mic denied, notification denied,
      TTS unavailable hint, service start failure. DoD: no silent failure.

## P5 — Build

- [x] **P5.1** `npx tsc --noEmit` clean.
- [ ] **P5.2** `npx expo lint` clean (add ESLint config if absent).
- [ ] **P5.3** `npx expo-doctor` clean or deviations documented.
- [x] **P5.4** `npx expo prebuild --platform android --clean` and inspect merged
      manifest (permissions, service type, package).
- [~] **P5.5** `./gradlew assembleRelease` with debug signing for sideload; APK
      at `android/app/build/outputs/apk/release/app-release.apk`.
- [ ] **P5.6** Record APK size, build time, and SDK/AGP versions in README.

## P6 — Emulator verification (start emulator only now)

- [ ] **P6.0** Boot `Medium_Phone_API_35`, wait for `sys.boot_completed=1`,
      disable animations, set font scale 1.0, install APK, launch.
- [ ] **P6.1** T1 empty state (screenshot).
- [ ] **P6.2** T2 record + save (file + duration evidence).
- [ ] **P6.3** T3/T4 start + 5 cycles count exactly (notification/logcat).
- [ ] **P6.4** T5/T6 pause 30 s / resume.
- [ ] **P6.5** T7 reset.
- [ ] **P6.6** T8 target 3 completion.
- [ ] **P6.7** T9 unlimited.
- [ ] **P6.8** T10 screen off 10 min (count before/after, service alive).
- [ ] **P6.9** T11 background/home 10 min; kill activity; service alive.
- [ ] **P6.10** T12 notification actions.
- [ ] **P6.11** T13 lock-screen controls.
- [ ] **P6.12** T14 process kill/restart restore.
- [ ] **P6.13** T15 two recordings.
- [ ] **P6.14** T16 delete.
- [ ] **P6.15** T17 1.3× font scale.
- [ ] **P6.16** T18 airplane mode.
- [ ] **P6.17** T19 mic denied.
- [ ] **P6.18** T20 pause 0.0 s and 0.3 s persist and are honoured; no spoken
      counter at any point.
- [ ] **P6.19** Save screenshots/log excerpts to `docs/evidence/` and append a
      verification summary here.

## P8 — Flows (v1.1)

- [x] **P8.1** Flow data model + storage: `DhikrFlow` / `FlowItem`, flow CRUD,
      validation on load, item cleanup when a recording is deleted.
- [x] **P8.2** Native engine: a single dhikr is a one-item flow; per-item rounds
      and pause, automatic advancement, completion, skip, previous, position-
      based overall progress, flow persistence and restore.
- [x] **P8.3** TS bridge + zustand store: `startFlow`, `skip`, `previous`, flow
      snapshots, edit-stops-running-flow, delete-recording cleanup.
- [x] **P8.4** Flows tab + list (play/edit/delete, running badge, totals).
- [x] **P8.5** Flow editor: name, add recording picker, per-item rounds input,
      pause stepper, remove, drag-and-drop reorder plus TalkBack move actions.
- [x] **P8.6** Flow player: current recording, repetition count, item position,
      overall progress bar, previous / pause-resume / skip / stop, completion.
- [x] **P8.7** Notification + media session: previous, pause/resume, skip, stop;
      current recording and flow position.
- [x] **P8.8** `npx tsc --noEmit` and Kotlin release compile clean.
- [ ] **P8.9** On-device flow verification (T21–T30). Blocked: the WSL VM has no
      RAM left for the emulator; release authorized on static checks. Re-run on
      a real phone or a machine with free RAM.
- [x] **P8.10** Version 1.1.0 (`versionCode` 2), docs and release notes updated.
- [x] **P8.11** 1.1.1 fix: the editor stayed unscrollable after one touch on a
      drag handle because the dragged card was unmounted mid-gesture and
      `dragFrom` never cleared. The card now stays mounted (dimmed landing slot
      plus a follow-the-finger overlay), page scrolling is never disabled, and
      the picker sheet list shrinks/scrolls inside its max height. Reproduced
      the stuck state on the emulator before the fix; on-device re-check of the
      fixed build is still pending (emulator could not stay up under the build
      memory budget).

## P9 — Edit & speed (v1.2)

- [x] **P9.1** Flow drag: keep one stable `PanResponder` per row instead of
      recreating it on every render; capture the gesture on the handle,
      disable list scroll while dragging, and keep the follow-the-finger
      overlay. Root cause: the re-render on grant replaced the responder, so
      `gesture.dy` never reached the drag maths.
- [x] **P9.2** Data model: `DhikrRecording.speed` (1.00–2.00, 0.05 steps) with
      load-time migration for recordings saved before v1.2.
- [x] **P9.3** Native: `SessionConfig.speed` / `FlowStep.speed`; `MediaPlayer`
      applies the rate after prepare and before start; persisted sessions
      restore it. Flow items inherit the recording speed.
- [x] **P9.4** Editor: speed stepper, reset to normal, live "Hear it at 1.15×"
      preview in the record/edit screen, effective duration readout.
- [x] **P9.5** Editing: the recording screen now always shows the existing
      take; record a replacement take, preview it, save to replace the audio
      under the same recording id, or keep the old take.
- [x] **P9.6** Library/home/flow labels show speed; "Change" is now "Edit".
- [x] **P9.7** `npx tsc --noEmit` clean; Kotlin release compile successful.
- [x] **P9.8** Emulator verification (Android 15, `emulator-5554`): drag one
      card across another and back, list still scrolls, reorder persists after
      Save; record/replace audio (2 s → 27 s take), set 1.15× and 2×, preview,
      save; native log shows `speed=1.15` / `speed=2.0` and the count still
      increments once per clip (`3/3`, `2/2`). Speed clamps at 1× and 2×.
- [x] **P9.9** Version 1.2.0 (`versionCode` 4), release APK in `dist/` rebuilt
      from the final source and reinstalled with data preserved; evidence
      appended below.
- [x] **P9.10** `npx expo lint` now has `eslint.config.js` plus `eslint` /
      `eslint-config-expo` dev dependencies. The 15 remaining errors are the
      React-compiler `refs` rule on pre-v1.2 code (`CounterRing`, `flow.tsx`
      drag/state effects); the count is identical with the v1.2 changes
      stashed, so they are not regressions.
- [x] **P9.11** Full emulator pass on 1.2.0 (fresh install → record → flow →
      delete) plus a design review at 1.0× and 1.3× font scale. Fixes from the
      pass: completed notifications rendered as a blank media card (MediaStyle
      now only while playing/paused, and the count line is published as session
      metadata); single-dhikr media cards showed dead previous/next buttons;
      a new take was labelled “New take” instead of “Recorded”; the flow meta
      line read “2 rounds of 2 rounds rounds done”; the disabled preview button
      looked enabled; flow items always show their speed; the picker says
      “already added”.

## P7 — Finish

- [ ] **P7.1** Fix all regressions found in P6; re-run affected tests only.
- [x] **P7.2** Update README (what it does, build/install, known limitations).
- [ ] **P7.3** Final acceptance checklist in SPEC §12 ticked.
- [x] **P7.4** Commit history reviewed; `dist/`, `node_modules/` and `android/`
      stay ignored; the only new tracked file is `eslint.config.js`.
- [x] **P7.5** Final APKs: `dist/DhikrPlay-x86_64-release.apk` (tested on the
      emulator) and `dist/DhikrPlay-arm64-v8a-release.apk`, both
      `1.2.0` / `versionCode 4`; evidence rows above; commit `v1.2.0`.

---

## Verification log

| Date | Test | Result | Evidence |
|------|------|--------|----------|
| 2026-11-30 | T1 fresh install → empty state | PASS | `Koode_API35_2` (Android 15, 1080×2400); one CTA “Record your first dhikr”, two tabs |
| 2026-11-30 | T2 record + rounds + pause + save | PASS | 2 s clip recorded, rounds `3`, pause `0.3 s` persisted, card appears in Library |
| 2026-11-30 | T3/T4 start + count exact | PASS | count reached `3 of 3 · Complete`, one increment per clip, no spoken count |
| 2026-11-30 | T5/T6 pause/resume | PASS | count held at 3 for 7 s with `Paused` + `Resume`; logcat shows no further completions |
| 2026-11-30 | T12 notification | PASS | channel `dhikr_session`, title “My dhikr”, text “3 / 3 · Completed”, `ONLY_ALERT_ONCE|NO_CLEAR`, `vis=PUBLIC`, Stop action |
| 2026-11-30 | T20 sub-second pause | PASS | `intervalMs=300` accepted end to end (`DhikrPlayback: clip=… bytes=30734 intervalMs=300 target=3`) |
| 2026-11-30 | Mic capture (emulator) | PASS | `bytes=30734` in the native debug line with `-allow-host-audio`; no zero-byte capture |
| 2026-12-01 | v1.1.0 typecheck | PASS | `npx tsc --noEmit` → `TSC_EXIT=0` after flows, editor and player landed |
| 2026-12-01 | v1.1.0 Kotlin compile | PASS | `:dhikr-playback:compileReleaseKotlin` → `BUILD SUCCESSFUL` |
| 2026-12-01 | v1.1.0 APKs | PASS | both APKs report `versionName=1.1.0 versionCode=2`, 0 zero-byte resources, 21 lib entries; JS bundle contains `Flow progress`, `Add a recording`, `flow-run` |
| 2026-12-01 | T21–T30 flow device tests | NOT RUN | emulator not booted: host/WSL memory exhausted after the native builds; release authorized on static checks. Re-run on real hardware |
| 2026-12-01 | Flow editor stuck scroll (pre-fix repro) | FAIL | emulator: one swipe on a drag handle left the list unscrollable and the reorder dead until the screen closed |
| 2026-12-01 | v1.1.1 typecheck | PASS | `npx tsc --noEmit` → `TSC_EXIT=0` |
| 2026-12-01 | v1.1.1 APKs | PASS | both report `versionName=1.1.1 versionCode=3`, 0 zero-byte resources, 21 lib entries, identical 2.6 MB bundle |
| 2026-12-01 | v1.1.1 fixed-build device re-check | NOT RUN | release requested immediately after the fix; scroll/drag re-check on real hardware is the remaining step |
| 2026-12-04 | v1.2 speed save/preview | PASS | Edit “My dhikr 2”: 25 taps on `+` stop at `2×`, `Slower` at normal stays `1×`, effective length `13s long` for a `0:27` clip; “Hear it” shows `Playing — tap to pause` and `dumpsys audio` reports an `AudioTrack … state:started` |
| 2026-12-04 | v1.2 speed persistence | PASS | Saved `1.15×` → Library `3 rounds · 1.15× · 0.2 s pause`; later saved `2×` → same card reads `2×`, still `2×` after `adb install -r` |
| 2026-12-04 | v1.2 native speed + counting | PASS | `DhikrPlayback: mode=flow items=2 first=My dhikr 2 bytes=331128 intervalMs=200 reps=1 speed=1.15` → notification `2/2 · 2/2 · 1 / 1 repeats · Completed`; rerun `speed=2.0` completed in ~16 s with the same exact counts |
| 2026-12-04 | v1.2 replace audio keeps id | PASS | “Record again” → 27 s take → Save replaced the 2 s file for the same recording id (`bytes` 26766 → 331128), editor shows `0:27`, flow still references it and inherits `2×` |
| 2026-12-04 | v1.2 flow drag reorder | PASS | Dragged “My dhikr” below and back above “My dhikr 2” by the handle; overlay followed the finger, list scrolled normally after release, saved order `My dhikr 2` → `My dhikr` |
| 2026-12-04 | v1.2 screen-off playback | PASS | Started flow, powered the screen off immediately; 7 s later the notification read `My flow · 2/2 · 2/2 · 1 / 1 repeats · Completed` while still off |
| 2026-12-04 | v1.2 final builds | PASS | `bash scripts/build-release.sh x86_64` and `… arm64-v8a` → `BUILD SUCCESSFUL`; both 36 MB, single-ABI, `versionName=1.2.0 versionCode=4`, bundle contains `Keeps the same voice`; `adb install -r -t` keeps data; after reinstall the edit screen still reads `2×`, `0:27`, `13s long`, and “Hear it” plays (`AudioTrack state:started`) |
| 2026-12-04 | v1.2 static checks | PASS | `npx tsc --noEmit` → `TSC_EXIT=0`; `npx expo lint` → 15 errors / 2 warnings, all pre-existing on the v1.1.1 baseline (identical count with the v1.2 changes stashed); no lint error left in `record.tsx` |
| 2026-12-05 | v1.2 full device pass | PASS | Fresh install (`pm clear`) → empty Dhikr/Library/Flows → mic permission → 2 s take → rounds `3` → complete `3/3` → flow (2 items, rounds 1+2) → drag reorder → save → `FIRST UP My dhikr 2` → complete `3/3`; no FATAL/ANR in logcat |
| 2026-12-05 | v1.2 20-round count | PASS | Rounds set to `20` at 2× on a 2.5 s clip: notification `20 / 20 repeats · Complete`, one increment per clip |
| 2026-12-05 | v1.2 notification card | PASS | Media card now shows `My dhikr` + `0 / 20 repeats · Playing`, only a pause control for a single dhikr, previous/next for flows; tapping pause froze the count at `0/20` for 5 s (`Paused`), resume reached `1/20 · Playing`; completed card shows `3 / 3 repeats · Completed` instead of a blank media box |
| 2026-12-05 | v1.2 lock screen | NOT RUN | emulator has no keyguard (`isKeyguardShowing=false`); screen-off playback and the public notification were verified instead |
| 2026-12-05 | v1.2 delete paths | PASS | Deleting a recording removes it from the active flow (`2 recordings · 3 rounds` → `1 recording · 1 round`); deleting the flow returns the empty state; both confirmations name the item |
| 2026-12-05 | v1.2 1.3× font scale | PASS | Home, Library, record/edit, flow editor and flow player: no clipped labels; long label rows wrap; the scrollable editor content passes under the transparent status bar (standard edge-to-edge) |
| 2026-12-05 | v1.2 airplane mode | PASS | Airplane mode on, single session `3/3 · Complete`, `speed=1.0`, no network use |
| 2026-12-05 | v1.2 end-to-end speed | PASS | Edit → `2×` (`0.8s long`), save, play: `DhikrPlayback … speed=2.0`, `3/3 · Complete`, notification `3 / 3 repeats · Completed` |
