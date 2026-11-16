package com.adscreen.player.data.cache

import android.content.Context
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest

class AssetCacheManager(
    private val context: Context,
    private val httpClient: OkHttpClient
) {
    private val cacheDir: File = File(context.filesDir, "media_cache").apply {
        if (!exists()) mkdirs()
    }

    fun getLocalFile(sha256: String?, mediaId: String? = null): File? {
        val fileName = cacheFileName(sha256, mediaId) ?: return null
        val file = File(cacheDir, fileName)
        return if (file.exists() && file.length() > 0) file else null
    }

    /**
     * Downloads an asset to cache with resume support, hash verification,
     * and atomic rename.
     */
    suspend fun downloadAsset(
        downloadUrl: String,
        expectedSha256: String?,
        mediaId: String
    ): File? {
        val targetName = cacheFileName(expectedSha256, mediaId) ?: return null
        val targetFile = File(cacheDir, targetName)

        if (targetFile.exists() && targetFile.length() > 0) {
            targetFile.setLastModified(System.currentTimeMillis())
            return targetFile
        }

        val tmpFile = File(cacheDir, "$targetName.tmp")
        val existingLength = if (tmpFile.exists()) tmpFile.length() else 0L

        val requestBuilder = Request.Builder().url(downloadUrl)
        if (existingLength > 0) {
            requestBuilder.header("Range", "bytes=$existingLength-")
        }

        try {
            val response = httpClient.newCall(requestBuilder.build()).execute()
            if (!response.isSuccessful && response.code != 206) {
                // If 416 Range Not Satisfiable, delete tmp and retry fresh
                if (response.code == 416) {
                    tmpFile.delete()
                    return downloadAsset(downloadUrl, expectedSha256, mediaId)
                }
                return null
            }

            val body = response.body ?: return null
            val append = response.code == 206 && existingLength > 0

            val outputStream = FileOutputStream(tmpFile, append)
            val inputStream: InputStream = body.byteStream()
            val buffer = ByteArray(8192)
            var bytesRead: Int

            inputStream.use { input ->
                outputStream.use { output ->
                    while (input.read(buffer).also { bytesRead = it } != -1) {
                        output.write(buffer, 0, bytesRead)
                    }
                }
            }

            // Verify SHA-256 if expected
            if (!expectedSha256.isNullOrBlank()) {
                val computedHash = computeFileSha256(tmpFile)
                if (!computedHash.equals(expectedSha256, ignoreCase = true)) {
                    tmpFile.delete()
                    return null
                }
            }

            // Atomically rename tmp to final file
            if (tmpFile.renameTo(targetFile)) {
                targetFile.setLastModified(System.currentTimeMillis())
                return targetFile
            }
        } catch (e: Exception) {
            // Keep tmp file for resume next time
        }

        return null
    }

    /**
     * Evicts least-recently-used files from cache when exceeding quota,
     * protecting currently active manifest files.
     */
    fun evictLru(protectedSha256s: Set<String>, maxSizeBytes: Long = 2L * 1024 * 1024 * 1024) {
        val files = cacheDir.listFiles() ?: return
        var totalSize = files.sumOf { it.length() }

        if (totalSize <= maxSizeBytes) return

        // Sort files by last modified ascending (oldest first)
        val sortedFiles = files
            .filter { !protectedSha256s.contains(it.name) && !it.name.endsWith(".tmp") }
            .sortedBy { it.lastModified() }

        for (file in sortedFiles) {
            if (totalSize <= maxSizeBytes) break
            val length = file.length()
            if (file.delete()) {
                totalSize -= length
            }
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

    companion object {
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
    }
}
