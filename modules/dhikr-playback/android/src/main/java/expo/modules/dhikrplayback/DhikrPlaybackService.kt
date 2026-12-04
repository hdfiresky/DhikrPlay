package expo.modules.dhikrplayback

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.MediaPlayer
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import java.io.File

/**
 * Owns the whole playback loop. A single dhikr is the degenerate flow of one
 * step; a flow is an ordered list of steps, each with its own repetitions and
 * pause. Everything that must survive screen-off and backgrounding lives here.
 */
class DhikrPlaybackService : Service() {

  private enum class Status(val wire: String) {
    IDLE("idle"),
    PLAYING("playing"),
    PAUSED("paused"),
    COMPLETED("completed"),
    ERROR("error"),
  }

  private enum class Phase(val wire: String) {
    IDLE("idle"),
    CLIP("clip"),
    GAP("gap"),
  }

  private val handler = Handler(Looper.getMainLooper())

  private var player: MediaPlayer? = null

  private var status = Status.IDLE
  private var phase = Phase.IDLE
  private var mode = MODE_SINGLE
  private var singleConfig: SessionConfig? = null
  private var flowConfig: FlowConfig? = null
  private var stepIndex = 0
  private var repInStep = 0
  private var flowDone = 0
  private var flowTotal: Int? = null
  private var errorMessage: String? = null

  private var cycleToken = 0

  private var mediaSession: MediaSession? = null
  private var audioFocusRequest: AudioFocusRequest? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var vibrator: Vibrator? = null

