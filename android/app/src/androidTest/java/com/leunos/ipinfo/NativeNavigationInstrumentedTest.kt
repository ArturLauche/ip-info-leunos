package com.leunos.ipinfo

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.graphics.Rect
import android.view.View
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.MediumTest
import androidx.test.platform.app.InstrumentationRegistry
import com.leunos.ipinfo.TestUtils.read
import com.leunos.ipinfo.navigation.BaseNativeActivity
import com.leunos.ipinfo.navigation.NativeMenuSheet
import com.leunos.ipinfo.settings.AboutActivity
import com.leunos.ipinfo.settings.SettingsActivity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@MediumTest
class NativeNavigationInstrumentedTest {
    private val instrumentation get() = InstrumentationRegistry.getInstrumentation()

    private fun BaseNativeActivity.menu() = supportFragmentManager.findFragmentByTag(NativeMenuSheet.TAG)

    private fun BaseNativeActivity.openMenu(): View {
        findViewById<View>(R.id.open_navigation).performClick()
        return checkNotNull(menu()).requireView()
    }

    @Test
    fun backDismissesTheMenuAndTheActiveRowDoesNotRelaunchSettings() {
        ActivityScenario.launch(SettingsActivity::class.java).use { scenario ->
            val original = scenario.read { activity ->
                val menu = activity.openMenu()
                assertTrue(menu.findViewById<View>(R.id.nav_settings).isSelected)
                assertFalse(menu.findViewById<View>(R.id.nav_about).isSelected)
                assertEquals(View.GONE, menu.findViewById<View>(R.id.nav_update).visibility)
                activity
            }
            instrumentation.waitForIdleSync()
            assertTrue(TestUtils.waitFor {
                scenario.read { activity ->
                    val selected = activity.menu()?.requireView()?.findViewById<View>(R.id.nav_settings)
                    val visible = Rect()
                    selected != null && selected.getLocalVisibleRect(visible) && visible.height() == selected.height
                }
            })
            TestUtils.device.pressBack()
            assertTrue(TestUtils.waitFor { scenario.read { it.menu() == null } })
            scenario.onActivity { it.openMenu().findViewById<View>(R.id.nav_settings).performClick() }
            assertTrue(TestUtils.waitFor { scenario.read { it.menu() == null } })
            assertSame(original, scenario.read { it })
        }
    }

    @Test
    fun switchingFromSettingsToAboutAndBackReusesSettings() {
        ActivityScenario.launch(SettingsActivity::class.java).use { scenario ->
            val original = scenario.read { it }
            val monitor = instrumentation.addMonitor(AboutActivity::class.java.name, null, false)
            try {
                scenario.onActivity { it.openMenu().findViewById<View>(R.id.nav_about).performClick() }
                val about = checkNotNull(monitor.waitForActivityWithTimeout(15_000)) as AboutActivity
                instrumentation.waitForIdleSync()
                instrumentation.runOnMainSync {
                    val menu = about.openMenu()
                    assertTrue(menu.findViewById<View>(R.id.nav_about).isSelected)
                    menu.findViewById<View>(R.id.nav_settings).performClick()
                }
                assertTrue(TestUtils.waitFor { scenario.state == Lifecycle.State.RESUMED })
                assertSame(original, scenario.read { it })
                scenario.onActivity { it.finishAffinity() }
            } finally {
                instrumentation.removeMonitor(monitor)
            }
        }
    }

    @Test
    fun webToolAndResumeSendDistinctMainActivityIntents() {
        for ((row, path) in listOf(R.id.nav_dns to "/dns", R.id.resume_website to null)) {
            ActivityScenario.launch(AboutActivity::class.java).use { scenario ->
                // Capture the navigation before Android launches anything. No network is needed.
                val monitor = object : Instrumentation.ActivityMonitor() {
                    var requested: Intent? = null
                    override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult {
                        requested = intent
                        return Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null)
                    }
                }
                instrumentation.addMonitor(monitor)
                try {
                    scenario.onActivity { it.openMenu().findViewById<View>(row).performClick() }
                    val request = checkNotNull(monitor.requested)
                    assertEquals(MainActivity::class.java.name, request.component?.className)
                    assertEquals(path, request.getStringExtra(MainActivity.EXTRA_OPEN_PATH))
                    assertTrue(request.flags and Intent.FLAG_ACTIVITY_CLEAR_TOP != 0)
                    assertTrue(request.flags and Intent.FLAG_ACTIVITY_SINGLE_TOP != 0)
                } finally {
                    instrumentation.removeMonitor(monitor)
                }
            }
        }
    }
}
