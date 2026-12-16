package com.leunos.ipinfo.util

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper

/**
 * Event-driven notification that connectivity came back (a validated network). Registered only while
 * the offline screen is showing; no polling.
 */
class NetworkReturnWatcher(private val connectivityManager: ConnectivityManager, private val onReturned: () -> Unit) {
    private val handler = Handler(Looper.getMainLooper())
    private val settled = Runnable { if (callback != null) onReturned() }
    private var callback: ConnectivityManager.NetworkCallback? = null

    fun start(skipInitialValidation: Boolean) {
        if (callback != null) return
        var waitForLoss = skipInitialValidation
        val newCallback = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
                if (callback !== this) return
                if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                ) {
                    if (!waitForLoss && !handler.hasCallbacks(settled)) handler.postDelayed(settled, SETTLE_MS)
                } else {
                    waitForLoss = false
                    handler.removeCallbacks(settled)
                }
            }

            override fun onLost(network: Network) {
                if (callback !== this) return
                waitForLoss = false
                handler.removeCallbacks(settled)
            }
        }
        runCatching { connectivityManager.registerDefaultNetworkCallback(newCallback, handler) }
            .onSuccess { callback = newCallback }
    }

    fun stop() {
        handler.removeCallbacks(settled)
        callback?.let { runCatching { connectivityManager.unregisterNetworkCallback(it) } }
        callback = null
    }

    private companion object {
        const val SETTLE_MS = 800L
    }
}
