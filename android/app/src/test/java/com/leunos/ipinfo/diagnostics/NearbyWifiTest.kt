package com.leunos.ipinfo.diagnostics

import com.leunos.ipinfo.diagnostics.model.*
import org.junit.Assert.*
import org.junit.Test

class NearbyWifiTest {
    private fun ap(mac: String, name: String?, seen: Long = 120, rssi: Int = -55) =
        ApObservation(name, mac, 5180, rssi, seen, WifiStandard.WIFI_5, 80)

    @Test fun groupsByNameWithoutMergingDistinctRadiosOrHiddenNames() {
        val a = ap("10:00:00:AA:BB:01", "mesh")
        val b = ap("10:00:00:aa:bb:02", "mesh", rssi = -42)
        val hidden = ap("10:00:00:aa:bb:03", null)
        val groups = NearbyWifi.groups(listOf(a, b, hidden, hidden.copy(bssid = "10:00:00:aa:bb:04"),
            a.copy(seenUs = 99, rssi = -33, ssid = "previous name"), ap("02:00:00:00:00:00", "redacted")))
        assertEquals(3, groups.size)
        assertEquals(listOf(b.bssid, a.bssid.lowercase()), groups.first().map { it.bssid })
        assertEquals(2, groups.count { it.singleOrNull()?.ssid == null && it.size == 1 })
        assertNull(NearbyWifi.reportedName("\u0000\u0000"))
        assertNull(NearbyWifi.reportedName("<unknown ssid>"))
        assertEquals("Home", NearbyWifi.reportedName("Home"))
        assertNull(NearbyWifi.bssid(null))
        assertNull(NearbyWifi.bssid("ff:ff:ff:ff:ff:ff"))
        assertNull(NearbyWifi.bssid("not a radio"))
    }

    @Test fun securityPreservesTransitionModesAndDoesNotCallUnknownOpen() {
        assertEquals(listOf(WifiSecurity.WPA_PSK, WifiSecurity.WPA3_PERSONAL),
            NearbyWifi.advertisedSecurity("[WPA2-PSK+SAE-CCMP][ESS]"))
        assertEquals(listOf(WifiSecurity.OPEN), NearbyWifi.advertisedSecurity("[ESS]"))
        assertEquals(listOf(WifiSecurity.WAPI_PSK), NearbyWifi.advertisedSecurity("[WAPI-PSK-SMS4][ESS]"))
        assertEquals(listOf(WifiSecurity.WAPI_CERT), NearbyWifi.advertisedSecurity("[WAPI-CERT-SMS4][ESS]"))
        assertEquals(listOf(WifiSecurity.WPA3_ENTERPRISE_192), NearbyWifi.advertisedSecurity("[RSN-EAP_SUITE_B_192-GCMP-256][ESS]"))
        assertEquals(listOf(WifiSecurity.OWE, WifiSecurity.OPEN), NearbyWifi.advertisedSecurity("[RSN-OWE_TRANSITION-CCMP][ESS]"))
        assertEquals(listOf(WifiSecurity.WPA_PSK), NearbyWifi.advertisedSecurity("[RSN-FT/PSK-CCMP][ESS]"))
        assertTrue(NearbyWifi.advertisedSecurity("[VENDOR-PSK][ESS]").isEmpty())
        assertTrue(NearbyWifi.advertisedSecurity("[WPA2-NOTPSK-CCMP][ESS]").isEmpty())
        assertTrue(NearbyWifi.advertisedSecurity(null).isEmpty())
        assertNull(WifiBands.channelOf(2400))
        assertEquals(184, WifiBands.channelOf(4920))
        assertEquals(2, WifiBands.channelOf(60480))
    }

    @Test fun recognisesAospEnterpriseOnlyTransitionAndLegacyModes() {
        val eap = WifiSecurity.WPA_ENTERPRISE
        val wpa3 = WifiSecurity.WPA3_ENTERPRISE
        val suiteB = WifiSecurity.WPA3_ENTERPRISE_192
        fun check(caps: String, vararg expected: WifiSecurity) {
            assertEquals(caps, expected.toList(), NearbyWifi.advertisedSecurity(caps))
        }
        check("[RSN-EAP/SHA256-CCMP][MFPC][MFPR]", wpa3)
        check("[RSN-EAP/SHA1+EAP/SHA256-CCMP][MFPC]", eap, wpa3)
        check("[RSN-EAP/SHA1-CCMP][ESS]", eap)
        check("[RSN-EAP/SHA256-CCMP][MFPC]", eap)
        check("[RSN-EAP/SHA1+EAP/SHA256-CCMP][MFPC][MFPR]", eap)
        check("[RSN-EAP/SHA256-TKIP][MFPC][MFPR]", eap)
        check("[WPA-EAP/SHA1-TKIP][RSN-EAP/SHA256-CCMP][MFPC][MFPR]", eap)
        check("[RSN-EAP-SHA256-CCMP][MFPC][MFPR]", wpa3)
        check("[RSN-PSK-SHA256-CCMP][ESS]", WifiSecurity.WPA_PSK)
        check("[RSN-EAP-FILS-CCMP][ESS]", eap)
        check("[RSN-SUITE_B_192-GCMP-256][ESS]", suiteB)
        check("[RSN-EAP_SUITE_B_192-GCMP-256][ESS]", suiteB)
        check("[RSN-SUITE-B-192-GCMP-256][ESS]", suiteB)
        check("[RSN-NOTEAP/SHA256-CCMP][MFPC][MFPR]")
        check("[VENDOR-EAP/SHA1-SUITE_B_192][MFPC][MFPR]")
    }

    @Test fun updatedBroadcastDoesNotMakeEveryCachedEntryFresh() {
        val ap = ap("10:00:00:aa:bb:01", "home")
        val report = NearbyScan.Report(ScanOutcome.UPDATED, 100, 150, 5000, listOf(ap))
        assertTrue(NearbyWifi.currentObservation(report, ap))
        for (invalid in listOf(0L, 99L, 151L)) assertFalse(NearbyWifi.currentObservation(report, ap.copy(seenUs = invalid)))
        for (other in listOf(ScanOutcome.NOT_ACCEPTED, ScanOutcome.TIMED_OUT, ScanOutcome.NOT_UPDATED))
            assertFalse(NearbyWifi.currentObservation(report.copy(outcome = other), ap))
    }

    @Test fun useDefaultWifiRatherThanFirstInterfaceAndDoNotGuessUnderVpn() {
        val caps = CapabilitySnapshot(true, true, false, false, true, true, false, null, null)
        val a = NetworkEntry(1, false, setOf(Transport.WIFI), caps, null, null)
        val b = a.copy(id = 2, isDefault = true)
        val vpn = a.copy(id = 3, isDefault = true, transports = setOf(Transport.VPN))
        assertEquals(2L, NetworkSnapshot(0, listOf(a, b), false).wifiNetwork?.id)
        assertNull(NetworkSnapshot(0, listOf(a, b.copy(isDefault = false), vpn), false).wifiNetwork)
        val access = LocationAccess(LocationPermissionState.PRECISE_GRANTED, true)
        val model = DiagnosticsModelBuilder.build(NetworkSnapshot(0, listOf(a, vpn), false), access, 36)
        assertEquals(Value.OfTransports(listOf(Transport.VPN)), model.field(FieldKey.CONNECTION_TYPE)?.values?.single())
        assertTrue(model.hasNotice(NoticeKind.VPN_UNDERLYING_UNKNOWN))
    }
}
