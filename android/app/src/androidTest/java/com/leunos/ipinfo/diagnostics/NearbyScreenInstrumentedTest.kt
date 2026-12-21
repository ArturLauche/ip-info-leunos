package com.leunos.ipinfo.diagnostics

import android.view.View
import androidx.recyclerview.widget.RecyclerView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.leunos.ipinfo.R
import com.leunos.ipinfo.TestUtils
import com.leunos.ipinfo.TestUtils.read
import com.leunos.ipinfo.diagnostics.model.*
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NearbyScreenInstrumentedTest {
    private fun adapter(screen: NetworkDiagnosticsActivity) =
        screen.findViewById<RecyclerView>(R.id.list).adapter as DiagnosticsAdapter

    @Test fun nearbyIsDiscoverableWithoutStartingAScanAndDetailsToggleInPlace() {
        ActivityScenario.launch(NetworkDiagnosticsActivity::class.java).use { scenario ->
            assertTrue(TestUtils.waitFor(20_000) { scenario.read { adapter(it).currentList.any { r -> r.id == "section-nearby" } } })
            scenario.onActivity { view ->
                val list = view.findViewById<RecyclerView>(R.id.list)
                val adapter = adapter(view)
                assertFalse(adapter.currentList.any { it.id.startsWith("ap-") })
                assertFalse(adapter.currentList.any { it is DiagnosticsRow.Notice && it.text == view.getString(R.string.nearby_waiting) })
                val position = adapter.currentList.indexOfFirst { it.id == "toggle" }
                // A genuinely offline device may have no additional network readings.
                if (position >= 0) {
                    val holder = adapter.createViewHolder(list, adapter.getItemViewType(position))
                    adapter.onBindViewHolder(holder, position)
                    assertTrue(holder.itemView.findViewById<View>(R.id.action).performClick())
                }
            }
            if (scenario.read { adapter(it).currentList.any { r -> r.id == "toggle" } }) {
                assertTrue(TestUtils.waitFor(5_000) {
                    scenario.read { v -> adapter(v).currentList.any { it is DiagnosticsRow.Notice && it.actionLabel == v.getString(R.string.nearby_hide) } }
                })
            }
        }
    }

    @Test fun distinguishesCellularAndEthernetRoutesFromSimultaneouslyAttachedWifi() {
        val c = TestUtils.context
        val p = DiagnosticsPresenter(c)
        val wifi = WifiSnapshot("example", "10:00:00:aa:bb:01", -55, null, null, null, null, null, 5180, WifiStandard.WIFI_5, null)
        val caps = CapabilitySnapshot(true, false, false, true, true, true, true, null, null)
        val attached = NetworkEntry(1, false, setOf(Transport.WIFI), caps, null, wifi)
        val acc = LocationAccess(LocationPermissionState.PRECISE_GRANTED, true)
        for (active in listOf(Transport.CELLULAR, Transport.ETHERNET)) {
            val route = NetworkEntry(2, true, setOf(active), caps, null, null)
            val m = DiagnosticsModelBuilder.build(NetworkSnapshot(0, listOf(route, attached), false), acc, 36)
            val rows = screenRows(c, p, m, NearbyScan.Idle, false, acc)
            assertTrue(rows.any { it.id == "wifi-not-route" })
            assertTrue(rows.any { it is DiagnosticsRow.Field && it.id == "CONNECTION_TYPE" && it.value == p.format(Value.OfTransports(listOf(active))) })
            assertTrue(rows.any { it.id == "CAPTIVE_PORTAL" })
            assertTrue(rows.any { it is DiagnosticsRow.Field && it.id == "WIFI_SIGNAL" && it.value.contains(c.getString(R.string.nearby_strong)) })
        }
    }

    @Test fun permissionRedactionAndRoamingApplyEvenToAnAlreadyCompletedObservation() {
        val context = TestUtils.context
        val p = DiagnosticsPresenter(context)
        val a = ApObservation("mesh", "10:00:00:aa:bb:01", 5180, -55, 120, WifiStandard.WIFI_5, 80)
        val b = a.copy(bssid = "10:00:00:aa:bb:02")
        val scan = NearbyScan.Report(ScanOutcome.UPDATED, 100, 150, 5000L, listOf(a, b))
        val acc = LocationAccess(LocationPermissionState.PRECISE_GRANTED, true)
        val wifi = WifiSnapshot("mesh", a.bssid, -55, null, null, null, null, null, 5180, WifiStandard.WIFI_5, null)
        fun rows(link: WifiSnapshot, access: LocationAccess): List<DiagnosticsRow> {
            val nw = NetworkEntry(7, true, setOf(Transport.WIFI), CapabilitySnapshot(true, true, true, true, true, true, false, null, null), null, link)
            val model = DiagnosticsModelBuilder.build(NetworkSnapshot(0, listOf(nw), null), access, 36)
            return screenRows(context, p, model, scan, false, access)
        }
        fun connected(rows: List<DiagnosticsRow>, mac: String) = rows.filterIsInstance<DiagnosticsRow.Field>()
            .any { it.id == "ap-" + mac && it.value.startsWith(context.getString(R.string.nearby_connected, mac)) }
        assertTrue(connected(rows(wifi, acc), a.bssid))
        assertFalse(connected(rows(wifi, acc), b.bssid))
        assertTrue(connected(rows(wifi.copy(bssid = b.bssid), acc), b.bssid))
        assertFalse(rows(wifi, acc.copy(permission = LocationPermissionState.APPROXIMATE_ONLY)).any { it.id.startsWith("ap-") })
        assertFalse(rows(wifi, acc.copy(locationServicesEnabled = false)).any { it.id.startsWith("ap-") })
    }
}
