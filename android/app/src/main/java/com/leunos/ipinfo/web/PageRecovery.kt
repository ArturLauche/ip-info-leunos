package com.leunos.ipinfo.web

enum class LoadError { UNREACHABLE, SERVER, SECURE_CONNECTION, OTHER }

/** Keep the last explanation on screen until a new page actually commits. */
internal class PageRecovery {
    enum class Problem { OFFLINE, UNREACHABLE, SERVER, SECURE_CONNECTION, NO_WEBVIEW }

    var problem: Problem? = null
        private set
    var retrying = false
        private set
    private var failedNavigation = false

    val watchNetwork get() = problem == Problem.OFFLINE && !retrying && failedNavigation

    fun failed(error: LoadError, validated: Boolean) {
        show(
            when {
                error == LoadError.SECURE_CONNECTION -> Problem.SECURE_CONNECTION
                error == LoadError.SERVER -> Problem.SERVER
                !validated -> Problem.OFFLINE
                else -> Problem.UNREACHABLE
            },
        )
    }

    fun webViewUnavailable() = show(Problem.NO_WEBVIEW)

    private fun show(reason: Problem) {
        problem = reason
        failedNavigation = true
        retrying = false
    }

    fun requestRetry(): Boolean {
        if (problem == null || problem == Problem.NO_WEBVIEW || retrying) return false
        retrying = true
        return true
    }

    fun navigationStarted() {
        failedNavigation = false
        retrying = problem != null
    }

    fun pageVisible() {
        // WebView can also commit its own error document after onReceivedError.
        if (failedNavigation) return
        problem = null
        retrying = false
    }

    fun releaseRetry() {
        retrying = false
    }
}
