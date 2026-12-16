package com.leunos.ipinfo

import android.app.Activity
import android.app.ActivityManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.ShortcutManager
import android.net.ConnectivityManager
import android.net.wifi.WifiManager
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.MediumTest
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import com.leunos.ipinfo.TestUtils.read
import com.leunos.ipinfo.navigation.AppNavigator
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
import java.util.concurrent.Callable
import java.util.concurrent.FutureTask

@RunWith(AndroidJUnit4::class)
@MediumTest
class NativeNavigationStackInstrumentedTest {
    private val context get() = TestUtils.context

    @Test
    fun shortcutChainMakesTheWebsiteRootAndBackDoesNotReopenStaleScreens() = offline {
        val shortcuts = listOf(
            Triple("settings", R.id.resume_website, null),
            Triple("network_diagnostics", R.id.nav_dns, "/dns"),
        )
        for ((entry, row, path) in shortcuts) {
            inIsolatedTask<BaseNativeActivity>(shortcut(entry)) { start, id ->
                assertTrue(ui { start.isTaskRoot })
                ui { start.choose(R.id.nav_about) }
                val about = awaitResumed<AboutActivity>(id)
                assertFalse(ui { about.isTaskRoot })
                ui { about.recreate() }
                val recreated = awaitResumed<AboutActivity>(id, otherThan = about)
                val routeSource = if (entry == "settings") {
                    ui { recreated.choose(R.id.nav_settings) }
                    awaitResumed<SettingsActivity>(id).also { assertSame(start, it) }
                } else recreated
                ui { routeSource.choose(row) }
                val website = awaitResumed<MainActivity>(id)
                assertEquals(path, ui { website.intent.getStringExtra(MainActivity.EXTRA_OPEN_PATH) })
                assertTrue("Main should have no native screens below it", TestUtils.waitFor {
                    ui { website.isTaskRoot }
                })

                val webView = ui { website.webView() }
                ui { AppNavigator.settings(website) }
                pressBackFrom(awaitResumed<SettingsActivity>(id))
                assertSame(website, awaitResumed<MainActivity>(id))
                assertSame(webView, ui { website.webView() })
            }
        }
    }

    @Test
    fun existingWebsiteAndItsWebViewAreReusedForToolAndResume() = offline {
        val launcher = Intent.makeMainActivity(ComponentName(context, MainActivity::class.java))
        inIsolatedTask<MainActivity>(launcher) { website, id ->
            val webView = ui { website.webView() }
            ui { AppNavigator.settings(website) }
            val settings = awaitResumed<SettingsActivity>(id)
            ui { settings.choose(R.id.nav_about) }
            val about = awaitResumed<AboutActivity>(id)
            ui { about.choose(R.id.nav_dns) }
            assertSame(website, awaitResumed<MainActivity>(id))
            assertEquals("/dns", ui { website.intent.getStringExtra(MainActivity.EXTRA_OPEN_PATH) })
            assertSame(webView, ui { website.webView() })

            ui { AppNavigator.about(website) }
            val aboutAgain = awaitResumed<AboutActivity>(id, otherThan = about)
            ui { aboutAgain.choose(R.id.resume_website) }
            assertSame(website, awaitResumed<MainActivity>(id))
            assertEquals(null, ui { website.intent.getStringExtra(MainActivity.EXTRA_OPEN_PATH) })
            assertSame(webView, ui { website.webView() })
        }
    }

    @Test
    fun aWebsiteAlreadyAboveAnOlderNativeRootIsNotRecreatedOrFinished() = offline {
        inIsolatedTask<SettingsActivity>(shortcut("settings")) { settings, id ->
            // Build the old task shape without the current handoff.
            ui { settings.startActivity(Intent(settings, MainActivity::class.java)) }
            val website = awaitResumed<MainActivity>(id)
            assertFalse(ui { website.isTaskRoot })
            val webView = ui { website.webView() }

            ui { AppNavigator.about(website) }
            val about = awaitResumed<AboutActivity>(id)
            ui { about.choose(R.id.resume_website) }
            assertSame(website, awaitResumed<MainActivity>(id))
            assertSame(webView, ui { website.webView() })

            ui { AppNavigator.settings(website) }
            assertSame(settings, awaitResumed<SettingsActivity>(id))
            pressBackFrom(settings)
            assertSame(website, awaitResumed<MainActivity>(id))
            assertSame(webView, ui { website.webView() })
        }
    }

