package com.leunos.ipinfo.web

import com.leunos.ipinfo.web.PageRecovery.Problem
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PageRecoveryTest {
    private val recovery = PageRecovery()

    @Test
    fun onlyLostConnectivityArmsAutomaticRecovery() {
        for (validated in listOf(false, true)) {
            recovery.failed(LoadError.SECURE_CONNECTION, validated)
            assertEquals(Problem.SECURE_CONNECTION, recovery.problem)
            assertFalse(recovery.watchNetwork)
            recovery.failed(LoadError.SERVER, validated)
            assertEquals(Problem.SERVER, recovery.problem)
            assertFalse(recovery.watchNetwork)
            for (error in listOf(LoadError.UNREACHABLE, LoadError.OTHER)) {
                recovery.failed(error, validated)
                assertEquals(if (validated) Problem.UNREACHABLE else Problem.OFFLINE, recovery.problem)
                assertEquals(!validated, recovery.watchNetwork)
            }
        }
    }

    @Test
    fun repeatedTapsAndWebViewErrorDocumentsCannotDismissTheProblem() {
        recovery.failed(LoadError.UNREACHABLE, validated = false)
        assertTrue(recovery.requestRetry())
        assertFalse(recovery.watchNetwork)
        assertFalse(recovery.requestRetry())
        recovery.pageVisible()
        assertTrue(recovery.retrying)
        assertEquals(Problem.OFFLINE, recovery.problem)
        recovery.navigationStarted()
        assertFalse(recovery.requestRetry())
        recovery.failed(LoadError.SERVER, validated = true)
        recovery.pageVisible()
        assertEquals(Problem.SERVER, recovery.problem)
        assertFalse(recovery.retrying)
        assertTrue(recovery.requestRetry())
        recovery.navigationStarted()
        recovery.pageVisible()
        assertNull(recovery.problem)
        assertFalse(recovery.retrying)
        assertFalse(recovery.requestRetry())
    }

    @Test
    fun aSlowRetryCanBeRepeatedWithoutAnInventedFailure() {
        recovery.failed(LoadError.UNREACHABLE, validated = false)
        assertTrue(recovery.requestRetry())
        recovery.navigationStarted()
        recovery.releaseRetry()
        assertFalse(recovery.retrying)
        assertFalse(recovery.watchNetwork)
        assertEquals(Problem.OFFLINE, recovery.problem)
        assertTrue(recovery.requestRetry())
        recovery.navigationStarted()
        recovery.pageVisible()
        assertNull(recovery.problem)
    }

    @Test
    fun aLateCommitOrBackNavigationCanRecoverWithoutAnotherTap() {
        for (retry in listOf(false, true)) {
            recovery.failed(LoadError.UNREACHABLE, validated = false)
            if (retry) assertTrue(recovery.requestRetry())
            recovery.navigationStarted()
            assertFalse(recovery.watchNetwork)
            recovery.releaseRetry()
            assertEquals(Problem.OFFLINE, recovery.problem)
            recovery.pageVisible()
            assertNull(recovery.problem)
            assertFalse(recovery.retrying)
        }
    }

    @Test
    fun aMissingWebViewNeverWatchesConnectivityOrOffersADeadButton() {
        recovery.webViewUnavailable()
        assertFalse(recovery.watchNetwork)
        assertFalse(recovery.requestRetry())
        assertEquals(Problem.NO_WEBVIEW, recovery.problem)
    }
}
