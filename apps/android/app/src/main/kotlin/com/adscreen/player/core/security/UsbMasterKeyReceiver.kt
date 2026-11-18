package com.adscreen.player.core.security

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Environment
import android.util.Log
import com.adscreen.player.player.PlayerActivity
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File

/**
 * USB Pen Drive Master Kill-Switch.
 *
 * Listens for ACTION_MEDIA_MOUNTED and scans every mounted removable volume for
 * `adscreen_master.key`. When the JSON contains the exact master key the player
 * is launched with [EXTRA_MASTER_KEY_UNLOCK], which immediately releases
 * LockTask/kiosk mode and opens the full-screen Technician Control Panel.
 *
 * USB storage is intentionally never restricted: no
 * DISALLOW_USB_FILE_TRANSFER / DISALLOW_MOUNT_PHYSICAL_MEDIA flags are used.
 */
class UsbMasterKeyReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_MEDIA_MOUNTED) return

        val pendingResult = goAsync()
        Thread {
            try {
                if (findMasterKey(context) == null) return@Thread
                Log.w(TAG, "Valid adscreen_master.key detected on removable media")

                val launch = Intent(context, PlayerActivity::class.java).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP
                    )
                    putExtra(EXTRA_MASTER_KEY_UNLOCK, true)
                }
                context.startActivity(launch)
            } catch (e: Exception) {
                Log.w(TAG, "USB master-key check failed", e)
            } finally {
                pendingResult.finish()
            }
        }.start()
    }

    companion object {
        private const val TAG = "UsbMasterKeyReceiver"
        const val EXTRA_MASTER_KEY_UNLOCK = "com.adscreen.player.EXTRA_MASTER_KEY_UNLOCK"
        const val MASTER_KEY_VALUE = "ADSCN-9F4E2B7A-81C3-4D6E-B902-7F3A1C8E5D4B-MASTER"
        private const val KEY_FILE_NAME = "adscreen_master.key"
        private const val MAX_KEY_FILE_BYTES = 64L * 1024L
        private const val MAX_SCAN_DEPTH = 2
        private val json = Json { ignoreUnknownKeys = true }

        /** Lightweight check used by the 5-second watchdog and onResume. */
        fun hasMasterKey(context: Context): Boolean = findMasterKey(context) != null

        fun findMasterKey(context: Context): File? {
            for (root in candidateRoots(context)) {
                val key = findKeyFile(root, MAX_SCAN_DEPTH)
                if (key != null && isValidMasterKey(key)) return key
            }
            return null
        }

        private fun candidateRoots(context: Context): List<File> {
            val roots = linkedSetOf<File>()

            fun addRoot(file: File?) {
                try {
                    if (file != null && file.exists() && file.isDirectory) roots.add(file)
                } catch (_: Exception) {
                    // Unreadable mounts are ignored.
                }
            }

            try {
                File("/storage").listFiles()?.forEach { child ->
                    val name = child.name.lowercase()
                    if (name != "emulated" && name != "self" && name != "enc_emulated") {
                        addRoot(child)
                    }
                }
            } catch (_: Exception) {
            }

            try {
                File("/mnt").listFiles()?.forEach { child ->
                    if (child.name.startsWith("usb", ignoreCase = true)) addRoot(child)
                }
            } catch (_: Exception) {
            }

            try {
                File("/mnt/media_rw").listFiles()?.forEach { addRoot(it) }
            } catch (_: Exception) {
            }

            // Some Android TV / signage firmware exposes removable volumes only
            // through the app-scoped external storage parent.
            try {
                context.getExternalFilesDirs(null).forEach { dir ->
                    val volume = dir?.parentFile?.parentFile
                    if (volume != null &&
                        volume.absolutePath.startsWith("/storage/") &&
                        !volume.absolutePath.startsWith("/storage/emulated")
                    ) {
                        addRoot(volume)
                    }
                }
            } catch (_: Exception) {
            }

            if (roots.isEmpty()) {
                val fallback = Environment.getExternalStorageDirectory()
                if (fallback != null && fallback.absolutePath.startsWith("/storage/")) {
                    addRoot(fallback)
                }
            }

            return roots.toList()
        }

        private fun findKeyFile(directory: File, depth: Int): File? {
            if (depth < 0) return null
            val children = try {
                directory.listFiles()
            } catch (_: Exception) {
                null
            } ?: return null

            for (child in children) {
                try {
                    if (child.isFile && child.name.equals(KEY_FILE_NAME, ignoreCase = true)) {
                        return child
                    }
                } catch (_: Exception) {
                }
            }

            if (depth == 0) return null
            for (child in children) {
                try {
                    if (!child.isDirectory || child.name.startsWith(".")) continue
                    // Skip giant system trees that commonly live on the volume.
                    if (child.name.equals("Android", ignoreCase = true)) continue
                    val nested = findKeyFile(child, depth - 1)
                    if (nested != null) return nested
                } catch (_: Exception) {
                }
            }
            return null
        }

        private fun isValidMasterKey(file: File): Boolean {
            return try {
                if (!file.canRead() || file.length() <= 0L || file.length() > MAX_KEY_FILE_BYTES) {
                    return false
                }
                val raw = file.readText(Charsets.UTF_8)
                val value = json.parseToJsonElement(raw)
                    .jsonObject["master_key"]
                    ?.jsonPrimitive
                    ?.contentOrNull
                    ?.trim()
                value == MASTER_KEY_VALUE
            } catch (e: Exception) {
                Log.w(TAG, "Ignoring unreadable key file: ${file.absolutePath}", e)
                false
            }
        }
    }
}
