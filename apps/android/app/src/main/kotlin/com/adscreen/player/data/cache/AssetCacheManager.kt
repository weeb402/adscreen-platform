package com.adscreen.player.data.cache

import android.content.Context
import android.os.SystemClock
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.io.InterruptedIOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.security.MessageDigest

/**
 * Result of a resumable media download. A null [file] always carries a
 * human-readable [errorMessage] so the UI can explain failures instead of
 * leaving a screen silently blank.
 */
data class AssetDownloadResult(
    val file: File?,
    val errorMessage: String? = null
)

class AssetCacheManager(
    private val context: Context,
    private val httpClient: OkHttpClient = defaultClient()
) {
    companion object {
        const val CACHE_SIZE_BYTES: Long = 500L * 1024 * 1024
        const val LOW_STORAGE_FREE_BYTES: Long = 1536L * 1024 * 1024 // 1.5 GB

        /**
         * Manifest rows without a SHA-256 (common for portal uploads) are
         * cached under `asset_<mediaId>` in both the download and playback
         * paths. Previously downloads used this fallback while playback looked
         * up `null`, so nothing was ever considered playable.
         */
        fun cacheFileName(sha256: String?, mediaId: String?): String? {
            val hash = sha256?.trim()
            if (!hash.isNullOrEmpty()) return hash

            val id = mediaId?.trim()
            if (id.isNullOrEmpty()) return null
            return "asset_$id"
        }

        /**
         * Media transfers use longer read timeouts than metadata calls so a
         * large MP4 can finish over a slow shop connection.
         */
        fun defaultClient(): OkHttpClient = MediaCacheManager.createHttpClient()
    }

    private val cacheDir: File = File(context.filesDir, "media_cache").apply {
        if (!exists()) mkdirs()
    }

    fun getLocalFile(sha256: String?, mediaId: String? = null): File? {
        val fileName = cacheFileName(sha256, mediaId) ?: return null
        val file = File(cacheDir, fileName)
        return if (file.exists() && file.length() > 0) file else null
    }

    /**
     * Downloads an asset to cache with HTTP Range resume, byte-size
     * verification, optional SHA-256 verification, and an atomic
     * `.tmp` -> final rename. Interrupted transfers keep their `.tmp` file so
     * the next sync resumes instead of restarting from zero.
     */
    suspend fun downloadAsset(
        downloadUrl: String,
        expectedSha256: String?,
        mediaId: String,
        expectedSizeBytes: Long? = null,
        onProgress: ((downloadedBytes: Long, totalBytes: Long) -> Unit)? = null
    ): File? = downloadAssetWithProgress(
        downloadUrl = downloadUrl,
        expectedSha256 = expectedSha256,
        mediaId = mediaId,
        expectedSizeBytes = expectedSizeBytes,
        onProgress = onProgress
    ).file

    suspend fun downloadAssetWithProgress(
        downloadUrl: String,
        expectedSha256: String?,
        mediaId: String,
        expectedSizeBytes: Long? = null,
        onProgress: ((downloadedBytes: Long, totalBytes: Long) -> Unit)? = null
    ): AssetDownloadResult = withContext(Dispatchers.IO) {
        val targetName = cacheFileName(expectedSha256, mediaId)
            ?: return@withContext AssetDownloadResult(null, "Missing media identifier")
        val targetFile = File(cacheDir, targetName)
        val expectedSize = expectedSizeBytes?.takeIf { it > 0L }

        if (targetFile.exists() && targetFile.length() > 0) {
            val complete = expectedSize == null || targetFile.length() == expectedSize
            if (complete) {
                targetFile.setLastModified(System.currentTimeMillis())
                onProgress?.invoke(targetFile.length(), targetFile.length())
                return@withContext AssetDownloadResult(targetFile)
            }
            // A final file with the wrong byte size can only come from an older
            // non-atomic build; discard it so it can never be played as-is.
            targetFile.delete()
        }

        val tmpFile = File(cacheDir, "$targetName.tmp")
        var lastError: String? = null
        var attempt = 0

        while (attempt < 2) {
            attempt += 1
            val existingLength = if (tmpFile.exists()) tmpFile.length() else 0L
            val requestBuilder = Request.Builder().url(downloadUrl)
            if (existingLength > 0L) {
                requestBuilder.header("Range", "bytes=$existingLength-")
            }

            var retryFresh = false
            try {
                httpClient.newCall(requestBuilder.build()).execute().use { response ->
                    if (response.code == 416) {
                        // Stale/oversized partial: restart from byte zero once.
                        tmpFile.delete()
                        lastError = "HTTP 416 (restarting download)"
                        retryFresh = true
                        return@use
                    }

                    if (!response.isSuccessful) {
                        lastError = "HTTP ${response.code}"
                        return@use
                    }

                    val body = response.body
                    if (body == null) {
                        lastError = "Empty response body"
                        return@use
                    }

                    val append = response.code == 206 && existingLength > 0L
                    val startOffset = if (append) existingLength else 0L
                    val contentLength = body.contentLength()
                    val totalBytes = when {
                        contentLength > 0L -> startOffset + contentLength
                        expectedSize != null -> expectedSize
                        else -> 0L
                    }

                    var downloadedBytes = startOffset
                    var lastProgressAt = 0L

                    FileOutputStream(tmpFile, append).use { output ->
                        body.byteStream().use { input ->
                            val buffer = ByteArray(64 * 1024)
                            while (true) {
                                val read = input.read(buffer)
                                if (read == -1) break
                                output.write(buffer, 0, read)
                                downloadedBytes += read

                                val now = SystemClock.elapsedRealtime()
                                val reachedEnd = totalBytes > 0L && downloadedBytes >= totalBytes
                                if (now - lastProgressAt >= 120L || reachedEnd) {
                                    lastProgressAt = now
                                    onProgress?.invoke(downloadedBytes, totalBytes)
                                }
                            }
                        }
                        output.flush()
                        output.fd.sync()
                    }

                    val actualSize = tmpFile.length()
                    val expectedTotal = expectedSize
                        ?: totalBytes.takeIf { it > 0L }
                    if (expectedTotal != null && actualSize != expectedTotal) {
                        lastError =
                            "Incomplete download (${actualSize} of ${expectedTotal} bytes)"
                        return@use
                    }

                    if (!expectedSha256.isNullOrBlank() &&
                        !computeFileSha256(tmpFile).equals(expectedSha256, ignoreCase = true)
                    ) {
                        tmpFile.delete()
                        lastError = "Checksum mismatch"
                        return@use
                    }

                    val finalized = if (tmpFile.renameTo(targetFile)) {
                        true
                    } else {
                        runCatching {
                            tmpFile.copyTo(targetFile, overwrite = true)
                            tmpFile.delete()
                            true
                        }.getOrDefault(false)
                    }

                    if (!finalized) {
                        lastError = "Could not finalize downloaded file"
                        return@use
                    }

                    targetFile.setLastModified(System.currentTimeMillis())
                    onProgress?.invoke(targetFile.length(), targetFile.length())
                    return@withContext AssetDownloadResult(targetFile)
                }
            } catch (e: Exception) {
                lastError = describeDownloadError(e)
                // Keep the partial `.tmp` file for the next Range resume.
            }

            if (!retryFresh) break
        }

        AssetDownloadResult(null, lastError ?: "Download failed")
    }

    /**
     * Evicts least-recently-used files from cache when exceeding quota,
     * protecting currently active manifest files where possible.
     */
    fun evictLru(protectedNames: Set<String>, maxSizeBytes: Long = CACHE_SIZE_BYTES) {
        val files = cacheDir.listFiles()
            ?.filter { it.isFile && !it.name.endsWith(".tmp") }
            ?: return
        var totalSize = files.sumOf { it.length() }

        if (totalSize <= maxSizeBytes) return

        // Sort files by last modified ascending (oldest first)
        val sortedFiles = files.sortedBy { it.lastModified() }

        for (file in sortedFiles) {
            if (totalSize <= maxSizeBytes) break
            if (protectedNames.contains(file.name)) continue
            val length = file.length()
            if (file.delete()) {
                totalSize -= length
            }
        }

        if (totalSize > maxSizeBytes) {
            // The remaining bytes belong to protected active playlist items.
            // Deleting them would blank playback, so surface a warning instead.
            Log.w(
                "AssetCacheManager",
                "Cache quota exceeded by ${totalSize - maxSizeBytes} bytes after protecting " +
                    "${protectedNames.size} active media file(s). Playback continues."
            )
        }
    }

    /**
     * Deletes every cached file that is no longer referenced by the active
     * playlist. Partial `.tmp` downloads for removed assets are discarded too,
     * so the on-device cache always mirrors the current manifest.
     */
    fun pruneStale(activeNames: Set<String>) {
        cacheDir.listFiles()?.forEach { file ->
            val baseName = file.name.removeSuffix(".tmp")
            val isActive =
                activeNames.contains(file.name) || activeNames.contains(baseName)
            if (!isActive) {
                file.delete()
            }
        }
    }

    /**
     * When free internal storage drops below 1.5 GB, delete cached media not in
     * the active manifest to keep playback reliable on low-storage devices.
     */
    fun pruneUnreferencedIfLowStorage(activeNames: Set<String>, minFreeBytes: Long = LOW_STORAGE_FREE_BYTES) {
        val freeBytes = context.filesDir.usableSpace
        if (freeBytes >= minFreeBytes) return
        Log.w(
            "AssetCacheManager",
            "Low storage ${freeBytes / (1024 * 1024)} MB free; pruning non-active cached media"
        )
        pruneStale(activeNames)
        // If still low, evict oldest non-protected files even if within cache quota.
        if (context.filesDir.usableSpace < minFreeBytes) {
            evictLru(activeNames, maxSizeBytes = 0L)
        }
    }

    fun clearAll() {
        cacheDir.listFiles()?.forEach { it.delete() }
    }

    private fun computeFileSha256(file: File): String {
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

    private fun describeDownloadError(error: Exception): String = when (error) {
        is SocketTimeoutException -> "Network timeout"
        is UnknownHostException -> "Network unavailable"
        is ConnectException -> "Connection refused"
        is InterruptedIOException -> "Transfer interrupted"
        else -> error.message?.takeIf { it.isNotBlank() } ?: "Network error"
    }
}
