package com.adscreen.player.core.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import com.adscreen.player.BuildConfig
import com.adscreen.player.core.analytics.TelemetryCredentials
import com.adscreen.player.core.util.nowIso8601
import com.adscreen.player.data.api.DeviceApiClient
import com.adscreen.player.data.api.DeviceUnpairedException
import com.adscreen.player.data.model.HeartbeatRequest
import com.adscreen.player.data.model.HeartbeatResponse
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** Public, cache-busted reachability probe. Router-only Wi-Fi fails here. */
const val INTERNET_PROBE_URL = "https://adscreen-web.vercel.app/api/health"

private const val RETRY_INTERVAL_MS = 30_000L

/** Player state needed to build an urgent heartbeat. */
data class HeartbeatContext(
    val kioskCapability: String,
    val kioskActive: Boolean,
    val currentItem: String?,
    val storageFreeBytes: Long,
    val playbackState: String
)

/** Exact facts sent to /api/v1/device/heartbeat. */
data class ConnectivitySnapshot(
    val activatedAt: String?,
    val wifiConnected: Boolean,
    val wifiConnectedAt: String?,
    val hasInternet: Boolean,
    val internetVerifiedAt: String?
)

/**
 * Wi-Fi / internet state machine for AdScreen v1.5.0.
 *
 * NetworkCapabilities alone are not trusted: a captive portal or a router with
 * no ISP uplink reports INTERNET + VALIDATED while having no real internet, so
 * every candidate network must also pass a 5-second HTTPS probe against
 * /api/health. On the first verified transition the monitor sends an urgent
 * heartbeat, then flushes the durable proof-of-play queue and pulls a fresh
 * manifest. While Wi-Fi is up but the probe keeps failing it retries every
 * 30 seconds, so an ISP recovery syncs without anyone toggling Wi-Fi.
 */
