package com.leunos.ipinfo.diagnostics.model

import java.util.Locale

/** Ephemeral OS observations. Timestamps are from the elapsed-realtime clock, never wall-clock SSID history. */
internal data class ApObservation(
    val ssid: String?, val bssid: String, val frequency: Int, val rssi: Int?,
    val seenUs: Long, val standard: WifiStandard?, val widthMhz: Int?,
    val security: List<WifiSecurity> = emptyList(),
)

internal enum class ScanOutcome { UPDATED, NOT_ACCEPTED, NOT_UPDATED, TIMED_OUT }
internal enum class ScanGate { AVAILABLE, NO_HARDWARE, WIFI_OFF, NEED_PERMISSION, LOCATION_OFF }

internal sealed interface NearbyScan {
    data object Idle : NearbyScan
    data object Waiting : NearbyScan
    data class Blocked(val gate: ScanGate) : NearbyScan
    data class Report(val outcome: ScanOutcome, val sinceUs: Long, val readUs: Long, val readAtMillis: Long, val aps: List<ApObservation>,
        val confirmedAtMillis: Long? = readAtMillis.takeIf { outcome == ScanOutcome.UPDATED }) : NearbyScan
}

internal object NearbyWifi {
    private val capabilities = Regex("""\[([^\[\]]+)\]""")
    private val wpaProtocols = setOf("WPA", "WPA2", "WPA3", "RSN")
    private val mac = Regex("(?i)[0-9a-f]{2}(:[0-9a-f]{2}){5}")
    fun bssid(raw: String?): String? = raw?.takeIf {
        mac.matches(it) && WifiCodes.bssid(it) != null && it != "00:00:00:00:00:00" && !it.equals("ff:ff:ff:ff:ff:ff", true)
    }?.lowercase(Locale.ROOT)

    /** Older Android reports capability tokens, not the negotiated security of the active link. */
    fun advertisedSecurity(raw: String?): List<WifiSecurity> {
        val caps = raw.orEmpty().uppercase(Locale.ROOT)
        val blocks = capabilities.findAll(caps).map { it.groupValues[1] }.toList()
        return buildList {
            for (block in blocks) {
                val protocol = block.substringBefore('-')
                if (block == "WEP") add(WifiSecurity.WEP)
                val tokens = block.substringAfter('-', "").split('-', '+')
                if (protocol == "WAPI") {
                    when (tokens.firstOrNull()) {
                        "PSK" -> add(WifiSecurity.WAPI_PSK)
                        "CERT" -> add(WifiSecurity.WAPI_CERT)
                    }
                } else if (protocol in wpaProtocols) {
                    for (token in tokens) {
                        when (token) {
                            "PSK", "FT/PSK" -> add(WifiSecurity.WPA_PSK)
                            "SAE", "FT/SAE" -> add(WifiSecurity.WPA3_PERSONAL)
                            "EAP", "FT/EAP" -> add(if (protocol == "WPA3") WifiSecurity.WPA3_ENTERPRISE else WifiSecurity.WPA_ENTERPRISE)
                            "EAP_SUITE_B_192" -> add(WifiSecurity.WPA3_ENTERPRISE_192)
                            "OWE" -> add(WifiSecurity.OWE)
                            "OWE_TRANSITION" -> {
                                add(WifiSecurity.OWE)
                                add(WifiSecurity.OPEN)
                            }
                        }
                    }
                }
            }
            // Never infer open security from an unrecognised or empty capability string.
            if (caps == "[ESS]") add(WifiSecurity.OPEN)
        }.distinct()
    }

    fun reportedName(raw: String?): String? = raw?.takeUnless { name ->
        name.isEmpty() || name == WifiCodes.UNKNOWN_SSID || name.all { it == '\u0000' }
    }

    // SSIDs are labels, not identities. Hidden names must not become one fictitious network.
    fun groups(aps: List<ApObservation>): List<List<ApObservation>> =
        aps.mapNotNull { ap -> bssid(ap.bssid)?.let { ap.copy(bssid = it) } }
            .sortedWith(compareByDescending<ApObservation> { it.seenUs }.thenByDescending { it.rssi ?: Int.MIN_VALUE })
            .distinctBy { it.bssid }
            .sortedWith(compareByDescending<ApObservation> { it.rssi ?: Int.MIN_VALUE }.thenBy { it.bssid })
            .groupBy { it.ssid to (if (it.ssid == null) it.bssid else null) }.values.toList()

    fun currentObservation(report: NearbyScan.Report, ap: ApObservation) =
        report.outcome == ScanOutcome.UPDATED && ap.seenUs > 0 && ap.seenUs in report.sinceUs..report.readUs
}
