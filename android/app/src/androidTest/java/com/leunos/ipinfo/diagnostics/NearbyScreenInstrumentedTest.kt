package com.leunos.ipinfo.diagnostics

import android.text.format.DateFormat
import android.view.View
import androidx.lifecycle.Lifecycle
import androidx.recyclerview.widget.RecyclerView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.leunos.ipinfo.IpInfoApplication
import com.leunos.ipinfo.R
import com.leunos.ipinfo.TestUtils
import com.leunos.ipinfo.TestUtils.read
import com.leunos.ipinfo.diagnostics.model.*
import java.util.Date
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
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

    /** Uses the real bound button and Activity/ViewModel, but never calls WifiManager.startScan. */
    @Test fun actualScanActionWaitsRendersSyntheticRadiosAndCancelsOnStop() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val graph = (TestUtils.context.applicationContext as IpInfoApplication).graph
        val fake = ControlledScanner()
        val original = graph.diagnosticsServices
        instrumentation.runOnMainSync {
            graph.diagnosticsServices = DiagnosticsServices(fake) { _, _ ->
                LocationAccess(LocationPermissionState.PRECISE_GRANTED, true)
            }
        }
        try {
            ActivityScenario.launch(NetworkDiagnosticsActivity::class.java).use { scenario ->
                fun waitForRow(predicate: (DiagnosticsRow) -> Boolean) =
                    TestUtils.waitFor(15_000) { scenario.read { adapter(it).currentList.any(predicate) } }
                fun notice(id: Int) = waitForRow { it.id == "nearby-status" && it is DiagnosticsRow.Notice &&
                    it.text.startsWith(TestUtils.context.getString(id)) }

                assertTrue(notice(R.string.nearby_idle))
                assertEquals(0, fake.started.get())
                clickNearby(scenario, doubleTap = true)
                assertTrue(notice(R.string.nearby_waiting))
                assertEquals("a second tap cannot issue another request", 1, fake.started.get())
                val first = checkNotNull(fake.pending.tryReceive().getOrNull())
                val ap = ApObservation("test-mesh", "10:00:00:aa:bb:01", 5180, -55, 120, WifiStandard.WIFI_5, 80)
                first.complete(NearbyScan.Report(ScanOutcome.UPDATED, 100, 150, 60_000L,
                    listOf(ap, ap.copy(bssid = "10:00:00:aa:bb:02"), ap.copy(ssid = null, bssid = "10:00:00:aa:bb:03"))))
                assertTrue(notice(R.string.nearby_updated))
                assertTrue(waitForRow { it.id == "ap-10:00:00:aa:bb:01" })
                assertTrue(waitForRow { it.id == "ap-10:00:00:aa:bb:02" && it is DiagnosticsRow.Field &&
                    it.label == TestUtils.context.getString(R.string.nearby_same_network, "test-mesh") })
                assertTrue(waitForRow { it.id == "ap-10:00:00:aa:bb:03" && it is DiagnosticsRow.Field &&
                    it.label == TestUtils.context.getString(R.string.nearby_name_unavailable) })

                clickNearby(scenario)
                assertTrue(notice(R.string.nearby_waiting))
                val second = checkNotNull(fake.pending.tryReceive().getOrNull())
                second.complete(NearbyScan.Report(ScanOutcome.TIMED_OUT, 160, 200, 180_000L, emptyList()))
                assertTrue(notice(R.string.nearby_timeout))
                val c = TestUtils.context
                // The fallback row describes the previous observation, not the time of this timeout.
                val observation = Date(60_000L)
                val age = c.getString(R.string.nearby_seen_cached,
                    DateFormat.getDateFormat(c).format(observation), DateFormat.getTimeFormat(c).format(observation))
                assertTrue(waitForRow { it.id == "ap-10:00:00:aa:bb:01" && it is DiagnosticsRow.Field &&
                    it.value.endsWith(age) })

                clickNearby(scenario)
                assertTrue(notice(R.string.nearby_waiting))
                checkNotNull(fake.pending.tryReceive().getOrNull())
                scenario.moveToState(Lifecycle.State.CREATED)
                assertTrue(TestUtils.waitFor(5_000) { fake.cancelled.get() == 1 })
                scenario.moveToState(Lifecycle.State.RESUMED)
                assertTrue(notice(R.string.nearby_idle))
                assertTrue(scenario.read { activity -> adapter(activity).currentList.none { it.id.startsWith("ap-") } })
                assertEquals(3, fake.started.get())
            }
        } finally {
            instrumentation.runOnMainSync { graph.diagnosticsServices = original }
        }
    }

    private fun clickNearby(scenario: ActivityScenario<NetworkDiagnosticsActivity>, doubleTap: Boolean = false) {
        scenario.onActivity { view ->
            val list = view.findViewById<RecyclerView>(R.id.list)
            val position = adapter(view).currentList.indexOfFirst { it.id == "nearby-status" }
            require(position >= 0)
            list.scrollToPosition(position)
        }
        assertTrue(TestUtils.waitFor(5_000) { scenario.read { view ->
            val list = view.findViewById<RecyclerView>(R.id.list)
            val position = adapter(view).currentList.indexOfFirst { it.id == "nearby-status" }
            list.findViewHolderForAdapterPosition(position)?.itemView?.findViewById<View>(R.id.action)?.visibility == View.VISIBLE
        } })
        scenario.onActivity { view ->
            val list = view.findViewById<RecyclerView>(R.id.list)
            val position = adapter(view).currentList.indexOfFirst { it.id == "nearby-status" }
            val action = checkNotNull(list.findViewHolderForAdapterPosition(position)?.itemView?.findViewById<View>(R.id.action))
            assertTrue(action.performClick())
            if (doubleTap) action.performClick() // before the asynchronous adapter can hide the action
        }
    }

    private class ControlledScanner : NearbyWifiScanner {
        val pending = Channel<CompletableDeferred<NearbyScan>>(Channel.UNLIMITED)
        val started = AtomicInteger()
        val cancelled = AtomicInteger()

        override fun gate() = ScanGate.AVAILABLE

        override suspend fun request(): NearbyScan {
            val result = CompletableDeferred<NearbyScan>()
            started.incrementAndGet()
            check(pending.trySend(result).isSuccess)
            return try {
                result.await()
            } finally {
                if (!result.isCompleted) cancelled.incrementAndGet()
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
