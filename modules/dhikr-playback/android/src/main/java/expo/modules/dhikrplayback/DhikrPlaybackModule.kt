package expo.modules.dhikrplayback

import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DhikrPlaybackModule : Module() {
  private val handler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("DhikrPlayback")

    Events("onSessionUpdate")

    OnCreate {
      SessionBus.listener = { snapshot ->
        handler.post {
          try {
            sendEvent("onSessionUpdate", snapshot)
          } catch (_: Exception) {
            // The JS runtime may be gone while the service keeps running.
          }
        }
      }
    }

    OnDestroy {
      SessionBus.listener = null
    }

    AsyncFunction("start") { config: Map<String, Any?> ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.start(context, SessionConfig.fromMap(config))
    }

    AsyncFunction("startFlow") { config: Map<String, Any?> ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.startFlow(context, FlowConfig.fromMap(config))
    }

    AsyncFunction("skip") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.command(context, DhikrPlaybackService.ACTION_SKIP)
    }

    AsyncFunction("previous") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.command(context, DhikrPlaybackService.ACTION_PREVIOUS)
    }

    AsyncFunction("pause") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.command(context, DhikrPlaybackService.ACTION_PAUSE)
    }

    AsyncFunction("resume") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.command(context, DhikrPlaybackService.ACTION_RESUME)
    }

    AsyncFunction("reset") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.command(context, DhikrPlaybackService.ACTION_RESET)
    }

    AsyncFunction("stop") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      DhikrPlaybackService.command(context, DhikrPlaybackService.ACTION_STOP)
    }

    AsyncFunction("getState") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("React context is not available")
      SessionBus.current(context)
    }
  }
}
