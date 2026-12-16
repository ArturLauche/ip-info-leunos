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
            if (retry) assertTrue(recovery.requestRetry()) else recovery.navigationRequested()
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
    fun gatewayResponsesCannotClearThemselvesEvenOnTheSameUrl() {
        for (errorBeforeStart in listOf(false, true)) {
            recovery.navigationRequested()
            if (!errorBeforeStart) recovery.navigationStarted()
            recovery.failed(LoadError.SERVER, validated = true)
            if (errorBeforeStart) recovery.navigationStarted()
            recovery.pageVisible()
            assertEquals(Problem.SERVER, recovery.problem)
            assertFalse(recovery.retrying)
            assertTrue(recovery.requestRetry())
            recovery.pageVisible() // a previous commit while the retry is still queued
            assertEquals(Problem.SERVER, recovery.problem)
            recovery.navigationStarted()
            recovery.pageVisible()
            assertNull(recovery.problem)
        }
    }

    @Test
    fun aStalledRetryRearmsOnlyInTheForegroundAndCannotLoopOnValidationReplay() {
        recovery.failed(LoadError.UNREACHABLE, validated = false)
        assertTrue(recovery.requestRetry(validated = false))
        assertFalse(recovery.observeNetwork(started = true))
        recovery.releaseRetry() // no start, commit or error
        assertFalse(recovery.observeNetwork(started = false))
        assertTrue(recovery.observeNetwork(started = true))
        assertFalse(recovery.skipInitialValidation(validated = true))
        // Connectivity returned, but this automatic attempt also stalls.
        assertTrue(recovery.requestRetry(validated = true))
        recovery.releaseRetry()
        assertTrue(recovery.observeNetwork(started = true))
        assertTrue(recovery.skipInitialValidation(validated = true))
        assertFalse(recovery.skipInitialValidation(validated = false))
        assertTrue(recovery.requestRetry(validated = true))
        recovery.navigationStarted()
        recovery.pageVisible()
        assertFalse(recovery.observeNetwork(started = true))
    }

    @Test
    fun aMissingWebViewNeverWatchesConnectivityOrOffersADeadButton() {
        recovery.webViewUnavailable()
        assertFalse(recovery.watchNetwork)
        assertFalse(recovery.requestRetry())
        assertEquals(Problem.NO_WEBVIEW, recovery.problem)
    }
}
