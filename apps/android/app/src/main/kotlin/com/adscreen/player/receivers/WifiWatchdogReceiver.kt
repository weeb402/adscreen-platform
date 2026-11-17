package com.adscreen.player.receivers

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.adscreen.player.core.network.WifiAutoConnector

/**
 * Alarm-driven, process-independent Wi-Fi watchdog.
 *
 * The Activity coroutine watchdog covers the normal foreground case; this
 * receiver guarantees recovery still runs after the Activity is killed or the
 * panel is locked, because it is scheduled directly with AlarmManager on boot.
 */
class WifiWatchdogReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION) return
        try {
            val connector = WifiAutoConnector(context.applicationContext)
            if (!connector.hasValidatedInternet()) {
                connector.reclaimWifi("alarm-watchdog")
            }
        } catch (_: Exception) {
            // Next 10s alarm retries.
        } finally {
            BootReceiver.scheduleWifiWatchdog(context.applicationContext)
        }
    }

    companion object {
        const val ACTION = "com.adscreen.player.WIFI_WATCHDOG"
    }
}
