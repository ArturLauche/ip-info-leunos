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

    // Android 29–30 used dash-separated aliases inside a dash-delimited protocol block.
    private val legacyAkm = Regex("""(^|\+)(EAP-SHA256|PSK-SHA256|EAP-FILS|SUITE-B-192)(?=[+\-]|$)""")
    private val enterpriseAkm = setOf("EAP", "EAP/SHA1", "EAP/SHA256", "FT/EAP", "EAP_FILS")

    private fun securityTokens(payload: String): Set<String> = legacyAkm.replace(payload) { alias ->
        alias.groupValues[1] + when (alias.groupValues[2]) {
            "EAP-SHA256" -> "EAP/SHA256"
            "PSK-SHA256" -> "PSK/SHA256"
            "EAP-FILS" -> "EAP_FILS"
            else -> "SUITE_B_192"
        }
    }.split('-', '+').toSet()

    /** Older Android reports capability tokens, not the negotiated security of the active link. */
    fun advertisedSecurity(raw: String?): List<WifiSecurity> {
        val caps = raw.orEmpty().uppercase(Locale.ROOT)
        val blocks = capabilities.findAll(caps).map { it.groupValues[1] }.toList()
        val protocols = blocks.map { it.substringBefore('-') to securityTokens(it.substringAfter('-', "")) }
        val wpa = protocols.filter { (protocol, _) -> protocol in wpaProtocols }
        val rsnTokens = wpa.filter { (protocol, _) -> protocol == "RSN" }.flatMap { it.second }.toSet()
        val wpaTokens = wpa.flatMap { it.second }.toSet()
        val suiteB = "SUITE_B_192" in wpaTokens || "EAP_SUITE_B_192" in wpaTokens
        val sha1 = "EAP/SHA1" in rsnTokens
        val sha256 = "EAP/SHA256" in rsnTokens
        val capable = "MFPC" in blocks
        val required = "MFPR" in blocks
        val modern = sha256 && capable && "TKIP" !in wpaTokens && "WEP" !in wpaTokens &&
            "WEP" !in blocks && wpa.none { (protocol, _) -> protocol == "WPA" }
        return buildSet {
            if ("WEP" in blocks) add(WifiSecurity.WEP)
            for ((protocol, tokens) in protocols) {
                if (protocol == "WAPI") {
                    if ("PSK" in tokens) add(WifiSecurity.WAPI_PSK)
                    if ("CERT" in tokens) add(WifiSecurity.WAPI_CERT)
                } else if (protocol in wpaProtocols) {
                    if (tokens.any { it == "PSK" || it == "FT/PSK" || it == "PSK/SHA256" }) add(WifiSecurity.WPA_PSK)
                    if (tokens.any { it == "SAE" || it == "FT/SAE" }) add(WifiSecurity.WPA3_PERSONAL)
                    if ("OWE" in tokens || "OWE_TRANSITION" in tokens) add(WifiSecurity.OWE)
                    if ("OWE_TRANSITION" in tokens) add(WifiSecurity.OPEN)
                }
            }
            // In AOSP, WPA3-only requires PMF and lacks SHA1; transition supports both AKMs and optional PMF.
            when {
                suiteB -> add(WifiSecurity.WPA3_ENTERPRISE_192)
                modern && required && !sha1 -> add(WifiSecurity.WPA3_ENTERPRISE)
                modern && !required && sha1 -> {
                    add(WifiSecurity.WPA_ENTERPRISE)
                    add(WifiSecurity.WPA3_ENTERPRISE)
                }
                wpaTokens.any(enterpriseAkm::contains) -> add(WifiSecurity.WPA_ENTERPRISE)
            }
            // Never infer open security from an unrecognised or empty capability string.
            if (caps == "[ESS]") add(WifiSecurity.OPEN)
        }.toList()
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
