package com.leunos.ipinfo.web

import android.graphics.Bitmap
import android.net.http.SslError
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.Navigation
import androidx.webkit.NavigationListener
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/**
 * Navigation policy and page-lifecycle callbacks. Main-frame navigations are checked against
 * [TrustedOrigin] on every hop (including server redirects); anything else leaves the app via Android's
 * browser handling or is blocked.
 */
// onRenderProcessGone is implemented below; the androidx.webkit lint check does not recognise the override.
@Suppress("MissingOnRenderProcessGone")
class ShellWebViewClient(private val host: Host, private val current: (WebView) -> Boolean) : WebViewClient() {
    private val frame = MainFrame()
    private var tracksNavigation = false

    /** Invalidate pending visual callbacks immediately, before WebView starts the requested page. */
    fun navigationRequested() = frame.requested()

    fun attach(view: WebView) {
        view.webViewClient = this
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.NAVIGATION_LISTENER)) return
        WebViewCompat.addNavigationListener(view, object : NavigationListener {
            override fun onNavigationStarted(navigation: Navigation) {
                if (!current(view) || navigation.isSameDocument) return
                if (frame.started(navigation, navigation.url)) host.onNavigationStarted(navigation.url)
            }

            override fun onNavigationRedirected(navigation: Navigation) {
                if (current(view)) frame.redirected(navigation, navigation.url)
            }

            override fun onNavigationCompleted(navigation: Navigation) {
                if (!current(view) || !frame.isCurrent(navigation)) return
                when {
                    MainFrame.gatewayError(navigation.statusCode) -> host.onMainFrameError(LoadError.SERVER)
                    navigation.didCommit() && !navigation.didCommitErrorPage() -> afterPaint(view, navigation)
                }
            }
        })
        tracksNavigation = true
    }

    private fun afterPaint(view: WebView, id: Any) {
        view.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
            override fun onComplete(requestId: Long) {
                if (current(view) && frame.isCurrent(id)) host.onPageVisible()
            }
        })
    }

    interface Host {
        fun onNavigationStarted(url: String?)
        fun onPageVisible()
        fun onPageFinished(url: String?)
        fun onHistoryChanged()
        fun onMainFrameError(error: LoadError)
        fun onExternalUrl(url: String, kind: TrustedOrigin.ExternalKind)
        fun onBlockedUrl()
        fun onAppMenuAction(action: AppMenuAction)
        fun onWebProcessGone(view: WebView, didCrash: Boolean): Boolean
    }

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        if (!current(view)) return true
        val url = request.url.toString()
        val mainFrame = request.isForMainFrame
        if (url.startsWith(AppMenuAction.PREFIX)) {
            AppMenuAction.from(url, view.url, mainFrame, request.hasGesture(), request.isRedirect, request.method)
                ?.let(host::onAppMenuAction)
            return true
        }
        when (val decision = TrustedOrigin.decide(url)) {
            TrustedOrigin.Decision.LoadInApp -> return false
            is TrustedOrigin.Decision.UpgradeToHttps -> if (mainFrame) view.loadUrl(decision.url)
            is TrustedOrigin.Decision.OpenExternally -> if (mainFrame) host.onExternalUrl(decision.url, decision.kind)
            is TrustedOrigin.Decision.Block -> host.onBlockedUrl()
        }
        return true // cancel the in-app navigation
    }

    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
        if (!current(view) || tracksNavigation) return
        if (frame.started(Any(), url)) host.onNavigationStarted(url)
    }

    override fun onPageFinished(view: WebView, url: String?) {
        if (!current(view)) return
        // Do not trust onPageCommitVisible: its visual callback can belong to a previous same-URL load.
        if (!tracksNavigation) frame.legacyCommit(url)?.let { afterPaint(view, it) }
        host.onPageFinished(url)
    }

    override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
        if (current(view)) host.onHistoryChanged()
    }

    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
        if (!current(view) || !request.isForMainFrame || (tracksNavigation && !frame.accepts(request.url.toString()))) return
        host.onMainFrameError(
            when (error.errorCode) {
                ERROR_HOST_LOOKUP, ERROR_CONNECT, ERROR_TIMEOUT, ERROR_IO -> LoadError.UNREACHABLE
                ERROR_FAILED_SSL_HANDSHAKE -> LoadError.SECURE_CONNECTION
                else -> LoadError.OTHER
            },
        )
    }

    override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
        // Gateway errors come from the proxy in front of the site, not from the application.
        if (current(view) && !tracksNavigation && request.isForMainFrame && MainFrame.gatewayError(errorResponse.statusCode)) {
            host.onMainFrameError(LoadError.SERVER)
        }
    }

    /** Certificate problems are never bypassed: the load is cancelled and the user is told. */
    override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
        handler.cancel()
        if (current(view) && (error.url == view.url || error.url == view.originalUrl)) {
            host.onMainFrameError(LoadError.SECURE_CONNECTION)
        }
    }

    // Returning true keeps the app alive when the renderer crashes or is killed; the host rebuilds the WebView.
    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        return host.onWebProcessGone(view, detail.didCrash())
    }
}
