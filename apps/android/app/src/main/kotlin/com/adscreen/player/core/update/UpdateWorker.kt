package com.adscreen.player.core.update

import android.content.Context
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.adscreen.player.BuildConfig
import com.adscreen.player.core.crypto.KeyStoreManager

class UpdateWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        // TODO(RE-ENABLE-OTA): Uncomment after multi-version APK testing is complete.
        // The worker class, imports and all OTA helpers are retained. Only the
        // active execution path is commented out so stale queued work is a no-op.
        /* OTA_DISABLED_FOR_VERSION_TESTING
        return try {
            val keyStoreManager = KeyStoreManager(applicationContext)
            val serverUrl = keyStoreManager.getServerUrl()
            val updateManager = AppUpdateManager(applicationContext.cacheDir)

            val latest = updateManager.fetchLatest(serverUrl) ?: return Result.retry()
            // Explicit strict guard: equal or older manifests are a successful
            // no-op, never a download/install attempt.
            if (latest.versionCode <= BuildConfig.VERSION_CODE) {
                return Result.success()
            }
            val update = updateManager.resolveUpdate(latest, BuildConfig.VERSION_CODE)
                ?: return Result.success()

            val apkFile = updateManager.download(update) { } ?: return Result.retry()

            val installed = if (SilentApkInstaller.isDeviceOwner(applicationContext)) {
                SilentApkInstaller.installSilently(applicationContext, apkFile)
            } else {
                ApkInstaller.install(applicationContext, apkFile)
            }

            if (!installed) {
                Log.w(TAG, "Update install could not be started")
            }
            Result.success()
        } catch (e: Exception) {
            Log.w(TAG, "UpdateWorker failed", e)
            Result.retry()
        }
        */
        return Result.success()
    }

    companion object {
        const val UNIQUE_WORK_NAME = "adscreen_hourly_update_check"
        private const val TAG = "UpdateWorker"
    }
}
