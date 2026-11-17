package com.adscreen.player.core.network

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.provider.Settings
import android.util.Log
import com.adscreen.player.receivers.KioskDeviceAdminReceiver
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicLong

/**
 * Keeps commercial signage standees online after a power cut.
 *
 * Wi-Fi is normally disabled at boot on many Android TV boxes / commercial
 * panels, which leaves the player stuck offline forever because nobody is
 * around to open Settings. This helper:
 *
 *  1. Re-enables Wi-Fi via the public API (works on Android 9 and below and on
 *     panels that allow apps to toggle the radio).
 *  2. Falls back to `svc wifi enable` on Device Owner devices, which is the
 *     shell-safe path on newer Android releases.
 *  3. Reconnects to a saved network when Wi-Fi is on but the link is down.
 *
 * The recurring watchdog only runs while the device has no validated internet,
 * so it stays dormant (and battery friendly) on healthy screens.
 */
class WifiAutoConnector(context: Context) {

    private val appContext = context.applicationContext
    private val wifiManager =
        appContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
    private val connectivityManager =
        appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager

    private var watchdogJob: Job? = null
    private val lastReconnectAtMs = AtomicLong(0L)

    fun hasValidatedInternet(): Boolean {
        return try {
            val cm = connectivityManager ?: return false
            val network = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(network) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Runs a single recovery pass. Safe to call from boot, onCreate and onResume.
     */
    @Suppress("DEPRECATION")
    fun reclaimWifi(reason: String) {
        val wm = wifiManager ?: return
        try {
            val enabled = try {
                wm.isWifiEnabled
            } catch (_: Exception) {
                false
            }

            if (!enabled) {
                Log.i(TAG, "Wi-Fi disabled ($reason); requesting enable")
                try {
                    wm.isWifiEnabled = true
                } catch (e: Exception) {
                    Log.w(TAG, "Public Wi-Fi enable rejected ($reason): ${e.message}")
                }

                // Some Android 10+ builds silently ignore the public setter
                // unless the app is a system/device owner app.
                // Always escalate on Device Owner: pin WIFI_ON in global settings
                // and run `svc wifi enable` when the public setter was ignored.
                enableWifiViaDeviceOwner(reason)
            }

            val nowEnabled = try {
                wm.isWifiEnabled
            } catch (_: Exception) {
                false
            }
            if (nowEnabled && !hasValidatedInternet()) {
                reconnectIfDue(wm, reason)
                enableSavedNetworks(wm, reason)
            }
        } catch (e: Exception) {
            Log.w(TAG, "Wi-Fi recovery failed ($reason)", e)
        }
    }

    /**
     * Starts the 10-second lightweight recovery loop. It only performs work when
     * the device currently has no validated internet connection.
     */
    fun startWatchdog(scope: CoroutineScope) {
        if (watchdogJob?.isActive == true) return
        watchdogJob = scope.launch(Dispatchers.IO) {
            while (isActive) {
                try {
                    if (!hasValidatedInternet()) {
                        reclaimWifi("watchdog")
                    }
                } catch (_: Exception) {
                    // Keep the watchdog alive across transient service errors.
                }
                delay(WATCHDOG_INTERVAL_MS)
            }
        }
    }

    fun stopWatchdog() {
        watchdogJob?.cancel()
        watchdogJob = null
    }

    @Suppress("DEPRECATION")
    private fun reconnectIfDue(wm: WifiManager, reason: String) {
        val now = System.currentTimeMillis()
        val last = lastReconnectAtMs.get()
        if (now - last < RECONNECT_COOLDOWN_MS) return
        if (!lastReconnectAtMs.compareAndSet(last, now)) return
        try {
            Log.i(TAG, "Wi-Fi enabled but no validated internet ($reason); reconnecting")
            wm.reconnect()
        } catch (e: Exception) {
            Log.w(TAG, "Wi-Fi reconnect failed", e)
        }
    }

    /**
     * Re-enable every saved network. Some Android TV boxes mark configured
     * networks disabled after a power cut, so `reconnect()` alone never joins
     * the router again.
     */
    @Suppress("DEPRECATION")
    private fun enableSavedNetworks(wm: WifiManager, reason: String) {
        try {
            val networks = wm.configuredNetworks ?: return
            var enabled = 0
            for (network in networks) {
                try {
                    if (wm.enableNetwork(network.networkId, true)) enabled++
                } catch (_: Exception) {
                    // Keep trying the remaining saved networks.
                }
            }
            if (enabled > 0) {
                Log.i(TAG, "Re-enabled $enabled saved Wi-Fi network(s) ($reason)")
            }
        } catch (e: Exception) {
            Log.w(TAG, "Saved Wi-Fi network recovery failed ($reason)", e)
        }
    }

    /**
     * Device Owner escalation: pin `Settings.Global.WIFI_ON`, then use the
     * shell command as a fallback on builds that ignore both the public API
     * and the global setting.
     */
    private fun enableWifiViaDeviceOwner(reason: String) {
        try {
            val dpm = appContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            val isDeviceOwner = dpm?.isDeviceOwnerApp(appContext.packageName) == true
            if (!isDeviceOwner || dpm == null) return

            val admin = ComponentName(appContext, KioskDeviceAdminReceiver::class.java)
            try {
                dpm.setGlobalSetting(admin, Settings.Global.WIFI_ON, "1")
                Log.i(TAG, "Pinned Settings.Global.WIFI_ON=1 via Device Owner ($reason)")
            } catch (e: Exception) {
                Log.w(TAG, "Device Owner WIFI_ON global setting failed ($reason)", e)
            }

            // Never block the caller (frequently the main thread). Shell access
            // can take a moment while the radio service responds.
            Thread {
                try {
                    Log.i(TAG, "Enabling Wi-Fi through Device Owner shell ($reason)")
                    Runtime.getRuntime().exec(arrayOf("svc", "wifi", "enable"))
                } catch (e: Exception) {
                    Log.w(TAG, "svc wifi enable failed", e)
                }
            }.apply {
                name = "adscreen-wifi-enable"
                isDaemon = true
                start()
            }
        } catch (_: Exception) {
            // Best effort only; the next 10s watchdog pass retries.
        }
    }

    companion object {
        private const val TAG = "WifiAutoConnector"
        const val WATCHDOG_INTERVAL_MS = 10_000L
        private const val RECONNECT_COOLDOWN_MS = 10_000L
    }
}
