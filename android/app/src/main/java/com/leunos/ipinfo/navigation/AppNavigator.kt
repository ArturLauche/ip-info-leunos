package com.leunos.ipinfo.navigation

import android.app.Activity
import android.app.ActivityManager
import android.app.Application
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.core.net.toUri
import com.leunos.ipinfo.MainActivity
import com.leunos.ipinfo.diagnostics.NetworkDiagnosticsActivity
import com.leunos.ipinfo.settings.AboutActivity
import com.leunos.ipinfo.settings.SettingsActivity
import com.leunos.ipinfo.web.TrustedOrigin
import java.lang.ref.WeakReference
import java.util.UUID

/** Entry points between the website shell and the native screens. */
object AppNavigator {

    // A, B, A returns to the original A rather than growing an unbounded navigation stack.
    private const val REUSE = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP

    private val nativeScreens = setOf(
        NetworkDiagnosticsActivity::class.java.name,
        SettingsActivity::class.java.name,
        AboutActivity::class.java.name,
    )

    fun diagnostics(context: Context) =
        context.startActivity(context.nativeIntent(NetworkDiagnosticsActivity::class.java))

    fun settings(context: Context, showUpdates: Boolean = false) =
        context.startActivity(context.nativeIntent(SettingsActivity::class.java)
            .putExtra(SettingsActivity.SHOW_UPDATES, showUpdates))

    fun about(context: Context) = context.startActivity(context.nativeIntent(AboutActivity::class.java))

    private fun Context.nativeIntent(destination: Class<out BaseNativeActivity>): Intent {
        val root = (this as? Activity)?.currentTask()?.baseActivity
        // An older native-first task can hold a WebView above the native destination.
        val flags = if (root == ComponentName(this, MainActivity::class.java)) REUSE
        else Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP
        return Intent(this, destination).addFlags(flags)
    }

    /** Brings the existing website screen forward (no reload) and optionally opens a site path. */
    fun website(activity: Activity, path: String? = null) {
        if (activity is BaseNativeActivity && activity.websiteHandoffInFlight) return
        val target = ComponentName(activity, MainActivity::class.java)
        val intent = Intent.makeMainActivity(target).addFlags(REUSE)
        path?.let { intent.putExtra(MainActivity.EXTRA_OPEN_PATH, it) }

        val before = activity.currentTask()?.takeIf {
            val root = it.baseActivity
            it.topActivity == activity.componentName &&
                root != null && root.packageName == activity.packageName && root.className in nativeScreens
        }
        val handoff = if (activity is BaseNativeActivity && before != null) {
            WebsiteHandoff(activity, before, intent)
        } else null
        try {
            activity.startActivity(intent)
        } catch (e: RuntimeException) {
            handoff?.cancel()
            throw e
        }
    }

    /** Opens a web link in the user's browser. Returns false if no browser can handle it. */
    fun openInBrowser(context: Context, url: String): Boolean = try {
        val intent = Intent(Intent.ACTION_VIEW, url.toUri())
            .addCategory(Intent.CATEGORY_BROWSABLE)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
    } catch (e: ActivityNotFoundException) {
        false
    }

    fun composeMail(context: Context, mailto: String): Boolean = try {
        context.startActivity(Intent(Intent.ACTION_SENDTO, mailto.toUri()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    } catch (e: ActivityNotFoundException) {
        false
    }

    fun openExternal(context: Context, url: String, kind: TrustedOrigin.ExternalKind): Boolean = when (kind) {
        TrustedOrigin.ExternalKind.WEB -> openInBrowser(context, url)
        TrustedOrigin.ExternalKind.MAIL -> composeMail(context, url)
    }
}

/** Android 10 can report the old top activity until the new one has actually resumed. */
private class WebsiteHandoff(
    source: BaseNativeActivity,
    private val before: ActivityManager.RecentTaskInfo,
    intent: Intent,
) : Application.ActivityLifecycleCallbacks {
    private val owner = WeakReference(source)
    private val application = source.application
    private val token = UUID.randomUUID().toString()
    private val handler = Handler(Looper.getMainLooper())
    private val timeout = Runnable { cancel() }
    private val deadline = SystemClock.elapsedRealtime() + TIMEOUT_MS
    private var created: WeakReference<MainActivity>? = null
    private var active = true

    init {
        source.websiteHandoffInFlight = true
        intent.putExtra(EXTRA_HANDOFF, token)
        application.registerActivityLifecycleCallbacks(this)
        handler.postDelayed(timeout, TIMEOUT_MS)
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
        if (activity is MainActivity && activity.taskId == before.taskId && savedInstanceState == null &&
            activity.intent.getStringExtra(EXTRA_HANDOFF) == token
        ) created = WeakReference(activity)
    }

    override fun onActivityPostResumed(activity: Activity) {
        if (!active || activity.taskId != before.taskId) return
        cancel()
        if (activity !is MainActivity || activity.intent.getStringExtra(EXTRA_HANDOFF) != token) return
        activity.intent.removeExtra(EXTRA_HANDOFF)
        if (created?.get() !== activity || activity.isFinishing || SystemClock.elapsedRealtime() >= deadline) return

        val source = owner.get() ?: return
        if (source.isFinishing || source.isDestroyed || source.taskId != before.taskId) return
        val after = activity.currentTask()
        if (after?.topActivity == activity.componentName && after.baseActivity == before.baseActivity &&
            after.numActivities == before.numActivities + 1
        ) source.finishAffinity()
    }

    fun cancel() {
        if (!active) return
        active = false
        owner.get()?.websiteHandoffInFlight = false
        application.unregisterActivityLifecycleCallbacks(this)
        handler.removeCallbacks(timeout)
    }

    override fun onActivityDestroyed(activity: Activity) {
        if (activity === owner.get()) cancel()
    }

    override fun onActivityResumed(activity: Activity) = Unit
    override fun onActivityStarted(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivityStopped(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

    private companion object {
        const val EXTRA_HANDOFF = "com.leunos.ipinfo.extra.WEBSITE_HANDOFF"
        const val TIMEOUT_MS = 15_000L
    }
}

private fun Activity.currentTask(): ActivityManager.RecentTaskInfo? {
    val id = taskId
    return getSystemService(ActivityManager::class.java)?.appTasks?.asSequence()
        ?.mapNotNull { task ->
            try {
                task.taskInfo
            } catch (_: IllegalArgumentException) {
                null // The recents entry may have disappeared since we listed it.
            }
        }
        ?.firstOrNull { it.taskId == id }
}
