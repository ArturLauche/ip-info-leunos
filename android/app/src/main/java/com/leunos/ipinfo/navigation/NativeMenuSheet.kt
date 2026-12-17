package com.leunos.ipinfo.navigation

import android.content.Context
import android.graphics.Rect
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.doOnPreDraw
import androidx.core.view.isVisible
import androidx.fragment.app.DialogFragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.google.android.material.sidesheet.SideSheetDialog
import com.leunos.ipinfo.IpInfoApplication
import com.leunos.ipinfo.R
import com.leunos.ipinfo.databinding.SheetNativeNavigationBinding
import com.leunos.ipinfo.diagnostics.NetworkDiagnosticsActivity
import com.leunos.ipinfo.settings.AboutActivity
import com.leunos.ipinfo.settings.SettingsActivity
import com.leunos.ipinfo.updates.UpdatePhase
import com.leunos.ipinfo.updates.UpdateRepository
import kotlinx.coroutines.launch

/** Offline counterpart of components/shell/nav-config.ts. No WebView or page-supplied routes. */
class NativeMenuSheet : DialogFragment(R.layout.sheet_native_navigation) {
    override fun onCreateDialog(savedInstanceState: Bundle?) =
        SideSheetDialog(requireContext(), R.style.ThemeOverlay_IPInfo_Navigation).apply {
            setFitsSystemWindows(false)
            setOnKeyListener { _, key, event ->
                if (key != KeyEvent.KEYCODE_ESCAPE) return@setOnKeyListener false
                if (event.action == KeyEvent.ACTION_UP) cancel()
                true
            }
        }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        val b = SheetNativeNavigationBinding.bind(view)
        val host = requireActivity()
        val updates = (host.application as IpInfoApplication).graph.updates
        ViewCompat.setOnApplyWindowInsetsListener(view) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        fun View.destination(active: Boolean = false, go: () -> Unit) {
            isSelected = active
            if (active && savedInstanceState == null) {
                doOnPreDraw { row ->
                    val bounds = Rect()
                    row.getDrawingRect(bounds)
                    with(b.navigationScroll) {
                        offsetDescendantRectToMyCoords(row, bounds)
                        if (bounds.bottom > height) scrollTo(0, bounds.centerY() - height / 2)
                    }
                    if (!row.isInTouchMode) row.requestFocus()
                }
            }
            setOnClickListener {
                if (isStateSaved) return@setOnClickListener
                dismiss()
                if (!active) go()
            }
        }

        b.closeNavigation.setOnClickListener { dismiss() }
        b.resumeWebsite.destination { AppNavigator.website(host) }
        b.navHome.destination { AppNavigator.website(host, "/") }
        b.navCheck.destination { AppNavigator.website(host, "/check") }
        b.navAsn.destination { AppNavigator.website(host, "/asn") }
        b.navPing.destination { AppNavigator.website(host, "/ping") }
        b.navDns.destination { AppNavigator.website(host, "/dns") }
        b.navWhois.destination { AppNavigator.website(host, "/whois") }
        b.navCdn.destination { AppNavigator.website(host, "/cdn") }
        b.navReputation.destination { AppNavigator.website(host, "/reputation") }
        b.navDiagnostics.destination(host is NetworkDiagnosticsActivity) { AppNavigator.diagnostics(host) }
        b.navSettings.destination(host is SettingsActivity) { AppNavigator.settings(host) }
        b.navAbout.destination(host is AboutActivity) { AppNavigator.about(host) }
        b.navUpdate.destination {
            if (updates.menuUpdateLabel(host) != null) AppNavigator.settings(host, showUpdates = true)
        }

        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
                updates.state.collect {
                    val label = updates.menuUpdateLabel(host)
                    b.navUpdate.isVisible = label != null
                    b.navUpdate.text = label
                }
            }
        }
    }

    companion object {
        const val TAG = "native_navigation"
    }
}

internal fun UpdateRepository.menuUpdateLabel(context: Context): String? {
    val current = state.value
    if (!updaterEnabled || current.phase == UpdatePhase.IDLE) return null
    return current.candidate?.let { context.getString(R.string.menu_update_available, it.metadata.versionName) }
}
