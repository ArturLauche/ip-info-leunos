package com.leunos.ipinfo.diagnostics

import android.app.Application
import android.os.Build
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.leunos.ipinfo.diagnostics.model.ConnectionEvent
import com.leunos.ipinfo.diagnostics.model.DiagnosticsModel
import com.leunos.ipinfo.diagnostics.model.DiagnosticsModelBuilder
import com.leunos.ipinfo.diagnostics.model.LocationAccess
import com.leunos.ipinfo.diagnostics.model.LocationPermissionState
import com.leunos.ipinfo.diagnostics.model.NetworkSnapshot
import com.leunos.ipinfo.diagnostics.model.NearbyScan
import com.leunos.ipinfo.diagnostics.model.ScanGate
import com.leunos.ipinfo.diagnostics.model.ScanOutcome
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn

/** Holds the live diagnostics model. Callbacks are registered only while the screen is collecting. */
@OptIn(ExperimentalCoroutinesApi::class)
class DiagnosticsViewModel internal constructor(
    application: Application,
    private val nearbySource: NearbyWifiScanner,
) : AndroidViewModel(application) {
    private var scanJob: Job? = null
    private val nearbyState = MutableStateFlow<NearbyScan>(NearbyScan.Idle)
    internal val nearby: StateFlow<NearbyScan> get() = nearbyState

    internal fun requestNearby() {
        if (scanJob?.isActive == true) return
        val gate = nearbySource.gate()
        if (gate != ScanGate.AVAILABLE) {
            nearbyState.value = NearbyScan.Blocked(gate)
            return
        }
        val previous = nearbyState.value as? NearbyScan.Report
        nearbyState.value = NearbyScan.Waiting
        scanJob = viewModelScope.launch {
            val result = nearbySource.request()
            nearbyState.value = if (result is NearbyScan.Report && result.outcome != ScanOutcome.UPDATED && previous != null) {
                if (result.aps.isNotEmpty()) result.copy(confirmedAtMillis = previous.confirmedAtMillis)
                else result.copy(
                    aps = previous.aps,
                    readUs = previous.readUs,
                    readAtMillis = previous.readAtMillis,
                    confirmedAtMillis = previous.confirmedAtMillis,
                )
            } else result
        }
    }

    internal fun clearNearby() {
        scanJob?.cancel()
        scanJob = null
        nearbyState.value = NearbyScan.Idle
    }

    private val source = NetworkSnapshotSource(application)
    private val refreshTick = MutableStateFlow(0)
    private var confirmedTick = 0
    private val confirmations = MutableSharedFlow<Unit>()
    val refreshCompleted = confirmations.asSharedFlow()
    private val access = MutableStateFlow(LocationAccess(LocationPermissionState.NOT_ASKED, locationServicesEnabled = false))

    // In-memory only and free of identifiers: transport, validated and metered flags per change.
    private val events = ArrayDeque<ConnectionEvent>()
    private val eventsFlow = MutableStateFlow<List<ConnectionEvent>>(emptyList())

    private val snapshot: StateFlow<NetworkSnapshot?> = refreshTick
        .flatMapLatest { tick ->
            source.snapshots().onEach {
                // A manual refresh can return the same readings. Confirm only its first fresh
                // snapshot, never an old callback, automatic change or lifecycle resubscription.
                if (tick == refreshTick.value && tick != confirmedTick) {
                    confirmedTick = tick
                    confirmations.emit(Unit)
                }
            }
        }
        .onEach(::record)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(0, replayExpirationMillis = 0), null)

    internal data class Presentation(val model: DiagnosticsModel, val access: LocationAccess)

    // Permissions and rows travel together: never present an older identifier model as newly authorized.
    internal val presentation: StateFlow<Presentation?> = combine(snapshot, access, eventsFlow) { snap, acc, history ->
        if (snap == null) null else Presentation(DiagnosticsModelBuilder.build(snap, acc, Build.VERSION.SDK_INT, history), acc)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(0, replayExpirationMillis = 0), null)

    fun updateAccess(value: LocationAccess) {
        if (value != access.value && value.canReadWifiIdentity) refresh()
        access.value = value
        val gate = nearbySource.gate()
        if (gate != ScanGate.AVAILABLE) {
            scanJob?.cancel()
            scanJob = null
            nearbyState.value = NearbyScan.Blocked(gate)
        } else if (nearbyState.value is NearbyScan.Blocked) {
            nearbyState.value = NearbyScan.Idle
        }
    }

    /** Re-registers the callbacks, which immediately delivers the current state again. */
    fun refresh() {
        refreshTick.value++
    }

    private fun record(snapshot: NetworkSnapshot) {
        val default = snapshot.defaultNetwork
        val event = ConnectionEvent(
            timeMillis = snapshot.capturedAtMillis,
            transports = default?.transports?.sortedBy { it.ordinal }.orEmpty(),
            validated = default?.capabilities?.validated ?: false,
            metered = default?.capabilities?.metered ?: false,
            connected = default != null,
        )
        val last = events.lastOrNull()
        if (last == null || last.copy(timeMillis = 0) != event.copy(timeMillis = 0)) {
            events.addLast(event)
            while (events.size > MAX_EVENTS) events.removeFirst()
            eventsFlow.value = events.toList()
        }
    }

    private companion object {
        const val MAX_EVENTS = 10
    }
}
