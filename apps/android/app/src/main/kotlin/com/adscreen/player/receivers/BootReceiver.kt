package com.adscreen.player.receivers

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import com.adscreen.player.core.network.ConnectivityStateStore
import com.adscreen.player.core.network.WifiAutoConnector
import com.adscreen.player.player.PlayerActivity

class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action !in BOOT_ACTIONS) return

        Log.i(TAG, "Boot event received ($action). Recovering Wi-Fi and launching player...")

        // Persist the first boot/activation timestamp before any network work.
        // Device-protected storage is available even for LOCKED_BOOT_COMPLETED,
        // and "first write wins" keeps this as the original activation time.
        try {
            val activatedAt = ConnectivityStateStore(context.applicationContext)
                .ensureActivatedAt()
            Log.i(TAG, "Activation timestamp: $activatedAt")
        } catch (e: Exception) {
            Log.w(TAG, "Could not persist activation timestamp at boot", e)
        }

        // Many commercial signage panels power on with Wi-Fi disabled and no
        // operator on site. Reclaim the radio before the player starts so the
        // first manifest fetch does not fail.
        try {
            WifiAutoConnector(context.applicationContext).reclaimWifi("boot:$action")
        } catch (e: Exception) {
            Log.w(TAG, "Wi-Fi recovery during boot failed", e)
        }
        scheduleWifiWatchdog(context)

        // OFFLINE-FIRST COLD BOOT: PlayerActivity publishes its cached playlist
        // to the active ad slot before it starts any network/heartbeat work, so
        // BOOT_COMPLETED startup plays ads while the shop Wi-Fi router is still
        // booting. No OTA scheduling happens here; all OTA calls are commented
        // out in PlayerActivity/UpdateWorker for version testing.
        //
        // LOCKED_BOOT_COMPLETED fires before the credential-encrypted storage is
        // unlocked. The activity may not be launchable yet; BOOT_COMPLETED (or
        // the HOME intent filter) will start it once the device is unlocked.
        try {
            val launchIntent = Intent(context, PlayerActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            context.startActivity(launchIntent)
        } catch (e: Exception) {
            Log.w(TAG, "Player launch deferred until unlock", e)
        }
    }

    companion object {
        private const val TAG = "BootReceiver"

        /** Persistent 10-second Wi-Fi watchdog, independent of Activity lifetime. */
        fun scheduleWifiWatchdog(context: Context) {
            try {
                val alarm = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val intent = Intent(context, WifiWatchdogReceiver::class.java).apply {
                    action = WifiWatchdogReceiver.ACTION
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
                val pending = PendingIntent.getBroadcast(
                    context.applicationContext,
                    9102,
                    intent,
                    flags
                )
                val trigger = System.currentTimeMillis() + WifiAutoConnector.WATCHDOG_INTERVAL_MS
                // Exact one-shot alarm; WifiWatchdogReceiver re-arms itself after
                // every pass, so the 10s cadence survives process death.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarm.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        trigger,
                        pending
                    )
                } else {
                    @Suppress("DEPRECATION")
                    alarm.setExact(AlarmManager.RTC_WAKEUP, trigger, pending)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to schedule Wi-Fi watchdog", e)
            }
        }

        private val BOOT_ACTIONS = setOf(
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_LOCKED_BOOT_COMPLETED,
            "android.intent.action.QUICKBOOT_POWERON",
            "com.htc.intent.action.QUICKBOOT_POWERON"
        )
    }
}
