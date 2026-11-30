package expo.modules.dhikrplayback

import android.content.Context
import android.content.Intent
import org.json.JSONObject

data class SessionConfig(
  val recordingId: String,
  val title: String,
  val filePath: String,
  val target: Int?,
  val intervalMs: Long,
  val vibrate: Boolean,
) {
  fun toJson(): String = JSONObject().apply {
    put("recordingId", recordingId)
    put("title", title)
    put("filePath", filePath)
    if (target == null) put("target", JSONObject.NULL) else put("target", target)
    put("intervalMs", intervalMs)
    put("vibrate", vibrate)
  }.toString()

  fun putExtras(intent: Intent) {
    intent.putExtra("recordingId", recordingId)
    intent.putExtra("title", title)
    intent.putExtra("filePath", filePath)
    intent.putExtra("target", target ?: -1)
    intent.putExtra("intervalMs", intervalMs)
    intent.putExtra("vibrate", vibrate)
  }

  companion object {
    fun fromMap(map: Map<String, Any?>): SessionConfig {
      val id = map["recordingId"] as? String
        ?: throw IllegalArgumentException("recordingId is required")
      val path = map["filePath"] as? String
        ?: throw IllegalArgumentException("filePath is required")
      val target = (map["target"] as? Number)?.toInt()?.takeIf { it > 0 }
      val interval = (map["intervalMs"] as? Number)?.toLong() ?: 200L
      return SessionConfig(
        recordingId = id,
        title = map["title"] as? String ?: "",
        filePath = path,
        target = target,
        intervalMs = interval.coerceIn(0L, 3000L),
        vibrate = map["vibrate"] as? Boolean ?: true,
      )
    }

    fun fromIntent(intent: Intent): SessionConfig? {
      val id = intent.getStringExtra("recordingId") ?: return null
      val path = intent.getStringExtra("filePath") ?: return null
      val rawTarget = intent.getIntExtra("target", -1)
      return SessionConfig(
        recordingId = id,
        title = intent.getStringExtra("title") ?: "",
        filePath = path,
        target = rawTarget.takeIf { it > 0 },
        intervalMs = intent.getLongExtra("intervalMs", 200L).coerceIn(0L, 3000L),
        vibrate = intent.getBooleanExtra("vibrate", true),
      )
    }

    fun fromJson(raw: String?): SessionConfig? {
      if (raw.isNullOrBlank()) return null
      return try {
        val json = JSONObject(raw)
        val path = json.optString("filePath")
        if (path.isBlank()) return null
        val target = if (json.isNull("target")) null else json.optInt("target", -1).takeIf { it > 0 }
        SessionConfig(
          recordingId = json.optString("recordingId"),
          title = json.optString("title"),
          filePath = path,
          target = target,
          intervalMs = json.optLong("intervalMs", 200L).coerceIn(0L, 3000L),
          vibrate = json.optBoolean("vibrate", true),
        )
      } catch (_: Exception) {
        null
      }
    }
  }
}

data class SessionSnapshot(
  val status: String,
  val phase: String,
  val count: Int,
  val target: Int?,
  val recordingId: String?,
  val title: String,
  val ttsAvailable: Boolean,
  val error: String?,
) {
  fun toMap(): Map<String, Any?> = mapOf(
    "status" to status,
    "phase" to phase,
    "count" to count,
    "target" to target,
    "recordingId" to recordingId,
    "title" to title,
    "ttsAvailable" to ttsAvailable,
    "error" to error,
  )
}

object SessionBus {
  private const val PREFS = "dhikr_session"

  @Volatile
  var listener: ((Map<String, Any?>) -> Unit)? = null

  @Volatile
  var live: SessionSnapshot? = null

  @Volatile
  var serviceRunning: Boolean = false

  fun publish(snapshot: SessionSnapshot) {
    live = snapshot
    listener?.invoke(snapshot.toMap())
  }

  fun current(context: Context): Map<String, Any?> {
    val liveSnapshot = if (serviceRunning) live else null
    if (liveSnapshot != null) {
      return liveSnapshot.toMap()
    }
    val persisted = loadPersisted(context)
    // A "playing" record without a live service means the OS stopped us.
    val safeStatus = if (persisted.status == "playing") "paused" else persisted.status
    return persisted.copy(status = safeStatus).toMap()
  }

  fun persist(
    context: Context,
    config: SessionConfig?,
    status: String,
    count: Int,
    ttsAvailable: Boolean,
  ) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().apply {
      if (config == null) remove("config") else putString("config", config.toJson())
      putString("status", status)
      putInt("count", count)
      putBoolean("ttsAvailable", ttsAvailable)
      apply()
    }
  }

  fun loadPersisted(context: Context): SessionSnapshot {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val config = SessionConfig.fromJson(prefs.getString("config", null))
    return SessionSnapshot(
      status = prefs.getString("status", "idle") ?: "idle",
      phase = "idle",
      count = prefs.getInt("count", 0),
      target = config?.target,
      recordingId = config?.recordingId,
      title = config?.title ?: "",
      ttsAvailable = prefs.getBoolean("ttsAvailable", false),
      error = null,
    )
  }
}
