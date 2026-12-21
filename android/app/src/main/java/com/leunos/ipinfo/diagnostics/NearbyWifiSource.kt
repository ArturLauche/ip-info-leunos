package com.leunos.ipinfo.diagnostics

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.os.Build
import android.os.SystemClock
import androidx.core.content.ContextCompat
import com.leunos.ipinfo.diagnostics.model.*
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

internal interface NearbyWifiScanner {
    fun gate(): ScanGate
    suspend fun request(): NearbyScan
}

/** A single foreground request, never a polling loop. The system also broadcasts other apps' scan completions. */
internal class NearbyWifiSource(context: Context) : NearbyWifiScanner {
    private val app = context.applicationContext
    private val wifi = app.getSystemService(WifiManager::class.java)
    override fun gate(): ScanGate = when {
        wifi == null || !app.packageManager.hasSystemFeature(PackageManager.FEATURE_WIFI) -> ScanGate.NO_HARDWARE
        !wifi.isWifiEnabled -> ScanGate.WIFI_OFF
        ContextCompat.checkSelfPermission(app, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED -> ScanGate.NEED_PERMISSION
        !DiagnosticsPermissions.locationServicesEnabled(app) -> ScanGate.LOCATION_OFF
        else -> ScanGate.AVAILABLE
    }

    @Suppress("DEPRECATION")
    @SuppressLint("MissingPermission") // check the platform state both before the request and immediately before reading its results
    override suspend fun request(): NearbyScan = withContext(Dispatchers.IO) {
        val manager = wifi ?: return@withContext NearbyScan.Blocked(ScanGate.NO_HARDWARE)
        var registered = false
        val finished = CompletableDeferred<Boolean>()
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                if (intent.action == WifiManager.SCAN_RESULTS_AVAILABLE_ACTION) {
                    finished.complete(intent.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED, false))
                }
            }
        }
        try {
            gate().takeUnless { it == ScanGate.AVAILABLE }?.let { return@withContext NearbyScan.Blocked(it) }
            val sinceUs = SystemClock.elapsedRealtimeNanos() / 1000
            ContextCompat.registerReceiver(app, receiver, IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION), ContextCompat.RECEIVER_NOT_EXPORTED)
            registered = true
            val outcome = if (!manager.startScan()) ScanOutcome.NOT_ACCEPTED else when (withTimeoutOrNull(12_000) { finished.await() }) {
                true -> ScanOutcome.UPDATED
                false -> ScanOutcome.NOT_UPDATED
                null -> ScanOutcome.TIMED_OUT
            }
            gate().takeUnless { it == ScanGate.AVAILABLE }?.let { return@withContext NearbyScan.Blocked(it) }
            val aps = manager.scanResults.orEmpty().mapNotNull { result ->
                val key = NearbyWifi.bssid(result.BSSID) ?: return@mapNotNull null
                // ScanResult.SSID is the display name (not WifiInfo's quoted representation).
                val name = NearbyWifi.reportedName(result.SSID)
                ApObservation(name, key, result.frequency, WifiCodes.rssi(result.level), result.timestamp,
                    if (Build.VERSION.SDK_INT >= 30) WifiCodes.standard(result.wifiStandard) else null,
                    when (result.channelWidth) {
                        ScanResult.CHANNEL_WIDTH_20MHZ -> 20
                        ScanResult.CHANNEL_WIDTH_40MHZ -> 40
                        ScanResult.CHANNEL_WIDTH_80MHZ -> 80
                        ScanResult.CHANNEL_WIDTH_160MHZ -> 160
                        // 80+80 MHz is not a contiguous 160 MHz channel.
                        ScanResult.CHANNEL_WIDTH_320MHZ -> 320
                        else -> null
                    }, if (Build.VERSION.SDK_INT >= 33) result.securityTypes.asSequence().mapNotNull { WifiCodes.security(it) }.distinct().toList()
                    else NearbyWifi.advertisedSecurity(result.capabilities))
            }
            NearbyScan.Report(outcome, sinceUs, SystemClock.elapsedRealtimeNanos() / 1000, System.currentTimeMillis(), aps)
        } catch (_: SecurityException) {
            NearbyScan.Blocked(gate().takeUnless { it == ScanGate.AVAILABLE } ?: ScanGate.NEED_PERMISSION)
        } finally {
            if (registered) app.unregisterReceiver(receiver)
        }
    }
}
