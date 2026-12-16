package com.leunos.ipinfo.navigation

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.net.toUri
import com.leunos.ipinfo.MainActivity
import com.leunos.ipinfo.diagnostics.NetworkDiagnosticsActivity
import com.leunos.ipinfo.settings.AboutActivity
import com.leunos.ipinfo.settings.SettingsActivity
import com.leunos.ipinfo.web.TrustedOrigin

/** Entry points between the website shell and the native screens. */
object AppNavigator {

    // A, B, A returns to the original A rather than growing an unbounded navigation stack.
    private const val REUSE = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP

    fun diagnostics(context: Context) =
        context.startActivity(Intent(context, NetworkDiagnosticsActivity::class.java).addFlags(REUSE))

    fun settings(context: Context, showUpdates: Boolean = false) =
        context.startActivity(
            Intent(context, SettingsActivity::class.java).addFlags(REUSE)
                .putExtra(SettingsActivity.SHOW_UPDATES, showUpdates),
        )

    fun about(context: Context) = context.startActivity(Intent(context, AboutActivity::class.java).addFlags(REUSE))

    /** Brings the existing website screen forward (no reload) and optionally opens a site path. */
    fun website(context: Context, path: String? = null) {
        val intent = Intent(context, MainActivity::class.java)
            .addFlags(REUSE)
        path?.let { intent.putExtra(MainActivity.EXTRA_OPEN_PATH, it) }
        context.startActivity(intent)
        // A launcher shortcut may have opened a native screen without a website underneath.
        if (context is BaseNativeActivity && context.isTaskRoot) context.finish()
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
