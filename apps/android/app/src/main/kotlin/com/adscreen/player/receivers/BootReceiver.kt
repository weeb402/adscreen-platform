package com.adscreen.player.receivers

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.adscreen.player.core.network.WifiAutoConnector
import com.adscreen.player.player.PlayerActivity

class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action !in BOOT_ACTIONS) return

        Log.i(TAG, "Boot event received ($action). Recovering Wi-Fi and launching player...")

        // Many commercial signage panels power on with Wi-Fi disabled and no
        // operator on site. Reclaim the radio before the player starts so the
        // first manifest fetch does not fail.
        try {
            WifiAutoConnector(context.applicationContext).reclaimWifi("boot:$action")
        } catch (e: Exception) {
            Log.w(TAG, "Wi-Fi recovery during boot failed", e)
        }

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

        private val BOOT_ACTIONS = setOf(
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_LOCKED_BOOT_COMPLETED,
            "android.intent.action.QUICKBOOT_POWERON",
            "com.htc.intent.action.QUICKBOOT_POWERON"
        )
    }
}
