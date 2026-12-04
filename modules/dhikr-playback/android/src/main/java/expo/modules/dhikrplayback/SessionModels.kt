package expo.modules.dhikrplayback

import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

data class SessionConfig(
  val recordingId: String,
  val title: String,
  val filePath: String,
  val target: Int?,
  val intervalMs: Long,
  val speed: Float,
  val vibrate: Boolean,
) {
  fun toJson(): String = JSONObject().apply {
    put("recordingId", recordingId)
    put("title", title)
    put("filePath", filePath)
    if (target == null) put("target", JSONObject.NULL) else put("target", target)
    put("intervalMs", intervalMs)
    put("speed", speed)
    put("vibrate", vibrate)
  }.toString()

  fun putExtras(intent: Intent) {
    intent.putExtra("recordingId", recordingId)
    intent.putExtra("title", title)
    intent.putExtra("filePath", filePath)
    intent.putExtra("target", target ?: -1)
    intent.putExtra("intervalMs", intervalMs)
    intent.putExtra("speed", speed)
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
        speed = ((map["speed"] as? Number)?.toFloat() ?: 1f).coerceIn(1f, 2f),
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
        speed = intent.getFloatExtra("speed", 1f).coerceIn(1f, 2f),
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
          speed = json.optDouble("speed", 1.0).toFloat().coerceIn(1f, 2f),
          vibrate = json.optBoolean("vibrate", true),
        )
      } catch (_: Exception) {
        null
      }
    }
  }
}

/** One recording inside a flow. `repetitions == null` means unlimited. */
data class FlowStep(
  val recordingId: String,
  val title: String,
  val filePath: String,
  val repetitions: Int?,
  val intervalMs: Long,
  val speed: Float,
) {
  fun toJsonObject(): JSONObject = JSONObject().apply {
    put("recordingId", recordingId)
    put("title", title)
    put("filePath", filePath)
    if (repetitions == null) put("repetitions", JSONObject.NULL) else put("repetitions", repetitions)
    put("intervalMs", intervalMs)
    put("speed", speed)
  }

  companion object {
    fun fromJsonObject(json: JSONObject): FlowStep? {
      val id = json.optString("recordingId")
      val path = json.optString("filePath")
      if (id.isBlank() || path.isBlank()) return null
      val repetitions = if (json.isNull("repetitions")) {
        null
      } else {
        json.optInt("repetitions", 0).takeIf { it > 0 } ?: return null
      }
      return FlowStep(
        recordingId = id,
        title = json.optString("title"),
        filePath = path,
        repetitions = repetitions,
        intervalMs = json.optLong("intervalMs", 200L).coerceIn(0L, 3000L),
        speed = json.optDouble("speed", 1.0).toFloat().coerceIn(1f, 2f),
      )
    }

    fun fromMap(raw: Any?): FlowStep? {
      val map = raw as? Map<*, *> ?: return null
      fun value(key: String): Any? = map[key]
      val id = value("recordingId") as? String ?: return null
      val path = value("filePath") as? String ?: return null
      val repetitions = (value("repetitions") as? Number)?.toInt()?.takeIf { it > 0 }
        ?: return null
      val interval = (value("intervalMs") as? Number)?.toLong() ?: 200L
      return FlowStep(
        recordingId = id,
        title = value("title") as? String ?: "",
        filePath = path,
        repetitions = repetitions,
        intervalMs = interval.coerceIn(0L, 3000L),
        speed = ((value("speed") as? Number)?.toFloat() ?: 1f).coerceIn(1f, 2f),
      )
    }
  }
}