    @Test
    fun nativeMenuBringsAnOlderDestinationForwardWithoutClearingTheWebsite() = offline {
        inIsolatedTask<SettingsActivity>(shortcut("settings")) { settings, id ->
            ui { settings.startActivity(Intent(settings, MainActivity::class.java)) }
            val website = awaitResumed<MainActivity>(id)
            val webView = ui { website.webView() }
            ui { AppNavigator.about(website) }
            val about = awaitResumed<AboutActivity>(id)
            ui { about.choose(R.id.nav_settings) }
            assertSame(settings, awaitResumed<SettingsActivity>(id))
            ui { settings.choose(R.id.resume_website) }
            assertSame(website, awaitResumed<MainActivity>(id))
            assertSame(webView, ui { website.webView() })
        }
    }

    private fun shortcut(id: String): Intent {
        val shortcuts = context.getSystemService(ShortcutManager::class.java).manifestShortcuts
        val intent = checkNotNull(shortcuts.single { it.id == id }.intent)
        assertEquals("Manifest shortcut must resolve to this app", context.packageName, intent.component?.packageName)
        return intent
    }

    private fun <A : Activity> inIsolatedTask(launch: Intent, block: (A, Int) -> Unit) {
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_MULTIPLE_TASK)
        ActivityScenario.launch<A>(launch).use { scenario ->
            val first = scenario.read { it }
            val id = ui { first.taskId }
            try {
                block(first, id)
            } finally {
                context.getSystemService(ActivityManager::class.java).appTasks
                    .firstOrNull { it.taskInfo?.taskId == id }?.finishAndRemoveTask()
            }
        }
    }

    private inline fun <reified A : Activity> awaitResumed(id: Int, otherThan: Activity? = null): A {
        var found: A? = null
        assertTrue("No resumed ${A::class.java.simpleName} in task $id", TestUtils.waitFor {
            found = ui {
                ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED)
                    .filterIsInstance<A>().firstOrNull { it.taskId == id && it !== otherThan }
            }
            found != null
        })
        return checkNotNull(found)
    }

    private fun BaseNativeActivity.choose(row: Int) {
        assertTrue(findViewById<View>(R.id.open_navigation).performClick())
        val menu = checkNotNull(supportFragmentManager.findFragmentByTag(NativeMenuSheet.TAG))
        assertTrue(menu.requireView().findViewById<View>(row).performClick())
    }

    private fun MainActivity.webView(): WebView =
        findViewById<ViewGroup>(R.id.web_container).getChildAt(0) as WebView

    private fun pressBackFrom(activity: SettingsActivity) {
        assertTrue("Settings must have focus before Back", TestUtils.waitFor {
            ui { activity.hasWindowFocus() }
        })
        InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
    }

    private fun <T> ui(block: () -> T): T {
        val result = FutureTask(Callable { block() })
        InstrumentationRegistry.getInstrumentation().runOnMainSync(result)
        return result.get()
    }

    private fun offline(block: () -> Unit) {
        val network = context.getSystemService(ConnectivityManager::class.java)
        if (network.activeNetwork == null) return block()
        val wifi = context.getSystemService(WifiManager::class.java).isWifiEnabled
        val data = TestUtils.shell("settings get global mobile_data").trim() != "0"
        try {
            TestUtils.shell("svc wifi disable")
            TestUtils.shell("svc data disable")
            assertTrue("Emulator must be offline before starting a WebView", TestUtils.waitFor(45_000) {
                network.activeNetwork == null
            })
            block()
        } finally {
            if (wifi) TestUtils.shell("svc wifi enable")
            if (data) TestUtils.shell("svc data enable")
            assertTrue("Emulator connectivity did not return", TestUtils.waitFor(90_000) {
                network.activeNetwork != null
            })
        }
    }
}
