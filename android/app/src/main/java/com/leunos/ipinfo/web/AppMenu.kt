package com.leunos.ipinfo.web

import android.webkit.WebMessage
import android.webkit.WebView
import androidx.core.net.toUri
import com.leunos.ipinfo.R
import org.json.JSONObject

/** These are local clicks, not app links, external intents or Android permissions. */
enum class AppMenuAction(val path: String) {
    RELOAD("reload"), DIAGNOSTICS("diagnostics"), SETTINGS("settings"), ABOUT("about"), UPDATE("update");

    companion object {
        const val PREFIX = "ipinfo-app://menu/v1/"

        fun from(url: String, document: String?, mainFrame: Boolean, gesture: Boolean, redirect: Boolean, method: String): AppMenuAction? {
            if (!mainFrame || !gesture || redirect || method != "GET" || !TrustedOrigin.isTrusted(document)) return null
            return entries.firstOrNull { url == PREFIX + it.path }
        }
    }
}

/**
 * The site owns navigation. Send only app-localised captions to the exact site origin, never a
 * message port or a JavaScript interface. Keep a native fallback for old or unhydrated documents.
 */
internal class AppMenu(private val view: WebView, private val changed: () -> Unit) {
    var integrated = false
        private set
    var fallback = false
        private set
    var overlay = false
        private set
    private var generation = 0
    private var loaded = false
    private var attempts = 0
    private val probe = Runnable { checkMenu() }

    var updateLabel: String? = null
        set(value) {
            if (value == field) return
            field = value
            if (loaded) offer()
        }

    fun reset() {
        generation++
        view.removeCallbacks(probe)
        loaded = false
        integrated = false
        fallback = false
        overlay = false
        attempts = 0
        changed()
    }

    fun committed() {
        loaded = true
        offer()
    }

    fun offer() {
        if (!loaded || !TrustedOrigin.isTrusted(view.url)) return
        val context = view.context
        val labels = JSONObject()
            .put("type", "ipinfo-menu-v1")
            .put("reload", context.getString(R.string.menu_reload))
            .put("diagnostics", context.getString(R.string.menu_diagnostics))
            .put("settings", context.getString(R.string.menu_settings))
            .put("about", context.getString(R.string.menu_about))
            .put("update", updateLabel)
        view.postWebMessage(WebMessage(labels.toString()), "https://${TrustedOrigin.HOST}".toUri())
        view.removeCallbacks(probe)
        view.postDelayed(probe, 200L)
    }

    /** Retry briefly when hydration trails WebView's page callbacks. No polling in steady state. */
    private fun checkMenu() {
        val document = generation
        view.evaluateJavascript(MENU_STATE) { result ->
            if (generation != document) return@evaluateJavascript
            integrated = result == "1"
            overlay = result == "2"
            if (!integrated && ++attempts < 4) {
                offer()
                return@evaluateJavascript
            }
            fallback = !integrated && !overlay
            changed()
        }
    }

    fun dismissOverlay(otherwise: () -> Unit) {
        if (!loaded || !TrustedOrigin.isTrusted(view.url)) return otherwise()
        val document = generation
        view.evaluateJavascript(DISMISS_OVERLAY) { result ->
            if (generation != document) return@evaluateJavascript
            if (result != "true") otherwise() else if (!integrated) checkMenu()
        }
    }

    private companion object {
        // The sidebar and the mobile sheet use the same group. The sidebar stays mounted on phones.
        const val MENU_STATE = """document.querySelector('[data-ipinfo-menu="v1"]') ? 1 :
            (document.querySelector('[role="dialog"][data-state="open"]') ? 2 : 0)"""
        // Radix handles Escape on the topmost dialog first (including the nested language picker).
        const val DISMISS_OVERLAY = """!!document.querySelector('[role="dialog"][data-state="open"]') &&
            !document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))"""
    }
}
