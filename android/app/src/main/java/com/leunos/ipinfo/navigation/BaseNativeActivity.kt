package com.leunos.ipinfo.navigation

import android.graphics.Rect
import android.os.Bundle
import android.view.View
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.leunos.ipinfo.IpInfoApplication
import com.leunos.ipinfo.R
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

    override fun onResume() {
        super.onResume()
        applyPageTransitions()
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

    /** Keep labels and values within one readable column, including in resizable windows. */
    protected fun applyEdgeToEdgeInsets(root: View, appBar: View, vararg contents: View) {
        val padding = contents.associateWith { view ->
            Rect(view.paddingLeft, view.paddingTop, view.paddingRight, view.paddingBottom)
        }
        val readingWidth = resources.getDimensionPixelSize(R.dimen.reading_width)
        var bars = Insets.NONE

        fun padContents() {
            val gutter = ((root.width - bars.left - bars.right - readingWidth) / 2).coerceAtLeast(0)
            for ((view, base) in padding) {
                view.setPadding(base.left + bars.left + gutter, base.top, base.right + bars.right + gutter, base.bottom + bars.bottom)
            }
        }

        root.addOnLayoutChangeListener { _, left, _, right, _, oldLeft, _, oldRight, _ ->
            if (right - left != oldRight - oldLeft) padContents()
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
            )
            appBar.setPadding(bars.left, bars.top, bars.right, 0)
            padContents()
            // Material feedback still needs the navigation bar inset at the bottom of this root.
            insets
        }
    }
}
