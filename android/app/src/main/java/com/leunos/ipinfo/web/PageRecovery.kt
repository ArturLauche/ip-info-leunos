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
    private var awaitingStart = false
    private var retryWasOnline = false

    val watchNetwork get() = problem == Problem.OFFLINE && !retrying && failedNavigation

    fun observeNetwork(started: Boolean) = started && watchNetwork

    /** A callback registration replays current capabilities, even if connectivity never changed. */
    fun skipInitialValidation(validated: Boolean) = retryWasOnline && validated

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
        awaitingStart = false
        retryWasOnline = false
        retrying = false
    }

    fun requestRetry(validated: Boolean = false): Boolean {
        if (problem == null || problem == Problem.NO_WEBVIEW || retrying) return false
        retryWasOnline = validated
        navigationRequested()
        retrying = true
        return true
    }

    /** App loads, Back and renderer replacement, not Chromium's late start of a failed document. */
    fun navigationRequested() {
        awaitingStart = true
    }

    fun navigationStarted() {
        if (failedNavigation && !awaitingStart) return
        awaitingStart = false
        failedNavigation = false
        retrying = problem != null
    }

    fun pageVisible() {
        // WebView can also commit its own error document after onReceivedError.
        if (failedNavigation || awaitingStart) return
        problem = null
        retrying = false
    }

    fun releaseRetry() {
        retrying = false
    }
}
