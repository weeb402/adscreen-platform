package com.adscreen.player.core.network

import android.content.Context
import com.adscreen.player.core.util.nowIso8601

/** Exact, durable connectivity facts last reported by this standee. */
data class ConnectivityState(
    val activatedAt: String?,
    val wifiConnected: Boolean,
    val wifiConnectedAt: String?,
    val hasInternet: Boolean,
    val internetVerifiedAt: String?
)

/**
 * Device-protected storage for boot-time telemetry.
 *
 * EncryptedSharedPreferences are unavailable during LOCKED_BOOT_COMPLETED, so
 * activation and Wi-Fi facts live in their own private preferences file. The
 * first activation timestamp is never overwritten by later boots/app starts.
 */
class ConnectivityStateStore(context: Context) {
    private val prefs = context.createDeviceProtectedStorageContext()
        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    /** First activation wins; returns the persisted ISO-8601 UTC timestamp. */
    @Synchronized
    fun ensureActivatedAt(nowIso: String = nowIso8601()): String {
        val existing = prefs.getString(KEY_ACTIVATED_AT, null)
        if (!existing.isNullOrBlank()) return existing
        prefs.edit().putString(KEY_ACTIVATED_AT, nowIso).commit()
        return nowIso
    }

    fun getActivatedAt(): String? = prefs.getString(KEY_ACTIVATED_AT, null)

    @Synchronized
    fun setWifiConnected(connected: Boolean, atIso: String) {
        prefs.edit()
            .putBoolean(KEY_WIFI_CONNECTED, connected)
            .putString(KEY_WIFI_CONNECTED_AT, atIso)
            .commit()
    }

    @Synchronized
    fun setWifiDisconnected() {
        prefs.edit()
            .putBoolean(KEY_WIFI_CONNECTED, false)
            .putBoolean(KEY_HAS_INTERNET, false)
            .commit()
    }

    @Synchronized
    fun setInternetVerified(atIso: String) {
        prefs.edit()
            .putBoolean(KEY_WIFI_CONNECTED, true)
            .putBoolean(KEY_HAS_INTERNET, true)
            .putString(KEY_INTERNET_VERIFIED_AT, atIso)
            .commit()
    }

    @Synchronized
    fun setInternetLost() {
        prefs.edit().putBoolean(KEY_HAS_INTERNET, false).commit()
    }

    @Synchronized
    fun read(): ConnectivityState = ConnectivityState(
        activatedAt = prefs.getString(KEY_ACTIVATED_AT, null),
        wifiConnected = prefs.getBoolean(KEY_WIFI_CONNECTED, false),
        wifiConnectedAt = prefs.getString(KEY_WIFI_CONNECTED_AT, null),
        hasInternet = prefs.getBoolean(KEY_HAS_INTERNET, false),
        internetVerifiedAt = prefs.getString(KEY_INTERNET_VERIFIED_AT, null)
    )

    private companion object {
        const val PREFS_NAME = "adscreen_connectivity"
        const val KEY_ACTIVATED_AT = "activated_at"
        const val KEY_WIFI_CONNECTED = "wifi_connected"
        const val KEY_WIFI_CONNECTED_AT = "wifi_connected_at"
        const val KEY_HAS_INTERNET = "has_internet"
        const val KEY_INTERNET_VERIFIED_AT = "internet_verified_at"
    }
}
