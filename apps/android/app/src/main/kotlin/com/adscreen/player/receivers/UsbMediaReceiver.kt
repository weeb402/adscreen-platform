package com.adscreen.player.receivers

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.adscreen.player.core.usb.UsbMediaEvent
import com.adscreen.player.core.usb.UsbMediaEventBus

class UsbMediaReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        val path = intent.data?.path
        Log.i(TAG, "USB media action=$action path=$path")
        when (action) {
            Intent.ACTION_MEDIA_MOUNTED -> UsbMediaEventBus.emit(UsbMediaEvent.Mounted(path))
            Intent.ACTION_MEDIA_UNMOUNTED,
            Intent.ACTION_MEDIA_EJECT,
            Intent.ACTION_MEDIA_REMOVED -> UsbMediaEventBus.emit(UsbMediaEvent.Unmounted(path))
        }
    }

    companion object {
        private const val TAG = "UsbMediaReceiver"
    }
}
