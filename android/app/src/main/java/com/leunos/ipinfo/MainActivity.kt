package com.leunos.ipinfo

import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.net.ConnectivityManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.graphics.drawable.toDrawable
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.google.android.material.snackbar.Snackbar
import com.leunos.ipinfo.databinding.ActivityMainBinding
import com.leunos.ipinfo.navigation.AppNavigator
import com.leunos.ipinfo.updates.UpdatePhase
import com.leunos.ipinfo.updates.UpdateRepository
import com.leunos.ipinfo.util.NetworkReturnWatcher
import com.leunos.ipinfo.web.AppMenu
import com.leunos.ipinfo.web.AppMenuAction
import com.leunos.ipinfo.web.ChromePalette
import com.leunos.ipinfo.web.LoadError
import com.leunos.ipinfo.web.PageRecovery
import com.leunos.ipinfo.web.PageRecovery.Problem
import com.leunos.ipinfo.web.ShellChromeClient
import com.leunos.ipinfo.web.ShellWebViewClient
import com.leunos.ipinfo.web.ThemeSampler
import com.leunos.ipinfo.web.TrustedOrigin
import com.leunos.ipinfo.web.WebViewConfigurator
import kotlinx.coroutines.launch

/**
 * Hosts the production website and integrates native actions into its navigation.
 * The activity handles configuration changes itself, so rotation, dark mode and font scale
 * changes never reload the page.
 */
class MainActivity : AppCompatActivity(), ShellWebViewClient.Host {

    private lateinit var binding: ActivityMainBinding
    private var webView: WebView? = null
    private var appMenu: AppMenu? = null
    private lateinit var client: ShellWebViewClient
    private val graph get() = (application as IpInfoApplication).graph
    private val handler = Handler(Looper.getMainLooper())

    private var splashReady = false
    private val recovery = PageRecovery()
    private val retryTimeout = Runnable {
        recovery.releaseRetry()
        renderRetry()
    }
    private var lastTrustedUrl: String = TrustedOrigin.HOME_URL
    private var palette = ChromePalette.forBackground(ChromePalette.DEFAULT_BACKGROUND)
    private var imeVisible = false
    private var hiddenByScroll = false
    private var bannerShownForVersionCode = 0

    private lateinit var networkReturnWatcher: NetworkReturnWatcher

