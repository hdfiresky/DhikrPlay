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
  private var count = 0
  private var config: SessionConfig? = null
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

  override fun onCreate() {
    super.onCreate()
    SessionBus.serviceRunning = true
    createNotificationChannel()
    vibrator = getSystemService(Vibrator::class.java)
    createMediaSession()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action != ACTION_START) {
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
    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    releasePlayer()

    config = cfg
    count = 0
    status = Status.PLAYING
    phase = Phase.CLIP
    errorMessage = null

    acquireWakeLock()
    requestAudioFocus()
    mediaSession?.isActive = true
    updateMediaSession(PlaybackState.STATE_PLAYING)
    publishAndPersist()
    updateNotification()
    android.util.Log.d(
      "DhikrPlayback",
      "clip=${cfg.filePath} bytes=${java.io.File(cfg.filePath).length()} intervalMs=${cfg.intervalMs} target=${cfg.target}",
    )
    handler.postDelayed({ playClip() }, 250)
  }

  private fun playClip() {
    val cfg = config ?: return
    if (status != Status.PLAYING) return

    phase = Phase.CLIP
    val token = cycleToken + 1
    cycleToken = token
    publishAndPersist()
    updateNotification()

    releasePlayer()
    try {
      val mp = MediaPlayer()
      mp.setAudioAttributes(clipAttributes)
      mp.setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
      mp.setDataSource(cfg.filePath)
      mp.setOnPreparedListener { prepared ->
        if (token == cycleToken && status == Status.PLAYING && phase == Phase.CLIP) {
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
    val cfg = config ?: return
    count += 1
    if (cfg.vibrate) vibrateTick()
    // Persist the count immediately so a crash cannot lose it.
    persist()
    publish()
    updateNotification()

    val final = cfg.target != null && count >= cfg.target!!
    if (final) {
      completeSession()
    } else {
      startGap()
    }
  }

  private fun startGap() {
    if (status != Status.PLAYING) return
    phase = Phase.GAP
    publishAndPersist()
    updateNotification()
    handler.postDelayed({
      if (status == Status.PLAYING && phase == Phase.GAP) {
        playClip()
      }
    }, config?.intervalMs ?: 200L)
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
    if (config?.vibrate == true) vibrateCompletion()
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
      val cfg = config ?: return
      beginSession(cfg)
      return
    }
    if (status != Status.PAUSED) return
    val cfg = config ?: run {
      status = Status.IDLE
      stopSelf()
      return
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

  private fun resetSession() {
    cycleToken += 1
    handler.removeCallbacksAndMessages(null)
    releasePlayer()
    status = Status.IDLE
    phase = Phase.IDLE
    count = 0
    config = null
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
    val cfg = SessionConfig.fromJson(prefs.getString("config", null)) ?: return
    val mapped = when (prefs.getString("status", "idle")) {
      "playing" -> Status.PLAYING
      "paused" -> Status.PAUSED
      "completed" -> Status.COMPLETED
      "error" -> Status.ERROR
      else -> Status.IDLE
    }
    if (mapped == Status.IDLE) return
    config = cfg
    count = prefs.getInt("count", 0)
    status = mapped
    phase = Phase.IDLE
  }

  private fun restoreIfNeeded() {
    val prefs = getSharedPreferences("dhikr_session", Context.MODE_PRIVATE)
    val savedStatus = prefs.getString("status", "idle")
    val savedConfig = SessionConfig.fromJson(prefs.getString("config", null))

    if (savedStatus == "playing" && savedConfig != null && java.io.File(savedConfig.filePath).exists()) {
      config = savedConfig
      count = prefs.getInt("count", 0)
      if (savedConfig.target != null && count >= savedConfig.target!!) {
        count = savedConfig.target!!
        status = Status.COMPLETED
        phase = Phase.IDLE
        persist()
        publish()
        stopSelf()
        return
      }
      status = Status.PLAYING
      phase = Phase.CLIP
      acquireWakeLock()
      requestAudioFocus()
      mediaSession?.isActive = true
      updateMediaSession(PlaybackState.STATE_PLAYING)
      startForegroundCompat(buildNotification())
      publishAndPersist()
      handler.postDelayed({ playClip() }, 500)
    } else {
      SessionBus.publish(SessionBus.loadPersisted(this))
      stopSelf()
    }
  }

  // ------------------------------------------------------------ persistence

  private fun snapshot(): SessionSnapshot = SessionSnapshot(
    status = status.wire,
    phase = phase.wire,
    count = count,
    target = config?.target,
    recordingId = config?.recordingId,
    title = config?.title ?: "",
    ttsAvailable = false,
    error = errorMessage,
  )

  private fun publish() {
    SessionBus.publish(snapshot())
  }

  private fun persist() {
    SessionBus.persist(this, config, status.wire, count, false)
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
      })
      isActive = false
    }
  }

  private fun updateMediaSession(state: Int) {
    val session = mediaSession ?: return
    val cfg = config
    session.setMetadata(
      MediaMetadata.Builder()
        .putString(MediaMetadata.METADATA_KEY_TITLE, cfg?.title ?: "Dhikr")
        .putString(MediaMetadata.METADATA_KEY_ARTIST, "DhikrPlay")
        .build()
    )
    session.setPlaybackState(
      PlaybackState.Builder()
        .setActions(
          PlaybackState.ACTION_PLAY or
            PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or
            PlaybackState.ACTION_STOP
        )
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

  private fun buildNotification(): Notification {
    val title = config?.title?.takeIf { it.isNotBlank() } ?: "Dhikr"
    val target = config?.target
    val counter = if (target != null) "$count / $target" else "$count · no limit"
    val subtitle = when (status) {
      Status.PLAYING -> "Playing"
      Status.PAUSED -> "Paused"
      Status.COMPLETED -> "Completed"
      Status.ERROR -> errorMessage ?: "Error"
      Status.IDLE -> "Ready"
    }

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      Notification.Builder(this)
    }

    builder
      .setContentTitle(title)
      .setContentText("$counter · $subtitle")
      .setSmallIcon(R.drawable.ic_stat_dhikr)
      .setContentIntent(openAppPendingIntent())
      .setOngoing(status == Status.PLAYING || status == Status.PAUSED)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setCategory(Notification.CATEGORY_TRANSPORT)

    when (status) {
      Status.PLAYING -> builder.addAction(
        android.R.drawable.ic_media_pause,
        "Pause",
        servicePendingIntent(ACTION_TOGGLE, 1),
      )
      Status.PAUSED -> builder.addAction(
        android.R.drawable.ic_media_play,
        "Resume",
        servicePendingIntent(ACTION_TOGGLE, 1),
      )
      else -> Unit
    }
    builder.addAction(
      android.R.drawable.ic_menu_close_clear_cancel,
      "Stop",
      servicePendingIntent(ACTION_RESET, 2),
    )

    mediaSession?.let { session ->
      val compact =
        if (status == Status.PLAYING || status == Status.PAUSED) intArrayOf(0, 1)
        else intArrayOf(0)
      builder.setStyle(
        Notification.MediaStyle()
          .setMediaSession(session.sessionToken)
          .setShowActionsInCompactView(*compact)
      )
    }

    return builder.build()
  }

  private fun updateNotification() {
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

    const val ACTION_START = "expo.modules.dhikrplayback.START"
    const val ACTION_PAUSE = "expo.modules.dhikrplayback.PAUSE"
    const val ACTION_RESUME = "expo.modules.dhikrplayback.RESUME"
    const val ACTION_TOGGLE = "expo.modules.dhikrplayback.TOGGLE"
    const val ACTION_RESET = "expo.modules.dhikrplayback.RESET"
    const val ACTION_STOP = "expo.modules.dhikrplayback.STOP"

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
