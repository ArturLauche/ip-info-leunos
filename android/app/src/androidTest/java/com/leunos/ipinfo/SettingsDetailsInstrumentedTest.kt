package com.leunos.ipinfo

import android.view.View
import android.widget.CompoundButton
import android.widget.TextView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.MediumTest
import androidx.test.platform.app.InstrumentationRegistry
import com.leunos.ipinfo.settings.SettingsActivity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@MediumTest
class SettingsDetailsInstrumentedTest {
    @Test
    fun disabledUpdaterLeavesPreferencesUntouchedAndPermissionsAvailable() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as IpInfoApplication
        val preferences = app.graph.preferences
        fun snapshot() = with(preferences) {
            listOf(autoUpdateChecks, autoDownload, allowMeteredAutoDownload, updateNotifications, notificationPermissionRequested)
        }

        val before = snapshot()
        ActivityScenario.launch(SettingsActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                val panel = activity.findViewById<View>(R.id.automatic_updates_panel)
                assertEquals(app.graph.updates.updaterEnabled, panel.visibility == View.VISIBLE)
                if (!app.graph.updates.updaterEnabled) {
                    for (id in listOf(R.id.switch_auto_check, R.id.switch_auto_download, R.id.switch_metered, R.id.switch_notifications)) {
                        val option = activity.findViewById<CompoundButton>(id)
                        assertFalse(option.isShown)
                        option.toggle() // Even a restored checked state must not invoke an update listener.
                    }
                    assertEquals(before, snapshot())
                }
                val actions = listOf(
                    R.id.install_permission_button to R.string.manage_install_permission,
                    R.id.notification_permission_button to R.string.manage_notification_permission,
                    R.id.location_permission_button to R.string.manage_location_permission,
                )
                val names = actions.map { (id, label) ->
                    val action = activity.findViewById<View>(id)
                    assertTrue(action.isShown && action.isEnabled)
                    assertEquals(activity.getString(label), action.contentDescription)
                    action.contentDescription
                }
                assertEquals(3, names.distinct().size)
                for (id in listOf(R.id.install_permission_status, R.id.notification_permission_status, R.id.location_permission_status)) {
                    val status = activity.findViewById<TextView>(id)
                    assertTrue(status.isShown && status.text.isNotBlank())
                }
            }
        }
    }
}
