package com.leunos.ipinfo.web

/** One instance per WebView. A URL alone cannot distinguish a reload from a late commit. */
internal class MainFrame {
    private var active: Any? = null
    private var url: String? = null

    fun requested() {
        active = null
        url = null
    }

    fun started(id: Any, url: String?): Boolean {
        // An intercepted app command or external link is not a new website document.
        if (!TrustedOrigin.isTrusted(url)) return false
        active = id
        this.url = url
        return true
    }

    fun redirected(id: Any, url: String) {
        if (isCurrent(id)) this.url = url
    }

    fun isCurrent(id: Any) = active === id

    fun accepts(url: String?) = this.url == null || this.url?.substringBefore('#') == url?.substringBefore('#')

    /** Older providers have no navigation IDs. Bind their visual callback to the observed start. */
    fun legacyCommit(url: String?): Any? = active?.takeIf { accepts(url) }

    companion object {
        fun gatewayError(status: Int) = status in 502..504
    }
}
