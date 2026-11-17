package com.adscreen.player.core.network

import android.app.admin.DevicePolicyManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.util.Log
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
                val stillDisabled = try {
                    !wm.isWifiEnabled
                } catch (_: Exception) {
                    true
                }
                if (stillDisabled) {
                    enableWifiViaDeviceOwnerShell(reason)
                }
            }

            val nowEnabled = try {
                wm.isWifiEnabled
            } catch (_: Exception) {
                false
            }
            if (nowEnabled && !hasValidatedInternet()) {
                reconnectIfDue(wm, reason)
            }
        } catch (e: Exception) {
            Log.w(TAG, "Wi-Fi recovery failed ($reason)", e)
        }
    }

    /**
     * Starts the 15-second lightweight recovery loop. It only performs work when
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

    private fun enableWifiViaDeviceOwnerShell(reason: String) {
        try {
            val dpm = appContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
            val isDeviceOwner = dpm?.isDeviceOwnerApp(appContext.packageName) == true
            if (!isDeviceOwner) return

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
            // Best effort only; the next watchdog pass retries.
        }
    }

    companion object {
        private const val TAG = "WifiAutoConnector"
        const val WATCHDOG_INTERVAL_MS = 15_000L
        private const val RECONNECT_COOLDOWN_MS = 30_000L
    }
}
