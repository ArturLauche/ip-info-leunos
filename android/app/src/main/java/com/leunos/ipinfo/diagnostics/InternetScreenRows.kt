package com.leunos.ipinfo.diagnostics

import android.content.Context
import android.text.format.DateFormat
import com.leunos.ipinfo.R
import com.leunos.ipinfo.diagnostics.model.*
import java.util.Date

/** The first screen answers "what connection am I using?"; detailed routing and link readings stay one tap away. */
internal fun screenRows(
    context: Context, presenter: DiagnosticsPresenter, model: DiagnosticsModel, scan: NearbyScan,
    expanded: Boolean, access: LocationAccess,
): List<DiagnosticsRow> = buildList {
    fun s(id: Int) = context.getString(id)
    add(DiagnosticsRow.Intro)
    val advanced = mutableListOf<DiagnosticsRow>()
    val allRows = presenter.rows(model)
    val overviewHeader = allRows.filterIsInstance<DiagnosticsRow.Header>().firstOrNull { it.id == "section-OVERVIEW" }
    if (overviewHeader != null) {
        add(overviewHeader)
        val overview = allRows.dropWhile { it != overviewHeader }.drop(1).takeWhile { it !is DiagnosticsRow.Header }
        val frontIds = setOf("CONNECTION_TYPE", "VALIDATED", "CAPTIVE_PORTAL", "VPN_UNDERLYING", "VPN_UNDERLYING_UNKNOWN", "VPN_WIFI_NOTE", "NO_NETWORK", "NO_DEFAULT_ROUTE")
        addAll(overview.filter { it.id in frontIds })
        advanced.addAll(overview.filterNot { it.id in frontIds })
    }
    // Highlight the actual attached radio independently of the default/VPN transport.
    val wifiHeader = allRows.filterIsInstance<DiagnosticsRow.Header>().firstOrNull { it.id == "section-WIFI" }
    if (wifiHeader != null) {
        add(wifiHeader)
        val wifi = allRows.dropWhile { it != wifiHeader }.drop(1).takeWhile { it !is DiagnosticsRow.Header }
        val frontIds = setOf("WIFI_SSID", "WIFI_STANDARD", "WIFI_BAND", "WIFI_CHANNEL", "WIFI_SIGNAL", "WIFI_SECURITY")
        val attached = wifi.filter { it.id in frontIds || it is DiagnosticsRow.Notice && it.action != null }
        val rssi = (model.field(FieldKey.WIFI_SIGNAL)?.values?.singleOrNull() as? Value.Dbm)?.dbm
        addAll(attached.map { row ->
            if (row.id == FieldKey.WIFI_SIGNAL.name && row is DiagnosticsRow.Field && rssi != null)
                row.copy(value = signal(context, presenter, rssi)) else row
        })
        val path = (model.field(FieldKey.CONNECTION_TYPE)?.values?.singleOrNull() as? Value.OfTransports)?.transports
        if (path != null && Transport.WIFI !in path && Transport.VPN !in path) {
            add(DiagnosticsRow.Notice("wifi-not-route", s(R.string.nearby_not_route), null, null))
        }
        advanced.addAll(wifi.filterNot { it.id in frontIds || it is DiagnosticsRow.Notice && it.action != null })
    }
    add(DiagnosticsRow.Header("section-nearby", s(R.string.nearby_title), R.drawable.ic_nav_wifi))
    val matching = if (access.canReadWifiIdentity) model.field(FieldKey.WIFI_BSSID)?.copyText?.let(NearbyWifi::bssid) else null
    addAll(nearbyRows(context, presenter, scan, access, matching))
    val remaining = presenter.rows(model.copy(sections = model.sections.filterNot { it.id in setOf(SectionId.WIFI, SectionId.OVERVIEW) }))
    val localNote = remaining.filterIsInstance<DiagnosticsRow.Notice>().firstOrNull { it.id == NoticeKind.LOCAL_VS_PUBLIC.name }
    if (remaining.isNotEmpty() || advanced.isNotEmpty()) {
        add(DiagnosticsRow.Header("section-details", s(R.string.nearby_details), R.drawable.ic_globe))
        add(DiagnosticsRow.Notice("toggle", s(R.string.nearby_details_help),
            s(if (expanded) R.string.nearby_hide else R.string.nearby_show), NoticeAction.TOGGLE_DETAILS))
        if (expanded) {
            addAll(advanced)
            addAll(remaining)
        } else if (localNote != null) add(localNote)
    }
}

private fun signal(c: Context, p: DiagnosticsPresenter, dbm: Int): String {
    val grade = when { dbm >= -55 -> R.string.nearby_strong; dbm >= -70 -> R.string.nearby_good
        dbm >= -80 -> R.string.nearby_fair; else -> R.string.nearby_weak }
    return c.getString(grade) + " · " + p.format(Value.Dbm(dbm))
}