class ConnectivityMonitor(
    context: Context,
    private val apiClient: DeviceApiClient,
    private val store: ConnectivityStateStore,
    private val credentials: suspend () -> TelemetryCredentials?,
    private val heartbeatContext: () -> HeartbeatContext,
    private val onHeartbeat: suspend (HeartbeatResponse) -> Unit,
    private val onVerifiedFlush: suspend () -> Unit,
    private val onUnpaired: () -> Unit
) {
    private val appContext = context.applicationContext
    private val evaluateMutex = Mutex()
    private var scope: CoroutineScope? = null
    private var callback: ConnectivityManager.NetworkCallback? = null
    private var retryJob: Job? = null
    private var verifiedNotified = false

    private val probeClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(5, TimeUnit.SECONDS)
        .writeTimeout(5, TimeUnit.SECONDS)
        .callTimeout(5, TimeUnit.SECONDS)
        .build()

    fun start(coroutineScope: CoroutineScope) {
        if (callback != null) return
        scope = coroutineScope
        store.ensureActivatedAt()

        try {
            val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val networkCallback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    launchEvaluate("wifi-available")
                }

                override fun onCapabilitiesChanged(
                    network: Network,
                    networkCapabilities: NetworkCapabilities
                ) {
                    launchEvaluate("wifi-capabilities")
                }

                override fun onLost(network: Network) {
                    verifiedNotified = false
                    launchEvaluate("wifi-lost")
                }
            }
            // No VALIDATED filter: Wi-Fi-only networks must also be observed so
            // the portal can show "Wi-Fi Only (No Internet)".
            val request = NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .build()
            cm.registerNetworkCallback(request, networkCallback)
            callback = networkCallback
        } catch (_: Exception) {
            // The startup check and 30s retry loop still cover this device.
        }

        launchEvaluate("startup")
    }

    fun stop() {
        retryJob?.cancel()
        retryJob = null
        try {
            callback?.let {
                val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                cm.unregisterNetworkCallback(it)
            }
        } catch (_: Exception) {
        } finally {
            callback = null
            scope = null
        }
    }

    private fun launchEvaluate(reason: String) {
        scope?.launch(Dispatchers.IO) { evaluate(reason) }
    }

    private suspend fun evaluate(reason: String) = evaluateMutex.withLock {
        val before = store.read()
        val wifi = detectWifi()
        var eventType = "heartbeat"

        when {
            wifi.connected && !before.wifiConnected -> {
                store.setWifiConnected(true, nowIso8601())
                eventType = "wifi_connected"
            }
            !wifi.connected && before.wifiConnected -> {
                verifiedNotified = false
                store.setWifiDisconnected()
                eventType = "wifi_lost"
            }
        }

        val state = store.read()
        if (!state.wifiConnected) {
            retryJob?.cancel()
            retryJob = null
            if (eventType == "wifi_lost") sendHeartbeat(eventType)
            return@withLock
        }

        if (!wifi.validated || !probeInternet()) {
            if (state.hasInternet) {
                verifiedNotified = false
                store.setInternetLost()
                eventType = "internet_lost"
            }
            startRetryLoop()
            if (eventType == "internet_lost") sendHeartbeat(eventType)
            return@withLock
        }

        val newlyVerified = !state.hasInternet
        if (newlyVerified) {
            store.setInternetVerified(nowIso8601())
        }
        retryJob?.cancel()
        retryJob = null

        if (!verifiedNotified) {
            verifiedNotified = true
            val urgentEvent = when {
                reason == "startup" -> "app_start"
                newlyVerified -> "internet_verified"
                eventType != "heartbeat" -> eventType
                else -> "internet_verified"
            }
            // 1) urgent heartbeat with every exact timestamp,
            // 2) durable proof-of-play flush, 3) fresh manifest.
            sendHeartbeat(urgentEvent)
            onVerifiedFlush()
        }
    }

    private fun startRetryLoop() {
        val current = scope ?: return
        if (retryJob?.isActive == true) return
        retryJob = current.launch(Dispatchers.IO) {
            while (isActive) {
                delay(RETRY_INTERVAL_MS)
                val state = store.read()
                if (!state.wifiConnected || state.hasInternet) break
                evaluate("30s-retry")
            }
        }
    }

    private fun detectWifi(): WifiNetwork {
        val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return WifiNetwork(false, false)
        try {
            for (network in cm.allNetworks) {
                val caps = cm.getNetworkCapabilities(network) ?: continue
                if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                    return WifiNetwork(
                        connected = true,
                        validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                    )
                }
            }
            val activeCaps = cm.activeNetwork?.let { cm.getNetworkCapabilities(it) }
            if (activeCaps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true) {
                return WifiNetwork(
                    connected = true,
                    validated = activeCaps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                        activeCaps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                )
            }
        } catch (_: Exception) {
        }
        return WifiNetwork(false, false)
    }

    private suspend fun probeInternet(): Boolean = withContext(Dispatchers.IO) {
        try {
            val request = Request.Builder()
                .url(INTERNET_PROBE_URL)
                .header("Cache-Control", "no-store")
                .get()
                .build()
            probeClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext false
                val body = response.body?.string().orEmpty()
                JSONObject(body).optBoolean("ok", false)
            }
        } catch (_: Exception) {
            false
        }
    }

    private suspend fun sendHeartbeat(eventType: String) {
        val creds = credentials() ?: return
        val state = store.read()
        val context = heartbeatContext()
        val request = HeartbeatRequest(
            appVersion = BuildConfig.VERSION_NAME,
            kioskCapability = context.kioskCapability,
            kioskActive = context.kioskActive,
            currentItem = context.currentItem,
            storageFreeBytes = context.storageFreeBytes,
            playbackState = context.playbackState,
            activatedAt = state.activatedAt,
            wifiConnected = state.wifiConnected,
            wifiConnectedAt = state.wifiConnectedAt,
            hasInternet = state.hasInternet,
            internetVerifiedAt = state.internetVerifiedAt,
            eventType = eventType
        )
        val result = apiClient.heartbeat(creds.serverUrl, creds.deviceId, creds.deviceSecret, request)
        if (result.exceptionOrNull() is DeviceUnpairedException) {
            onUnpaired()
            return
        }
        result.getOrNull()?.let { onHeartbeat(it) }
    }

    /** Snapshot for diagnostics and the periodic heartbeat loop. */
    fun snapshot(): ConnectivitySnapshot = store.read().let { state ->
        ConnectivitySnapshot(
            activatedAt = state.activatedAt,
            wifiConnected = state.wifiConnected,
            wifiConnectedAt = state.wifiConnectedAt,
            hasInternet = state.hasInternet,
            internetVerifiedAt = state.internetVerifiedAt
        )
    }

    private data class WifiNetwork(val connected: Boolean, val validated: Boolean)
}