    private val backCallback = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() {
            val view = webView ?: return
            val menu = appMenu ?: return
            menu.dismissOverlay {
                if (view.canGoBack()) {
                    if (recovery.problem != null) navigationRequested()
                    view.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    updateBackCallback()
                }
            }
        }
    }
    private val sampleTheme = Runnable { sampleThemeNow() }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )
        window.isNavigationBarContrastEnforced = false

        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        splash.setKeepOnScreenCondition { !splashReady }
        handler.postDelayed({ splashReady = true }, SPLASH_MAX_MS)

        networkReturnWatcher = NetworkReturnWatcher(getSystemService(ConnectivityManager::class.java)) {
            if (recovery.observeNetwork(isStarted()) && graph.networkStatus.isValidated()) retry()
        }

        val remembered = graph.preferences.lastWebBackground
        applyPalette(ChromePalette.forBackground(if (remembered != 0) remembered else ChromePalette.DEFAULT_BACKGROUND))

        applyInsets()
        onBackPressedDispatcher.addCallback(this, backCallback)
        setUpControls()
        createWebView(savedInstanceState?.getBundle(KEY_WEB_STATE), initialUrl(intent))
        observeUpdates()
    }

    // ------------------------------------------------------------------ setup

    private fun applyInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            imeVisible = insets.isVisible(WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            updateMenuButton()
            WindowInsetsCompat.CONSUMED
        }
    }

    private fun setUpControls() {
        binding.menuButton.setOnClickListener {
            appMenu?.dismissOverlay {
                if (appMenu?.integrated != true && !supportFragmentManager.isStateSaved &&
                    supportFragmentManager.findFragmentByTag(QuickMenuSheet.TAG) == null
                ) QuickMenuSheet().show(supportFragmentManager, QuickMenuSheet.TAG)
            }
        }
        with(binding.offlinePanel) {
            root.addOnLayoutChangeListener { _, left, _, right, _, oldLeft, _, oldRight, _ ->
                if (right - left != oldRight - oldLeft) layoutOfflineContent()
            }
            retryButton.setOnClickListener { retry() }
            diagnosticsButton.setOnClickListener { AppNavigator.diagnostics(this@MainActivity) }
            settingsButton.setOnClickListener { AppNavigator.settings(this@MainActivity) }
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun createWebView(state: Bundle?, url: String) {
        val view = try {
            WebView(this)
        } catch (e: RuntimeException) {
            // No usable WebView provider (for example while it is being updated).
            recovery.webViewUnavailable()
            renderProblem()
            return
        }
        WebViewConfigurator.apply(view, BuildConfig.DEBUG)
        client = ShellWebViewClient(this) { it === webView }
        client.attach(view)
        view.webChromeClient = ShellChromeClient { if (view === webView) onProgress(it) }
        view.setOnScrollChangeListener { _, _, scrollY, _, oldScrollY ->
            val delta = scrollY - oldScrollY
            if (scrollY <= TOP_ZONE_PX || delta < -SCROLL_THRESHOLD_PX) {
                hiddenByScroll = false
            } else if (delta > SCROLL_THRESHOLD_PX) {
                hiddenByScroll = true
            }
            updateMenuButton()
        }
        // Observe only: the website may switch theme on a tap, so look again shortly after touches end.
        view.setOnTouchListener { _, event ->
            if (event.actionMasked == MotionEvent.ACTION_UP) scheduleThemeSample(THEME_SAMPLE_AFTER_TOUCH_MS)
            false
        }
        view.layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        binding.webContainer.addView(view)
        webView = view
        appMenu = AppMenu(view) {
            updateMenuButton()
            updateBackCallback()
        }
        updateAppMenuLabel()
        navigationRequested()

        val restored = state != null && view.restoreState(state) != null
        if (!restored) view.loadUrl(url)
        updateBackCallback()
    }

    private fun initialUrl(intent: Intent?): String {
        intent?.getStringExtra(EXTRA_OPEN_PATH)?.let { path -> TrustedOrigin.urlForPath(path)?.let { return it } }
        val data = intent?.dataString
        return when (val decision = TrustedOrigin.decide(data)) {
            TrustedOrigin.Decision.LoadInApp -> data.orEmpty()
            is TrustedOrigin.Decision.UpgradeToHttps -> decision.url
            else -> TrustedOrigin.HOME_URL
        }
    }

    private fun updateAppMenuLabel() {
        val state = graph.updates.state.value
        val candidate = state.candidate?.takeIf { state.phase != UpdatePhase.IDLE && graph.updates.updaterEnabled }
        appMenu?.updateLabel = candidate?.let { getString(R.string.menu_update_available, it.metadata.versionName) }
    }

    private fun observeUpdates() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                graph.updates.checkForUpdates(UpdateRepository.CheckTrigger.LAUNCH)
                graph.updates.state.collect { state ->
                    updateAppMenuLabel()
                    val candidate = state.candidate ?: return@collect
                    val code = candidate.metadata.versionCode
                    val ready = state.phase == UpdatePhase.READY_TO_INSTALL
                    if (ready && bannerShownForVersionCode != code) {
                        bannerShownForVersionCode = code
                        Snackbar.make(binding.root, getString(R.string.update_ready_banner, candidate.metadata.versionName), Snackbar.LENGTH_LONG)
                            .setAction(R.string.update_banner_action) { AppNavigator.settings(this@MainActivity) }
                            .setAnchorView(binding.menuButton.takeIf { it.isVisible })
                            .show()
                    }
                }
            }
        }
    }

    // ------------------------------------------------------------------ lifecycle

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val wanted = initialUrl(intent)
        val explicit = intent.getStringExtra(EXTRA_OPEN_PATH) != null || intent.dataString != null
        if (explicit && webView != null) {
            navigationRequested()
            webView?.loadUrl(wanted)
        }
    }

    override fun onStart() {
        super.onStart()
        syncNetworkWatcher(started = true)
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        scheduleThemeSample(THEME_SAMPLE_AFTER_TOUCH_MS)
    }

    override fun onPause() {
        webView?.onPause()
        super.onPause()
    }

    override fun onStop() {
        networkReturnWatcher.stop()
        super.onStop()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView?.let { view ->
            val state = Bundle()
            view.saveState(state)
            outState.putBundle(KEY_WEB_STATE, state)
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Dark mode may flip prefers-color-scheme on the page: look again once it has re-rendered.
        scheduleThemeSample(THEME_SAMPLE_AFTER_CONFIG_MS)
        binding.root.post { layoutOfflineContent() }
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        networkReturnWatcher.stop()
        appMenu?.reset()
        appMenu = null
        webView?.let { view ->
            binding.webContainer.removeView(view)
            view.destroy()
        }
        webView = null
        super.onDestroy()
    }

    // ------------------------------------------------------------------ ShellWebViewClient.Host

    private fun navigationRequested() {
        client.navigationRequested()
        recovery.navigationRequested()
    }

    override fun onNavigationStarted(url: String?) {
        appMenu?.reset()
        if (TrustedOrigin.isTrusted(url)) lastTrustedUrl = url.orEmpty()
        recovery.navigationStarted()
        if (recovery.retrying) renderRetry()
        binding.progress.progress = 0
        if (recovery.problem == null || recovery.retrying) binding.progress.show()
        updateBackCallback()
    }

    override fun onPageVisible() {
        splashReady = true
        recovery.pageVisible()
        if (recovery.problem == null) {
            hideLoadError()
            appMenu?.committed()
        }
        scheduleThemeSample(THEME_SAMPLE_AFTER_LOAD_MS)
    }

    override fun onPageFinished(url: String?) {
        if (appMenu?.integrated == false) appMenu?.offer()
        binding.progress.hide()
        updateBackCallback()
        scheduleThemeSample(THEME_SAMPLE_AFTER_LOAD_MS)
    }

    override fun onHistoryChanged() {
        updateBackCallback()
        scheduleThemeSample(THEME_SAMPLE_AFTER_TOUCH_MS)
    }

    override fun onAppMenuAction(action: AppMenuAction) {
        val menu = appMenu ?: return
        if (!menu.integrated || recovery.problem != null || !isStarted()) return
        when (action) {
            AppMenuAction.RELOAD -> reloadPage()
            AppMenuAction.DIAGNOSTICS -> AppNavigator.diagnostics(this)
            AppMenuAction.SETTINGS -> AppNavigator.settings(this)
            AppMenuAction.ABOUT -> AppNavigator.about(this)
            AppMenuAction.UPDATE -> if (menu.updateLabel != null) AppNavigator.settings(this)
        }
    }

    override fun onMainFrameError(error: LoadError) {
        appMenu?.reset()
        recovery.failed(error, graph.networkStatus.isValidated())
        renderProblem()
    }

    override fun onExternalUrl(url: String, kind: TrustedOrigin.ExternalKind) {
        if (!AppNavigator.openExternal(this, url, kind)) {
            Snackbar.make(binding.root, R.string.external_link_failed, Snackbar.LENGTH_SHORT).show()
        }
    }

    override fun onBlockedUrl() {
        Snackbar.make(binding.root, R.string.blocked_link, Snackbar.LENGTH_SHORT).show()
    }

    override fun onWebProcessGone(view: WebView, didCrash: Boolean): Boolean {
        if (view !== webView) return true
        appMenu?.reset()
        appMenu = null
        binding.webContainer.removeView(view)
        view.destroy()
        webView = null
        Snackbar.make(binding.root, R.string.renderer_crashed, Snackbar.LENGTH_LONG).show()
        createWebView(null, lastTrustedUrl)
        return true
    }

    private fun onProgress(percent: Int) {
        if (percent in 1..99 && (recovery.problem == null || recovery.retrying)) {
            binding.progress.show()
            binding.progress.setProgressCompat(percent, true)
        } else {
            binding.progress.hide()
        }
    }

    // ------------------------------------------------------------------ offline / error panel

    private fun renderProblem() {
        val problem = recovery.problem ?: return
        val (title, message) = when (problem) {
            Problem.SECURE_CONNECTION -> R.string.offline_title_secure to R.string.offline_message_secure
            Problem.SERVER -> R.string.offline_title_server to R.string.offline_message_server
            Problem.OFFLINE -> R.string.offline_title_no_network to R.string.offline_message_no_network
            Problem.UNREACHABLE -> R.string.offline_title_unreachable to R.string.offline_message_unreachable
            Problem.NO_WEBVIEW -> R.string.webview_unavailable_title to R.string.webview_unavailable_message
        }
        with(binding.offlinePanel) {
            titleView.setText(title)
            messageView.setText(message)
            retryButton.isVisible = problem != Problem.NO_WEBVIEW
            root.isVisible = true
        }
        renderRetry()
        webView?.visibility = View.INVISIBLE
        binding.progress.hide()
        layoutOfflineContent()
        splashReady = true
        updateMenuButton()
    }

    private fun isStarted() = lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)

    private fun syncNetworkWatcher(started: Boolean = isStarted()) {
        if (recovery.observeNetwork(started)) {
            networkReturnWatcher.start(recovery.skipInitialValidation(graph.networkStatus.isValidated()))
        } else {
            networkReturnWatcher.stop()
        }
    }

    private fun hideLoadError() {
        if (!binding.offlinePanel.root.isVisible) return
        binding.offlinePanel.root.isVisible = false
        renderRetry()
        webView?.visibility = View.VISIBLE
        networkReturnWatcher.stop()
        updateMenuButton()
    }

    private fun renderRetry() {
        handler.removeCallbacks(retryTimeout)
        with(binding.offlinePanel.retryButton) {
            isEnabled = !recovery.retrying
            val label = getString(if (recovery.retrying) R.string.offline_retrying else R.string.offline_retry)
            if (text != label) text = label
        }
        syncNetworkWatcher()
        if (recovery.retrying) {
            // A stalled page may never commit. Let the user try again without claiming it failed.
            handler.postDelayed(retryTimeout, RETRY_UNLOCK_MS)
        }
    }

    private fun retry() {
        val view = webView ?: return
        if (!recovery.requestRetry(graph.networkStatus.isValidated())) return
        client.navigationRequested()
        renderRetry()
        view.loadUrl(lastTrustedUrl)
    }

    /** Keeps the message readable on tablets: content is at most 480dp wide and centred. */
    private fun layoutOfflineContent() {
        val content = binding.offlinePanel.content
        val maxWidth = (OFFLINE_MAX_WIDTH_DP * resources.displayMetrics.density).toInt()
        val available = binding.offlinePanel.root.width
        if (available <= 0) return
        val params = content.layoutParams as FrameLayout.LayoutParams
        val width = minOf(available, maxWidth)
        if (params.width != width || params.gravity != android.view.Gravity.CENTER_HORIZONTAL) {
            params.width = width
            params.gravity = android.view.Gravity.CENTER_HORIZONTAL
            content.layoutParams = params
        }
    }

    // ------------------------------------------------------------------ chrome colours

    private fun scheduleThemeSample(delayMs: Long) {
        handler.removeCallbacks(sampleTheme)
        handler.postDelayed(sampleTheme, delayMs)
    }

    private fun sampleThemeNow() {
        val view = webView ?: return
        if (recovery.problem != null || !TrustedOrigin.isTrusted(view.url)) return
        if (appMenu?.integrated == false) appMenu?.offer()
        view.evaluateJavascript(ThemeSampler.SCRIPT) { result ->
            ThemeSampler.parse(result)?.let { color ->
                if (color != palette.background) {
                    graph.preferences.lastWebBackground = color
                    applyPalette(ChromePalette.forBackground(color))
                }
            }
        }
    }

    private fun applyPalette(p: ChromePalette) {
        palette = p
        binding.root.setBackgroundColor(p.background)
        window.setBackgroundDrawable(p.background.toDrawable())
        WindowCompat.getInsetsController(window, binding.root).apply {
            isAppearanceLightStatusBars = p.isLight
            isAppearanceLightNavigationBars = p.isLight
        }
        binding.progress.setIndicatorColor(p.primary)
        binding.progress.trackColor = p.border
        binding.menuButton.backgroundTintList = ColorStateList.valueOf(p.primary)
        binding.menuButton.imageTintList = ColorStateList.valueOf(p.onPrimary)
        with(binding.offlinePanel) {
            root.setBackgroundColor(p.background)
            icon.imageTintList = ColorStateList.valueOf(p.muted)
            titleView.setTextColor(p.foreground)
            messageView.setTextColor(p.muted)
            noteView.setTextColor(p.muted)
            retryButton.backgroundTintList = ColorStateList.valueOf(p.primary)
            retryButton.setTextColor(p.onPrimary)
            diagnosticsButton.strokeColor = ColorStateList.valueOf(p.border)
            diagnosticsButton.setTextColor(p.foreground)
            diagnosticsButton.iconTint = ColorStateList.valueOf(p.foreground)
            settingsButton.setTextColor(p.muted)
        }
    }

    private fun updateBackCallback() {
        backCallback.isEnabled = appMenu?.integrated == true || appMenu?.overlay == true || webView?.canGoBack() == true
    }

    private fun updateMenuButton() {
        val show = appMenu?.fallback == true && !imeVisible && !hiddenByScroll && !binding.offlinePanel.root.isVisible
        if (show) binding.menuButton.show() else binding.menuButton.hide()
    }

    /** Called by the quick menu. */
    fun reloadPage() {
        navigationRequested()
        webView?.reload()
    }

    fun goHome() {
        navigationRequested()
        webView?.loadUrl(TrustedOrigin.HOME_URL)
    }

    companion object {
        const val EXTRA_OPEN_PATH = "com.leunos.ipinfo.extra.OPEN_PATH"
        private const val KEY_WEB_STATE = "web_state"
        private const val SPLASH_MAX_MS = 1_000L
        private const val RETRY_UNLOCK_MS = 15_000L
        private const val OFFLINE_MAX_WIDTH_DP = 480
        private const val SCROLL_THRESHOLD_PX = 12
        private const val TOP_ZONE_PX = 8
        private const val THEME_SAMPLE_AFTER_TOUCH_MS = 350L
        private const val THEME_SAMPLE_AFTER_LOAD_MS = 250L
        private const val THEME_SAMPLE_AFTER_CONFIG_MS = 700L
    }
}
