package com.leunos.ipinfo.web

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AppMenuActionTest {
    private val url = "ipinfo-app://menu/v1/diagnostics"

    @Test
    fun onlyTheFiveAppCommandsAreLocalActions() {
        val paths = listOf("reload", "diagnostics", "settings", "about", "update")
        assertEquals(paths, AppMenuAction.entries.map { it.path })
        for (action in AppMenuAction.entries) {
            assertEquals(action, AppMenuAction.from("ipinfo-app://menu/v1/${action.path}", TrustedOrigin.HOME_URL, true, true, false, "GET"))
        }
        for (other in listOf("home", "settings?target=about", "update#latest", "more", "about/")) {
            assertNull(AppMenuAction.from("ipinfo-app://menu/v1/$other", TrustedOrigin.HOME_URL, true, true, false, "GET"))
        }
    }

    @Test
    fun appCommandsRequireTrustedTopLevelClicks() {
        for (site in listOf(null, "https://example.test/", "http://ip-info.leunos.com/")) {
            assertNull(AppMenuAction.from(url, site, true, true, false, "GET"))
        }
        assertNull(AppMenuAction.from(url, TrustedOrigin.HOME_URL, false, true, false, "GET"))
        assertNull(AppMenuAction.from(url, TrustedOrigin.HOME_URL, true, false, false, "GET"))
        assertNull(AppMenuAction.from(url, TrustedOrigin.HOME_URL, true, true, true, "GET"))
        assertNull(AppMenuAction.from(url, TrustedOrigin.HOME_URL, true, true, false, "POST"))
    }
}
