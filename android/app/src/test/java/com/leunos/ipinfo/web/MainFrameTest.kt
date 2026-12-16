package com.leunos.ipinfo.web

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MainFrameTest {
    @Test
    fun lateSameUrlCallbacksCannotCommitTheWrongAttempt() {
        val frame = MainFrame()
        val a = Any()
        val b = Any()
        frame.started(a, TrustedOrigin.HOME_URL)
        val paint = requireNotNull(frame.legacyCommit(TrustedOrigin.HOME_URL))
        frame.requested()
        assertFalse(frame.isCurrent(a))
        assertNull(frame.legacyCommit(TrustedOrigin.HOME_URL))
        frame.started(b, TrustedOrigin.HOME_URL)
        assertFalse(frame.isCurrent(a))
        assertFalse(frame.isCurrent(paint))
        assertTrue(frame.isCurrent(b))
        frame.redirected(a, "https://ip-info.leunos.com/check")
        assertTrue(frame.accepts(TrustedOrigin.HOME_URL))
        frame.redirected(b, "https://ip-info.leunos.com/dns")
        assertFalse(frame.accepts(TrustedOrigin.HOME_URL))
        assertNull(frame.legacyCommit(TrustedOrigin.HOME_URL))
        assertEquals(b, frame.legacyCommit("https://ip-info.leunos.com/dns"))
        assertFalse(MainFrame().isCurrent(b))
    }

    @Test
    fun aLocalActionOrExternalLinkDoesNotTakeOverTheActiveDocument() {
        val frame = MainFrame()
        val document = Any()
        assertTrue(frame.started(document, TrustedOrigin.HOME_URL + "check#result"))
        assertTrue(frame.accepts(TrustedOrigin.HOME_URL + "check"))
        assertFalse(frame.started(Any(), "ipinfo-app://menu/v1/settings"))
        assertFalse(frame.started(Any(), "https://example.test/"))
        assertTrue(frame.isCurrent(document))
    }

    @Test
    fun onlyProxyFailuresAreGatewayErrors() {
        for (status in 200..599) assertEquals(status in setOf(502, 503, 504), MainFrame.gatewayError(status))
    }
}