private fun nearbyRows(c: Context, p: DiagnosticsPresenter, scan: NearbyScan, access: LocationAccess, connected: String?): List<DiagnosticsRow> = buildList {
    fun notice(id: Int, button: Int? = null, action: NoticeAction? = null) =
        DiagnosticsRow.Notice("nearby-status", c.getString(id), button?.let { c.getString(it) }, action)
    val gate = (scan as? NearbyScan.Blocked)?.gate ?: when {
        access.permission != LocationPermissionState.PRECISE_GRANTED -> ScanGate.NEED_PERMISSION
        !access.locationServicesEnabled -> ScanGate.LOCATION_OFF
        else -> ScanGate.AVAILABLE
    }
    if (gate != ScanGate.AVAILABLE) {
        add(when (gate) {
            ScanGate.NO_HARDWARE -> notice(R.string.nearby_no_hardware)
            ScanGate.WIFI_OFF -> notice(R.string.nearby_wifi_off)
            ScanGate.LOCATION_OFF -> notice(R.string.nearby_location_off, R.string.diag_action_open_location_settings, NoticeAction.OPEN_LOCATION_SETTINGS)
            else -> if (access.permission == LocationPermissionState.DENIED_PERMANENTLY)
                notice(R.string.nearby_permission, R.string.action_open_app_settings, NoticeAction.OPEN_APP_SETTINGS)
            else notice(R.string.nearby_permission, R.string.diag_action_allow_wifi_name, NoticeAction.REQUEST_LOCATION_PERMISSION)
        })
        return@buildList
    }
    when (scan) {
        is NearbyScan.Blocked, NearbyScan.Idle -> add(notice(R.string.nearby_idle, R.string.nearby_scan, NoticeAction.SCAN_NEARBY))
        NearbyScan.Waiting -> add(notice(R.string.nearby_waiting))
        is NearbyScan.Report -> {
            val label = when (scan.outcome) {
                ScanOutcome.UPDATED -> R.string.nearby_updated
                ScanOutcome.NOT_ACCEPTED -> R.string.nearby_rejected
                ScanOutcome.NOT_UPDATED -> R.string.nearby_cached
                ScanOutcome.TIMED_OUT -> R.string.nearby_timeout
            }
            val summary = notice(label, R.string.nearby_scan_again, NoticeAction.SCAN_NEARBY)
            val confirmed = scan.confirmedAtMillis?.let { Date(it) }
            add(if (confirmed == null) summary else summary.copy(text = summary.text + "\n" +
                c.getString(R.string.nearby_confirmed_at, DateFormat.getDateFormat(c).format(confirmed), DateFormat.getTimeFormat(c).format(confirmed))))
            val groups = NearbyWifi.groups(scan.aps)
            if (groups.isEmpty()) add(DiagnosticsRow.Notice("empty", c.getString(R.string.nearby_empty), null, null))
            for (group in groups) {
                val name = group.first().ssid ?: c.getString(R.string.nearby_name_unavailable)
                for ((index, ap) in group.withIndex()) {
                    val identity = if (ap.bssid == connected) c.getString(R.string.nearby_connected, ap.bssid) else ap.bssid
                    val radio = listOfNotNull(
                        WifiBands.bandOf(ap.frequency)?.let { p.format(Value.Band(it)) },
                        WifiBands.channelOf(ap.frequency)?.let { c.getString(R.string.nearby_channel, it) },
                        ap.widthMhz?.let { c.getString(R.string.nearby_width, it) },
                        ap.rssi?.let { signal(c, p, it) },
                        if (ap.security.isEmpty()) c.getString(R.string.nearby_security_unknown)
                        else ap.security.joinToString(" / ") { p.format(Value.Security(it)) },
                        ap.standard?.let { p.format(Value.Standard(it)) },
                    )
                    val seen = if (ap.seenUs > 0 && ap.seenUs <= scan.readUs) {
                        val date = Date(scan.readAtMillis - (scan.readUs - ap.seenUs) / 1000)
                        c.getString(if (NearbyWifi.currentObservation(scan, ap)) R.string.nearby_seen else R.string.nearby_seen_cached,
                            DateFormat.getDateFormat(c).format(date), DateFormat.getTimeFormat(c).format(date))
                    } else c.getString(R.string.nearby_time_unknown)
                    add(DiagnosticsRow.Field("ap-" + ap.bssid,
                        if (index == 0) name else c.getString(R.string.nearby_same_network, name),
                        listOf(identity, radio.joinToString(" · "), seen).filter { it.isNotEmpty() }.joinToString("\n"),
                        false, null, true))
                }
            }
        }
    }
}