  private val clipAttributes: AudioAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_MEDIA)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
    .build()

  private val focusListener = AudioManager.OnAudioFocusChangeListener { change ->
    handler.post {
      if (status == Status.PLAYING &&
        (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT)
      ) {
        pauseSession()
      }
    }
  }

  private val steps: List<FlowStep>
    get() = flowConfig?.steps ?: emptyList()

  private fun isFlow(): Boolean = mode == MODE_FLOW

  private fun currentStep(): FlowStep? = steps.getOrNull(stepIndex)

  /** Rounds completed before `index`; makes overall progress position-based. */
  private fun completedRepsBefore(index: Int): Int =
    steps.take(index.coerceAtLeast(0)).sumOf { it.repetitions ?: 0 }

  override fun onCreate() {
    super.onCreate()
    SessionBus.serviceRunning = true
    createNotificationChannel()
    vibrator = getSystemService(Vibrator::class.java)
    createMediaSession()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action != ACTION_START && intent?.action != ACTION_START_FLOW) {
      hydrateFromPrefs()
    }
    when (intent?.action) {
      ACTION_START -> {
        val cfg = SessionConfig.fromIntent(intent)
        if (cfg == null) {
          fail("Session settings are invalid")
          return START_NOT_STICKY
        }
        startForegroundCompat(buildNotification())
        beginSession(cfg)
      }

      ACTION_START_FLOW -> {
        val cfg = FlowConfig.fromIntent(intent)
        if (cfg == null) {
          fail("Flow settings are invalid")
          return START_NOT_STICKY
        }
        startForegroundCompat(buildNotification())
        beginFlow(cfg)
      }

      ACTION_PAUSE -> {
        if (status == Status.PLAYING) {
          startForegroundCompat(buildNotification())
          pauseSession()
        } else {
          stopSelf()
        }
      }

      ACTION_RESUME -> {
        if (status == Status.PAUSED) {
          startForegroundCompat(buildNotification())
          resumeSession()
        } else {
          stopSelf()
        }
      }

      ACTION_TOGGLE -> {
        when (status) {
          Status.PLAYING -> {
            startForegroundCompat(buildNotification())
            pauseSession()
          }
          Status.PAUSED -> {
            startForegroundCompat(buildNotification())
            resumeSession()
          }
          else -> stopSelf()
        }
      }

      ACTION_SKIP -> {
        if (status == Status.PLAYING || status == Status.PAUSED) {
          startForegroundCompat(buildNotification())
          skipStep()
        } else {
          stopSelf()
        }
      }

      ACTION_PREVIOUS -> {
        if (status == Status.PLAYING || status == Status.PAUSED) {
          startForegroundCompat(buildNotification())
          previousStep()
        } else {
          stopSelf()
        }
      }

      ACTION_RESET, ACTION_STOP -> resetSession()

      null -> restoreIfNeeded()

      else -> stopSelf()
    }
    return START_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // Keep running when the user swipes the task away.
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    SessionBus.serviceRunning = false
    handler.removeCallbacksAndMessages(null)
    releasePlayer()
    releaseWakeLock()
    abandonAudioFocus()
    mediaSession?.isActive = false
    mediaSession?.release()
    mediaSession = null
    super.onDestroy()
  }

  // ---------------------------------------------------------------- session

  private fun beginSession(cfg: SessionConfig) {
    mode = MODE_SINGLE
    singleConfig = cfg
    flowConfig = FlowConfig(
      flowId = "",
      title = cfg.title,
      steps = listOf(
        FlowStep(
          recordingId = cfg.recordingId,
          title = cfg.title,
          filePath = cfg.filePath,
          repetitions = cfg.target,
          intervalMs = cfg.intervalMs,
          speed = cfg.speed,
        ),
      ),
      vibrate = cfg.vibrate,
    )
    stepIndex = 0
    repInStep = 0
    flowDone = 0
    flowTotal = cfg.target
    startEngine()
  }

  private fun beginFlow(cfg: FlowConfig) {
    mode = MODE_FLOW
    singleConfig = null
    flowConfig = cfg
    stepIndex = 0
    repInStep = 0
    flowDone = 0
    flowTotal = flowTotalOf(cfg.steps)
    startEngine()
  }

  private fun startEngine() {
    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    releasePlayer()

    status = Status.PLAYING
    phase = Phase.CLIP
    errorMessage = null

    acquireWakeLock()
    requestAudioFocus()
    mediaSession?.isActive = true
    updateMediaSession(PlaybackState.STATE_PLAYING)
    publishAndPersist()
    updateNotification()
    val first = currentStep()
    android.util.Log.d(
      "DhikrPlayback",
      "mode=$mode items=${steps.size} first=${first?.title} bytes=${first?.filePath?.let { File(it).length() }} intervalMs=${first?.intervalMs} reps=${first?.repetitions} speed=${first?.speed}",
    )
    handler.postDelayed({ playClip() }, 250)
  }

  private fun playClip() {
    val step = currentStep() ?: run {
      fail("There is nothing left to play")
      return
    }
    if (status != Status.PLAYING) return

    phase = Phase.CLIP
    val token = cycleToken + 1
    cycleToken = token
    updateMediaSession(PlaybackState.STATE_PLAYING)
    publishAndPersist()
    updateNotification()

    releasePlayer()
    try {
      val mp = MediaPlayer()
      mp.setAudioAttributes(clipAttributes)
      mp.setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
      mp.setDataSource(step.filePath)
      mp.setOnPreparedListener { prepared ->
        if (token == cycleToken && status == Status.PLAYING && phase == Phase.CLIP) {
          try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
              prepared.playbackParams = prepared.playbackParams.setSpeed(step.speed)
            }
          } catch (_: Exception) {
            // If a device rejects the rate, play at normal speed rather than fail.
          }
          prepared.start()
        }
      }
      mp.setOnCompletionListener {
        if (token == cycleToken && status == Status.PLAYING && phase == Phase.CLIP) {
          onClipCompleted()
        }
      }
      mp.setOnErrorListener { _, what, extra ->
        if (token == cycleToken) {
          fail("Could not play the recording ($what/$extra)")
        }
        true
      }
      player = mp
      mp.prepareAsync()
    } catch (_: Exception) {
      fail("Could not open the recording file")
    }
  }

  private fun onClipCompleted() {
    val step = currentStep() ?: return
    repInStep += 1
    flowDone = completedRepsBefore(stepIndex) + repInStep
    if (flowConfig?.vibrate == true) vibrateTick()
    // Persist the count immediately so a crash cannot lose it.
    persist()
    publish()
    updateNotification()

    val planned = step.repetitions
    val stepDone = planned != null && repInStep >= planned
    if (!stepDone) {
      startGap(step.intervalMs, advance = false)
      return
    }

    if (isFlow() && stepIndex < steps.lastIndex) {
      startGap(step.intervalMs, advance = true)
    } else {
      completeSession()
    }
  }

  private fun startGap(intervalMs: Long, advance: Boolean) {
    if (status != Status.PLAYING) return
    phase = Phase.GAP
    publishAndPersist()
    updateNotification()
    handler.postDelayed({
      if (status == Status.PLAYING && phase == Phase.GAP) {
        if (advance) {
          stepIndex += 1
          repInStep = 0
          flowDone = completedRepsBefore(stepIndex)
        }
        playClip()
      }
    }, intervalMs.coerceIn(0L, 3000L))
  }

  private fun completeSession() {
    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    status = Status.COMPLETED
    phase = Phase.IDLE
    releasePlayer()
    releaseWakeLock()
    abandonAudioFocus()
    mediaSession?.isActive = false
    updateMediaSession(PlaybackState.STATE_STOPPED)
    if (flowConfig?.vibrate == true) vibrateCompletion()
    persist()
    publish()
    updateNotification()
    handler.postDelayed({
      stopForeground(STOP_FOREGROUND_DETACH)
      stopSelf()
    }, 1200)
  }

  private fun pauseSession() {
    if (status != Status.PLAYING) return
    status = Status.PAUSED
    phase = Phase.IDLE
    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    try {
      if (player?.isPlaying == true) player?.pause()
    } catch (_: Exception) {
      // The player may already be released.
    }
    releaseWakeLock()
    abandonAudioFocus()
    updateMediaSession(PlaybackState.STATE_PAUSED)
    publishAndPersist()
    updateNotification()
  }

  private fun resumeSession() {
    if (status == Status.COMPLETED) {
      if (isFlow()) {
        val cfg = flowConfig ?: return
        beginFlow(cfg)
      } else {
        val cfg = singleConfig ?: return
        beginSession(cfg)
      }
      return
    }
    if (status != Status.PAUSED) return
    if (steps.isEmpty()) {
      status = Status.IDLE
      stopSelf()
      return
    }

    // A pause can land in the gap after an item's final round. Resuming must
    // advance to the next recording instead of replaying the finished one.
    val planned = currentStep()?.repetitions
    if (isFlow() && planned != null && repInStep >= planned) {
      if (stepIndex < steps.lastIndex) {
        stepIndex += 1
        repInStep = 0
        flowDone = completedRepsBefore(stepIndex)
      } else {
        completeSession()
        return
      }
    }

    status = Status.PLAYING
    phase = Phase.CLIP
    errorMessage = null
    acquireWakeLock()
    requestAudioFocus()
    mediaSession?.isActive = true
    updateMediaSession(PlaybackState.STATE_PLAYING)
    publishAndPersist()
    updateNotification()
    handler.postDelayed({ playClip() }, 300)
  }

  private fun skipStep() {
    if (!isFlow() || steps.isEmpty()) return
    if (status != Status.PLAYING && status != Status.PAUSED) return

    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    releasePlayer()

    if (stepIndex >= steps.lastIndex) {
      flowDone = flowTotal ?: flowDone
      completeSession()
      return
    }

    stepIndex += 1
    repInStep = 0
    flowDone = completedRepsBefore(stepIndex)
    errorMessage = null
    if (status == Status.PLAYING) {
      phase = Phase.CLIP
      publishAndPersist()
      updateNotification()
      playClip()
    } else {
      phase = Phase.IDLE
      updateMediaSession(PlaybackState.STATE_PAUSED)
      publishAndPersist()
      updateNotification()
    }
  }

  private fun previousStep() {
    if (!isFlow() || steps.isEmpty()) return
    if (status != Status.PLAYING && status != Status.PAUSED) return

    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    releasePlayer()

    if (stepIndex > 0) stepIndex -= 1
    repInStep = 0
    flowDone = completedRepsBefore(stepIndex)
    errorMessage = null
    if (status == Status.PLAYING) {
      phase = Phase.CLIP
      publishAndPersist()
      updateNotification()
      playClip()
    } else {
      phase = Phase.IDLE
      updateMediaSession(PlaybackState.STATE_PAUSED)
      publishAndPersist()
      updateNotification()
    }
  }

  private fun resetSession() {
    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    releasePlayer()
    status = Status.IDLE
    phase = Phase.IDLE
    mode = MODE_SINGLE
    singleConfig = null
    flowConfig = null
    stepIndex = 0
    repInStep = 0
    flowDone = 0
    flowTotal = null
    errorMessage = null
    releaseWakeLock()
    abandonAudioFocus()
    mediaSession?.isActive = false
    persist()
    publish()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun fail(message: String) {
    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    releasePlayer()
    releaseWakeLock()
    abandonAudioFocus()
    status = Status.ERROR
    phase = Phase.IDLE
    errorMessage = message
    mediaSession?.isActive = false
    persist()
    publish()
    updateNotification()
    handler.postDelayed({
      stopForeground(STOP_FOREGROUND_DETACH)
      stopSelf()
    }, 800)
  }

  private fun hydrateFromPrefs() {
    if (status != Status.IDLE) return
    val prefs = getSharedPreferences("dhikr_session", Context.MODE_PRIVATE)
    val savedMode = prefs.getString("mode", MODE_SINGLE) ?: MODE_SINGLE
    val savedSingle = SessionConfig.fromJson(prefs.getString("config", null))
    val savedFlow = FlowConfig.fromJson(prefs.getString("flow", null))
    val mapped = when (prefs.getString("status", "idle")) {
      "playing" -> Status.PLAYING
      "paused" -> Status.PAUSED
      "completed" -> Status.COMPLETED
      "error" -> Status.ERROR
      else -> Status.IDLE
    }
    if (mapped == Status.IDLE) return

    if (savedMode == MODE_FLOW && savedFlow != null) {
      mode = MODE_FLOW
      singleConfig = null
      flowConfig = savedFlow
      stepIndex = prefs.getInt("itemIndex", 0).coerceIn(0, savedFlow.steps.lastIndex)
      repInStep = prefs.getInt("count", 0)
      flowDone = completedRepsBefore(stepIndex) + repInStep
      flowTotal = flowTotalOf(savedFlow.steps)
    } else if (savedSingle != null) {
      mode = MODE_SINGLE
      singleConfig = savedSingle
      flowConfig = null
      stepIndex = 0
      repInStep = prefs.getInt("count", 0)
      flowDone = repInStep
      flowTotal = savedSingle.target
    } else {
      return
    }
    status = mapped
    phase = Phase.IDLE
  }

  private fun restoreIfNeeded() {
    hydrateFromPrefs()

    if (status == Status.PLAYING) {
      val valid = steps.isNotEmpty() && steps.all { File(it.filePath).exists() }
      if (valid) {
        phase = Phase.CLIP
        acquireWakeLock()
        requestAudioFocus()
        mediaSession?.isActive = true
        updateMediaSession(PlaybackState.STATE_PLAYING)
        startForegroundCompat(buildNotification())
        publishAndPersist()
        handler.postDelayed({ playClip() }, 500)
        return
      }
      status = Status.PAUSED
      phase = Phase.IDLE
      persist()
      publish()
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
      return
    }

    SessionBus.publish(SessionBus.loadPersisted(this))
    stopSelf()
  }

  // ------------------------------------------------------------ persistence

  private fun snapshot(): SessionSnapshot {
    val step = currentStep()
    return SessionSnapshot(
      status = status.wire,
      phase = phase.wire,
      count = repInStep,
      target = step?.repetitions,
      recordingId = step?.recordingId,
      title = step?.title ?: "",
      ttsAvailable = false,
      error = errorMessage,
      mode = if (isFlow()) MODE_FLOW else MODE_SINGLE,
      flowId = if (isFlow()) flowConfig?.flowId?.takeIf { it.isNotBlank() } else null,
      flowName = if (isFlow()) flowConfig?.title ?: "" else "",
      itemIndex = if (steps.isEmpty()) 0 else stepIndex.coerceIn(0, steps.lastIndex),
      itemCount = steps.size,
      flowDone = flowDone,
      flowTotal = if (isFlow()) flowTotal else step?.repetitions,
    )
  }

  private fun publish() {
    SessionBus.publish(snapshot())
  }

  private fun persist() {
    SessionBus.persist(
      context = this,
      config = if (mode == MODE_SINGLE) singleConfig else null,
      flow = if (mode == MODE_FLOW) flowConfig else null,
      mode = mode,
      status = status.wire,
      count = repInStep,
      itemIndex = stepIndex,
      flowDone = flowDone,
    )
  }

  private fun publishAndPersist() {
    persist()
    publish()
  }

  // ------------------------------------------------------------- media/audio

  private fun createMediaSession() {
    mediaSession = MediaSession(this, "DhikrPlay").apply {
      setCallback(object : MediaSession.Callback() {
        override fun onPlay() {
          handler.post { if (status == Status.PAUSED) resumeSession() }
        }

        override fun onPause() {
          handler.post { if (status == Status.PLAYING) pauseSession() }
        }

        override fun onStop() {
          handler.post { resetSession() }
        }

        override fun onSkipToNext() {
          handler.post { skipStep() }
        }

        override fun onSkipToPrevious() {
          handler.post { previousStep() }
        }
      })
      isActive = false
    }
  }

  /**
   * The media card renders the session metadata, not the notification text, so
   * the count/state line has to live in METADATA_KEY_ARTIST as well.
   */
  private fun updateMediaMetadata() {
    val session = mediaSession ?: return
    session.setMetadata(
      MediaMetadata.Builder()
        .putString(MediaMetadata.METADATA_KEY_TITLE, currentStep()?.title ?: "Dhikr")
        .putString(MediaMetadata.METADATA_KEY_ARTIST, detailText())
        .build()
    )
  }

  private fun updateMediaSession(state: Int) {
    val session = mediaSession ?: return
    updateMediaMetadata()
    var actions = PlaybackState.ACTION_PLAY or
      PlaybackState.ACTION_PAUSE or
      PlaybackState.ACTION_PLAY_PAUSE or
      PlaybackState.ACTION_STOP
    // Only a flow has anything to skip to; a single dhikr would otherwise
    // show previous/next buttons in the media card that do nothing.
    if (isFlow()) {
      actions = actions or
        PlaybackState.ACTION_SKIP_TO_NEXT or
        PlaybackState.ACTION_SKIP_TO_PREVIOUS
    }
    session.setPlaybackState(
      PlaybackState.Builder()
        .setActions(actions)
        .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (state == PlaybackState.STATE_PLAYING) 1f else 0f)
        .build()
    )
  }

  private fun requestAudioFocus() {
    val manager = getSystemService(AudioManager::class.java) ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(clipAttributes)
        .setOnAudioFocusChangeListener(focusListener, handler)
        .build()
      audioFocusRequest = request
      manager.requestAudioFocus(request)
    } else {
      @Suppress("DEPRECATION")
      manager.requestAudioFocus(
        focusListener,
        AudioManager.STREAM_MUSIC,
        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK,
      )
    }
  }

  private fun abandonAudioFocus() {
    val manager = getSystemService(AudioManager::class.java) ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      audioFocusRequest?.let { manager.abandonAudioFocusRequest(it) }
    } else {
      @Suppress("DEPRECATION")
      manager.abandonAudioFocus(focusListener)
    }
    audioFocusRequest = null
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val powerManager = getSystemService(PowerManager::class.java) ?: return
    wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "DhikrPlay::Session").apply {
      setReferenceCounted(false)
      acquire()
    }
  }

  private fun releaseWakeLock() {
    try {
      if (wakeLock?.isHeld == true) wakeLock?.release()
    } catch (_: Exception) {
      // Nothing to release.
    }
    wakeLock = null
  }

  private fun releasePlayer() {
    try {
      player?.release()
    } catch (_: Exception) {
      // Already released.
    }
    player = null
  }

  private fun vibrateTick() {
    val v = vibrator ?: return
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        v.vibrate(VibrationEffect.createOneShot(40, VibrationEffect.DEFAULT_AMPLITUDE))
      } else {
        @Suppress("DEPRECATION")
        v.vibrate(40)
      }
    } catch (_: Exception) {
      // Vibration is optional.
    }
  }

  private fun vibrateCompletion() {
    val v = vibrator ?: return
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 70, 60, 70, 60, 160), -1))
      } else {
        @Suppress("DEPRECATION")
        v.vibrate(longArrayOf(0, 70, 60, 70, 60, 160), -1)
      }
    } catch (_: Exception) {
      // Vibration is optional.
    }
  }

  // ----------------------------------------------------------- notification

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(NotificationManager::class.java) ?: return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "Dhikr session",
      NotificationManager.IMPORTANCE_LOW,
    ).apply {
      description = "Keeps your dhikr playing while the screen is off"
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  /** Count and state line shared by the notification body and media card. */
  private fun detailText(): String {
    val step = currentStep()
    val planned = step?.repetitions
    val counter = if (planned != null) "$repInStep / $planned" else "$repInStep · no limit"
    val subtitle = when (status) {
      Status.PLAYING -> "Playing"
      Status.PAUSED -> "Paused"
      Status.COMPLETED -> "Completed"
      Status.ERROR -> errorMessage ?: "Error"
      Status.IDLE -> "Ready"
    }
    return buildString {
      if (isFlow()) {
        append(flowConfig?.title?.takeIf { it.isNotBlank() } ?: "Flow")
        append(" · ")
        append("${stepIndex + 1}/${steps.size}")
        flowTotal?.let {
          append(" · ")
          append("$flowDone/$it")
        }
        append(" · ")
      }
      append(if (planned != null) "$counter repeats" else counter)
      append(" · ")
      append(subtitle)
    }
  }

  private fun buildNotification(): Notification {
    val step = currentStep()
    val title = step?.title?.takeIf { it.isNotBlank() } ?: "Dhikr"
    val detail = detailText()

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      Notification.Builder(this)
    }

    builder
      .setContentTitle(title)
      .setContentText(detail)
      .setSmallIcon(R.drawable.ic_stat_dhikr)
      .setContentIntent(openAppPendingIntent())
      .setOngoing(status == Status.PLAYING || status == Status.PAUSED)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setCategory(Notification.CATEGORY_TRANSPORT)

    val showControls = status == Status.PLAYING || status == Status.PAUSED
    val actionCount = mutableListOf<Int>()
    if (isFlow() && showControls) {
      builder.addAction(
        android.R.drawable.ic_media_previous,
        "Previous",
        servicePendingIntent(ACTION_PREVIOUS, 3),
      )
      actionCount.add(actionCount.size)
    }
    if (showControls) {
      builder.addAction(
        if (status == Status.PLAYING) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,
        if (status == Status.PLAYING) "Pause" else "Resume",
        servicePendingIntent(ACTION_TOGGLE, 1),
      )
      actionCount.add(actionCount.size)
    }
    if (isFlow() && showControls) {
      builder.addAction(
        android.R.drawable.ic_media_next,
        "Skip",
        servicePendingIntent(ACTION_SKIP, 4),
      )
      actionCount.add(actionCount.size)
    }
    builder.addAction(
      android.R.drawable.ic_menu_close_clear_cancel,
      "Stop",
      servicePendingIntent(ACTION_RESET, 2),
    )
    actionCount.add(actionCount.size)

    // Only style as a media card while a session is live. A completed or
    // stopped session would otherwise render an empty media card with no text.
    if (showControls) {
      mediaSession?.let { session ->
        val compact = actionCount.take(3).toIntArray()
        if (compact.isNotEmpty()) {
          builder.setStyle(
            Notification.MediaStyle()
              .setMediaSession(session.sessionToken)
              .setShowActionsInCompactView(*compact)
          )
        }
      }
    }

    return builder.build()
  }

  private fun updateNotification() {
    updateMediaMetadata()
    val manager = getSystemService(NotificationManager::class.java) ?: return
    manager.notify(NOTIFICATION_ID, buildNotification())
  }

  private fun openAppPendingIntent(): PendingIntent {
    val launch = packageManager.getLaunchIntentForPackage(packageName)
      ?: Intent(Intent.ACTION_MAIN)
        .addCategory(Intent.CATEGORY_LAUNCHER)
        .setPackage(packageName)
    launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(
      this,
      0,
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun servicePendingIntent(action: String, requestCode: Int): PendingIntent {
    val intent = Intent(this, DhikrPlaybackService::class.java).setAction(action)
    return PendingIntent.getService(
      this,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun startForegroundCompat(notification: Notification) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  companion object {
    private const val CHANNEL_ID = "dhikr_session"
    private const val NOTIFICATION_ID = 4211

    const val MODE_SINGLE = "single"
    const val MODE_FLOW = "flow"

    const val ACTION_START = "expo.modules.dhikrplayback.START"
    const val ACTION_START_FLOW = "expo.modules.dhikrplayback.START_FLOW"
    const val ACTION_PAUSE = "expo.modules.dhikrplayback.PAUSE"
    const val ACTION_RESUME = "expo.modules.dhikrplayback.RESUME"
    const val ACTION_TOGGLE = "expo.modules.dhikrplayback.TOGGLE"
    const val ACTION_RESET = "expo.modules.dhikrplayback.RESET"
    const val ACTION_STOP = "expo.modules.dhikrplayback.STOP"
    const val ACTION_SKIP = "expo.modules.dhikrplayback.SKIP"
    const val ACTION_PREVIOUS = "expo.modules.dhikrplayback.PREVIOUS"

    fun start(context: Context, config: SessionConfig) {
      val intent = Intent(context, DhikrPlaybackService::class.java).apply {
        action = ACTION_START
        config.putExtras(this)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun startFlow(context: Context, config: FlowConfig) {
      val intent = Intent(context, DhikrPlaybackService::class.java).apply {
        action = ACTION_START_FLOW
        config.putExtras(this)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun command(context: Context, action: String) {
      val intent = Intent(context, DhikrPlaybackService::class.java).setAction(action)
      try {
        context.startService(intent)
      } catch (_: Exception) {
        // Starting a service from the background can be restricted; the UI is open
        // whenever these commands are sent, so this is a best-effort fallback.
      }
    }
  }
}
