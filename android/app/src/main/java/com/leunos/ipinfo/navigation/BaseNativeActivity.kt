package com.leunos.ipinfo.navigation

import android.os.Bundle
import android.view.View
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.leunos.ipinfo.IpInfoApplication
import com.leunos.ipinfo.databinding.ViewNativeBarBinding
import com.leunos.ipinfo.web.ThemeSampler

/** Native tools share the site's header and the last observed site theme, even when offline. */
abstract class BaseNativeActivity : AppCompatActivity() {
    internal var websiteHandoffInFlight = false

    override fun onCreate(savedInstanceState: Bundle?) {
        val background = (application as IpInfoApplication).graph.preferences.lastWebBackground
        if (background != 0) {
            delegate.localNightMode = if (ThemeSampler.isLight(background)) {
                AppCompatDelegate.MODE_NIGHT_NO
            } else {
                AppCompatDelegate.MODE_NIGHT_YES
            }
        }
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
    }

    protected fun setUpNavigation(bar: ViewNativeBarBinding) {
        bar.brand.setOnClickListener { AppNavigator.website(this, "/") }
        bar.openNavigation.setOnClickListener {
            val manager = supportFragmentManager
            if (!manager.isStateSaved && manager.findFragmentByTag(NativeMenuSheet.TAG) == null) {
                NativeMenuSheet().showNow(manager, NativeMenuSheet.TAG)
            }
        }
        for (button in listOf(bar.openNavigation, bar.actionRefresh, bar.actionSections)) {
            button.tooltipText = button.contentDescription
        }
    }

    /**
     * Pads the app bar by the status bar / cutout insets and the scrolling content by the navigation
     * bar inset, keeping the content's own padding.
     */
    protected fun applyEdgeToEdgeInsets(root: View, appBar: View, scrollingContent: View) {
        val basePadding = intArrayOf(
            scrollingContent.paddingLeft,
            scrollingContent.paddingTop,
            scrollingContent.paddingRight,
            scrollingContent.paddingBottom,
        )
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
            )
            appBar.setPadding(bars.left, bars.top, bars.right, 0)
            scrollingContent.setPadding(
                basePadding[0] + bars.left,
                basePadding[1],
                basePadding[2] + bars.right,
                basePadding[3] + bars.bottom,
            )
            WindowInsetsCompat.CONSUMED
        }
    }
}
