package com.adscreen.player.core.update

import com.adscreen.player.data.model.LatestManifest
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/**
 * A newer release advertised by the public latest.json manifest.
 */
data class AvailableUpdate(
    val versionCode: Int,
    val versionName: String,
    val downloadUrl: String,
    val sha256: String?,
    val sizeBytes: Long = 0L,
    val mandatory: Boolean = false,
    /** Version installed on this screen when the update was resolved. */
    val currentVersionCode: Int = 0
)

/**
 * Fetches the public update manifest, downloads the APK into
 * cacheDir/updates/, verifies its SHA-256 and byte size, and returns the
 * verified file for installation.
 */
class AppUpdateManager(
    private val cacheDir: File,
    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()
) {
    private val json = Json { ignoreUnknownKeys = true }

    fun fetchLatest(serverUrl: String): LatestManifest? {
        return try {
            val url = "${serverUrl.trim().trimEnd('/')}/downloads/latest.json"
            val request = Request.Builder().url(url).get().build()
            httpClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return null
                val body = response.body?.string() ?: return null
                json.decodeFromString<LatestManifest>(body)
            }
        } catch (e: Exception) {
            null
        }
    }

    fun resolveUpdate(latest: LatestManifest?, currentVersionCode: Int): AvailableUpdate? {
        val android = latest?.android ?: return null
        // v1.3.3 hotfix: never offer an update for the installed code itself or
        // for an older/malformed manifest. Comparison is strictly numeric.
        if (latest.versionCode <= 0 || latest.versionCode <= currentVersionCode) return null
        if (!isNewerVersion(currentVersionCode, latest.versionCode)) return null
        if (android.downloadUrl.isBlank()) return null

        return AvailableUpdate(
            versionCode = latest.versionCode,
            versionName = latest.version.ifBlank { android.fileName.removeSuffix(".apk") },
            downloadUrl = android.downloadUrl,
            sha256 = android.sha256,
            sizeBytes = android.sizeBytes,
            mandatory = false,
            currentVersionCode = currentVersionCode
        )
    }

    /**
     * Downloads the APK to cacheDir/updates/adscreen-update.apk. The caller is
     * responsible for running this off the main thread. Rejects corrupted or
     * tampered files if size/hash metadata is provided.
     */
    fun download(
        update: AvailableUpdate,
        onProgress: (percent: Int) -> Unit
    ): File? {
        // Defense in depth: a stale dialog or queued worker must never download
        // the APK already installed on the screen.
        if (!isNewerVersion(update.currentVersionCode, update.versionCode)) return null

        val updatesDir = File(cacheDir, "updates").apply { mkdirs() }
        val target = File(updatesDir, "adscreen-update.apk")
        val tmp = File(updatesDir, "adscreen-update.apk.tmp")

        tmp.delete()

        try {
            val request = Request.Builder().url(update.downloadUrl).get().build()
            val response = httpClient.newCall(request).execute()
            if (!response.isSuccessful) return null

            val body = response.body ?: return null
            val totalBytes = body.contentLength()
            val expectedSize = if (update.sizeBytes > 0) update.sizeBytes else totalBytes

            if (update.sizeBytes > 0 && totalBytes > 0 && totalBytes != update.sizeBytes) {
                return null
            }

            body.byteStream().use { input ->
                FileOutputStream(tmp).use { output ->
                    val buffer = ByteArray(8192)
                    var written = 0L
                    var read: Int
                    while (input.read(buffer).also { read = it } != -1) {
                        output.write(buffer, 0, read)
                        written += read
                        val progressTotal = if (expectedSize > 0) expectedSize else totalBytes
                        if (progressTotal > 0) {
                            onProgress(
                                ((written * 100) / progressTotal)
                                    .toInt()
                                    .coerceIn(0, 100)
                            )
                        }
                    }
                    output.flush()
                }
            }

            if (update.sizeBytes > 0 && tmp.length() != update.sizeBytes) {
                tmp.delete()
                return null
            }

            if (!update.sha256.isNullOrBlank()) {
                val computed = computeSha256(tmp)
                if (!computed.equals(update.sha256, ignoreCase = true)) {
                    tmp.delete()
                    return null
                }
            }

            if (target.exists() && !target.delete()) {
                tmp.delete()
                return null
            }

            if (!tmp.renameTo(target)) {
                tmp.delete()
                return null
            }

            onProgress(100)
            return target
        } catch (e: Exception) {
            tmp.delete()
            return null
        }
    }

    private fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { stream ->
            val buffer = ByteArray(8192)
            var read: Int
            while (stream.read(buffer).also { read = it } != -1) {
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    companion object {
        /**
         * Version codes are strictly increasing positive integers. A candidate
         * of 0 or lower is invalid and must never trigger an update.
         */
        fun isNewerVersion(currentVersionCode: Int, candidateVersionCode: Int): Boolean =
            candidateVersionCode > 0 && candidateVersionCode > currentVersionCode
    }
}