data class FlowConfig(
  val flowId: String,
  val title: String,
  val steps: List<FlowStep>,
  val vibrate: Boolean,
) {
  fun toJson(): String = JSONObject().apply {
    put("flowId", flowId)
    put("title", title)
    put("vibrate", vibrate)
    val array = JSONArray()
    steps.forEach { array.put(it.toJsonObject()) }
    put("steps", array)
  }.toString()

  fun putExtras(intent: Intent) {
    intent.putExtra("flowJson", toJson())
  }

  companion object {
    fun fromMap(map: Map<String, Any?>): FlowConfig {
      val flowId = map["flowId"] as? String
        ?: throw IllegalArgumentException("flowId is required")
      val rawItems = map["items"] as? List<*> ?: emptyList<Any?>()
      val steps = rawItems.mapNotNull { FlowStep.fromMap(it) }
      if (steps.isEmpty()) throw IllegalArgumentException("A flow needs at least one recording")
      return FlowConfig(
        flowId = flowId,
        title = map["title"] as? String ?: "",
        steps = steps,
        vibrate = map["vibrate"] as? Boolean ?: true,
      )
    }

    fun fromIntent(intent: Intent): FlowConfig? =
      fromJson(intent.getStringExtra("flowJson"))

    fun fromJson(raw: String?): FlowConfig? {
      if (raw.isNullOrBlank()) return null
      return try {
        val json = JSONObject(raw)
        val array = json.optJSONArray("steps") ?: return null
        val steps = mutableListOf<FlowStep>()
        for (index in 0 until array.length()) {
          val item = array.optJSONObject(index) ?: continue
          FlowStep.fromJsonObject(item)?.let { steps.add(it) }
        }
        if (steps.isEmpty()) return null
        FlowConfig(
          flowId = json.optString("flowId"),
          title = json.optString("title"),
          steps = steps,
          vibrate = json.optBoolean("vibrate", true),
        )
      } catch (_: Exception) {
        null
      }
    }
  }
}

fun flowTotalOf(steps: List<FlowStep>): Int? {
  if (steps.isEmpty()) return 0
  if (steps.any { it.repetitions == null }) return null
  return steps.sumOf { it.repetitions ?: 0 }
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
  val mode: String,
  val flowId: String?,
  val flowName: String,
  val itemIndex: Int,
  val itemCount: Int,
  val flowDone: Int,
  val flowTotal: Int?,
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
    "mode" to mode,
    "flowId" to flowId,
    "flowName" to flowName,
    "itemIndex" to itemIndex,
    "itemCount" to itemCount,
    "flowDone" to flowDone,
    "flowTotal" to flowTotal,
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
    flow: FlowConfig?,
    mode: String,
    status: String,
    count: Int,
    itemIndex: Int,
    flowDone: Int,
    ttsAvailable: Boolean = false,
  ) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().apply {
      if (config == null) remove("config") else putString("config", config.toJson())
      if (flow == null) remove("flow") else putString("flow", flow.toJson())
      putString("mode", mode)
      putString("status", status)
      putInt("count", count)
      putInt("itemIndex", itemIndex)
      putInt("flowDone", flowDone)
      putBoolean("ttsAvailable", ttsAvailable)
      apply()
    }
  }

  fun loadPersisted(context: Context): SessionSnapshot {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val mode = prefs.getString("mode", "single") ?: "single"
    val singleConfig = SessionConfig.fromJson(prefs.getString("config", null))
    val flowConfig = FlowConfig.fromJson(prefs.getString("flow", null))
    val status = prefs.getString("status", "idle") ?: "idle"
    val count = prefs.getInt("count", 0)
    val itemIndex = prefs.getInt("itemIndex", 0)
    val flowDone = prefs.getInt("flowDone", count)
    val ttsAvailable = prefs.getBoolean("ttsAvailable", false)

    if (mode == "flow" && flowConfig != null) {
      val index = itemIndex.coerceIn(0, flowConfig.steps.lastIndex)
      val step = flowConfig.steps[index]
      val doneBefore = flowConfig.steps.take(index).sumOf { it.repetitions ?: 0 }
      return SessionSnapshot(
        status = status,
        phase = "idle",
        count = count,
        target = step.repetitions,
        recordingId = step.recordingId,
        title = step.title,
        ttsAvailable = ttsAvailable,
        error = null,
        mode = "flow",
        flowId = flowConfig.flowId.takeIf { it.isNotBlank() },
        flowName = flowConfig.title,
        itemIndex = index,
        itemCount = flowConfig.steps.size,
        flowDone = doneBefore + count,
        flowTotal = flowTotalOf(flowConfig.steps),
      )
    }

    return SessionSnapshot(
      status = status,
      phase = "idle",
      count = count,
      target = singleConfig?.target,
      recordingId = singleConfig?.recordingId,
      title = singleConfig?.title ?: "",
      ttsAvailable = ttsAvailable,
      error = null,
      mode = "single",
      flowId = null,
      flowName = "",
      itemIndex = 0,
      itemCount = if (singleConfig != null) 1 else 0,
      flowDone = if (singleConfig != null) flowDone else 0,
      flowTotal = singleConfig?.target,
    )
  }
}
