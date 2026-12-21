package com.leunos.ipinfo.diagnostics

import android.content.BroadcastReceiver
import android.content.Context
import android.content.IntentFilter
import android.location.LocationManager
import android.net.wifi.WifiManager
import androidx.core.content.ContextCompat
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.MutableStateFlow
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.widget.PopupMenu
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.view.doOnNextLayout
import androidx.core.view.isVisible
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.snackbar.Snackbar
import com.leunos.ipinfo.IpInfoApplication
import com.leunos.ipinfo.R
import com.leunos.ipinfo.databinding.ActivityDiagnosticsBinding
import com.leunos.ipinfo.navigation.AppNavigator
import com.leunos.ipinfo.navigation.BaseNativeActivity
import com.leunos.ipinfo.ui.showPrompt
import com.leunos.ipinfo.util.ClipboardHelper
import kotlinx.coroutines.launch

/**
 * Native network diagnostics. Everything shown comes from Android's connectivity APIs on this device
 * and never leaves it. Reachable without the backend, so it stays useful when the website is not.
 */
class NetworkDiagnosticsActivity : BaseNativeActivity() {
    private lateinit var binding: ActivityDiagnosticsBinding
    private val graph get() = (application as IpInfoApplication).graph
    private val viewModel: DiagnosticsViewModel by viewModels {
        viewModelFactory { initializer { DiagnosticsViewModel(application, graph.diagnosticsServices.nearby) } }
    }
    private val presenter by lazy { DiagnosticsPresenter(this) }
    private val preferences get() = graph.preferences

    private val expanded = MutableStateFlow(false)
    private val accessChanges = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = refreshAccess()
    }
    private val adapter = DiagnosticsAdapter(::copy, ::onNoticeAction)
    private var sections = emptyList<DiagnosticsRow.Header>()

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { refreshAccess() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        expanded.value = savedInstanceState?.getBoolean("expanded") ?: false
        binding = ActivityDiagnosticsBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setUpNavigation(binding.nativeBar)
        binding.nativeBar.actionRefresh.apply {
            isVisible = true
            setOnClickListener {
                viewModel.refresh()
                refreshAccess()
            }
        }
        binding.nativeBar.actionSections.setOnClickListener { anchor ->
            val popup = PopupMenu(this, anchor)
            for (section in sections) {
                popup.menu.add(section.title).setOnMenuItemClickListener {
                    jumpTo(section.id)
                    true
                }
            }
            popup.show()
        }
        applyEdgeToEdgeInsets(binding.root, binding.appBar, binding.list, binding.loading)

        binding.list.layoutManager = LinearLayoutManager(this)
        binding.list.adapter = adapter
        binding.list.addItemDecoration(DiagnosticsPanels(this, adapter))
        binding.list.itemAnimator = null

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch {
                    viewModel.refreshCompleted.collect {
                        Snackbar.make(binding.root, R.string.diag_refreshed, Snackbar.LENGTH_SHORT).show()
                    }
                }
                combine(viewModel.presentation, viewModel.nearby, expanded) { state, scan, details ->
                    state?.let { screenRows(this@NetworkDiagnosticsActivity, presenter, it.model, scan, details, it.access) }
                }.collect { rows ->
                    if (rows != null) adapter.submitList(rows) {
                        binding.loading.isVisible = false
                        sections = adapter.currentList.filterIsInstance<DiagnosticsRow.Header>()
                        binding.nativeBar.actionSections.isVisible = sections.size > 1
                    }
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean("expanded", expanded.value) // no scan observations or identifiers
    }

    override fun onStart() {
        super.onStart()
        ContextCompat.registerReceiver(this, accessChanges, IntentFilter().apply {
            addAction(LocationManager.MODE_CHANGED_ACTION)
            addAction(WifiManager.WIFI_STATE_CHANGED_ACTION)
        }, ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    override fun onStop() {
        unregisterReceiver(accessChanges)
        viewModel.clearNearby()
        adapter.submitList(emptyList())
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        refreshAccess()
    }

    private fun jumpTo(id: String) {
        // Network changes can reorder or remove sections while the menu is open.
        val index = adapter.currentList.indexOfFirst { it is DiagnosticsRow.Header && it.id == id }
        if (index < 0) return
        val list = binding.list
        list.stopScroll()
        (list.layoutManager as LinearLayoutManager).scrollToPositionWithOffset(index, 0)
        if (!list.isInTouchMode) list.doOnNextLayout {
            if (adapter.currentList.getOrNull(index)?.id == id) {
                list.findViewHolderForAdapterPosition(index)?.itemView?.requestFocus()
            }
        }
    }

    private fun refreshAccess() {
        viewModel.updateAccess(graph.diagnosticsServices.access(this, preferences.locationPermissionRequested))
    }

    private fun copy(row: DiagnosticsRow.Field) {
        val text = row.copyText ?: return
        val needsConfirmation = ClipboardHelper.copy(this, row.label, text, row.sensitive)
        if (needsConfirmation) Snackbar.make(binding.root, R.string.copied_to_clipboard, Snackbar.LENGTH_SHORT).show()
    }

    private fun onNoticeAction(action: NoticeAction) {
        when (action) {
            NoticeAction.SCAN_NEARBY -> {
                refreshAccess()
                viewModel.requestNearby()
            }
            NoticeAction.TOGGLE_DETAILS -> expanded.value = !expanded.value
            NoticeAction.REQUEST_LOCATION_PERMISSION -> explainThenRequestLocation()
            NoticeAction.OPEN_APP_SETTINGS ->
                openSystemScreen(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
            NoticeAction.OPEN_LOCATION_SETTINGS -> openSystemScreen(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
            NoticeAction.OPEN_PUBLIC_IP_CHECK -> AppNavigator.website(this, "/")
        }
    }

    private fun openSystemScreen(intent: Intent) {
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            Snackbar.make(binding.root, R.string.settings_screen_unavailable, Snackbar.LENGTH_SHORT).show()
        } catch (_: SecurityException) {
            Snackbar.make(binding.root, R.string.settings_screen_unavailable, Snackbar.LENGTH_SHORT).show()
        }
    }

    /** Short explanation first; the system dialog only appears after the user agrees. */
    private fun explainThenRequestLocation() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.diag_permission_title)
            .setMessage(R.string.diag_permission_message)
            .setPositiveButton(R.string.action_continue) { _, _ ->
                preferences.locationPermissionRequested = true
                permissionLauncher.launch(DiagnosticsPermissions.RUNTIME_PERMISSIONS)
            }
            .setNegativeButton(R.string.action_not_now, null)
            .showPrompt()
    }
}
