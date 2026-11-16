package com.adscreen.player.core.update

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import java.io.File

/**
 * Launches the system package installer for a downloaded, FileProvider-backed
 * APK. The provider authority is `${applicationId}.fileprovider`, matching the
 * manifest entry, so debug builds (suffix `.debug`) resolve their own cache.
 */
object ApkInstaller {
    fun install(context: Context, apkFile: File): Boolean {
        if (!apkFile.exists() || apkFile.length() <= 0) return false

        return try {
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )

            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            context.startActivity(intent)
            true
        } catch (e: Exception) {
            false
        }
    }
}
