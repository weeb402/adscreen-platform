package com.adscreen.player.core.usb

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.storage.StorageManager
import android.os.storage.StorageVolume
import android.provider.DocumentsContract
import android.util.Log
import androidx.documentfile.provider.DocumentFile
import com.adscreen.player.data.model.ManifestItem
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import java.util.UUID

class UsbPlaylistManager(private val context: Context) {

    enum class PlaybackSource { CLOUD, USB }
    enum class FitMode(val wire: String, val label: String) { FIT("contain", "Fit"), FILL("cover", "Fill") }
    enum class OrientationMode(val label: String) { PORTRAIT("Portrait"), LANDSCAPE("Landscape") }

    data class UsbSettings(
        val playbackSource: PlaybackSource = PlaybackSource.CLOUD,
        val photoDurationMs: Long = 10_000L,
        val orientation: OrientationMode = OrientationMode.PORTRAIT,
        val fitMode: FitMode = FitMode.FIT,
        val tickerEnabled: Boolean = false,
        val tickerText: String = "",
    )

    data class CopyProgress(
        val active: Boolean = false,
        val current: Int = 0,
        val total: Int = 0,
        val fileName: String = "",
        val completed: Boolean = false,
        val error: String? = null,
    ) {
        val bannerText: String?
            get() = when {
                error != null -> "USB copy failed: $error"
                completed -> "Copy Complete — Safe to Unplug Pendrive"
                active && total > 0 -> "Copying ads from USB ($current/$total)..."
                active -> "Scanning USB pendrive..."
                else -> null
            }
    }

    private val prefs: SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val usbDir: File = File(context.filesDir, USB_DIR_NAME).also { it.mkdirs() }

    fun getSettings(): UsbSettings = UsbSettings(
        playbackSource = PlaybackSource.valueOf(
            prefs.getString(KEY_SOURCE, PlaybackSource.CLOUD.name) ?: PlaybackSource.CLOUD.name
        ),
        photoDurationMs = prefs.getLong(KEY_PHOTO_MS, 10_000L).coerceIn(1_000L, 120_000L),
        orientation = OrientationMode.valueOf(
            prefs.getString(KEY_ORIENTATION, OrientationMode.PORTRAIT.name) ?: OrientationMode.PORTRAIT.name
        ),
        fitMode = FitMode.valueOf(prefs.getString(KEY_FIT, FitMode.FIT.name) ?: FitMode.FIT.name),
        tickerEnabled = prefs.getBoolean(KEY_TICKER_ENABLED, false),
        tickerText = prefs.getString(KEY_TICKER_TEXT, "") ?: "",
    )

    fun updateSettings(transform: (UsbSettings) -> UsbSettings): UsbSettings {
        val next = transform(getSettings())
        prefs.edit()
            .putString(KEY_SOURCE, next.playbackSource.name)
            .putLong(KEY_PHOTO_MS, next.photoDurationMs)
            .putString(KEY_ORIENTATION, next.orientation.name)
            .putString(KEY_FIT, next.fitMode.name)
            .putBoolean(KEY_TICKER_ENABLED, next.tickerEnabled)
            .putString(KEY_TICKER_TEXT, next.tickerText)
            .apply()
        return next
    }

    fun setPlaybackSource(source: PlaybackSource): UsbSettings =
        updateSettings { it.copy(playbackSource = source) }

    fun hasUsbPlaylist(): Boolean = listUsbMediaFiles().isNotEmpty()

    fun getUsbPlaylist(): List<ManifestItem> {
        val settings = getSettings()
        return listUsbMediaFiles().mapIndexed { index, file ->
            val type = if (isVideo(file.name)) "video" else "image"
            val durationMs = if (type == "image") settings.photoDurationMs.toInt() else 15_000
            ManifestItem(
                id = "usb-${file.name}",
                mediaId = "usb-${file.name}",
                type = type,
                title = file.name,
                localPath = file.absolutePath,
                sizeBytes = file.length(),
                durationMs = durationMs,
                orderIndex = index,
                fitMode = settings.fitMode.wire,
            )
        }
    }

    /** Scan mounted removable volumes and copy supported media if found. */
    fun scanAndImportFromMountedVolumes(onProgress: (CopyProgress) -> Unit): Boolean {
        val roots = findRemovableRoots()
        for (root in roots) {
            val sourceDir = resolveAdSourceDir(root) ?: continue
            val files = listSupportedFiles(sourceDir)
            if (files.isNotEmpty()) {
                copyFilesToUsbDir(files, onProgress)
                return true
            }
        }
        onProgress(CopyProgress(active = false))
        return false
    }

    /** Import from a SAF tree URI selected by the user. */
    fun importFromTreeUri(treeUri: Uri, onProgress: (CopyProgress) -> Unit): Boolean {
        return try {
            persistTreePermission(treeUri)
            val tree = DocumentFile.fromTreeUri(context, treeUri) ?: return false
            val adscreen = tree.findFile("adscreen")?.takeIf { it.isDirectory }
            val source = adscreen ?: tree
            val docs = source.listFiles()
                .filter { it.isFile && isSupported(it.name ?: "") }
                .sortedBy { (it.name ?: "").lowercase(Locale.US) }
            if (docs.isEmpty()) {
                onProgress(CopyProgress(error = "No supported media files found"))
                return false
            }
            copyDocumentFilesToUsbDir(docs, onProgress)
            true
        } catch (e: Exception) {
            Log.e(TAG, "SAF import failed", e)
            onProgress(CopyProgress(error = e.message ?: "Import failed"))
            false
        }
    }

    fun createOpenTreeIntent(): Intent {
        return Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildRootsUri("com.android.externalstorage.documents"))
            }
        }
    }

    private fun copyFilesToUsbDir(files: List<File>, onProgress: (CopyProgress) -> Unit) {
        val staging = File(context.filesDir, "$USB_DIR_NAME.staging").also {
            it.deleteRecursively()
            it.mkdirs()
        }
        try {
            files.forEachIndexed { idx, src ->
                onProgress(CopyProgress(active = true, current = idx + 1, total = files.size, fileName = src.name))
                val target = File(staging, sanitizeName(src.name))
                val tmp = File(staging, target.name + ".tmp")
                src.inputStream().use { input ->
                    FileOutputStream(tmp).use { output -> input.copyTo(output, 64 * 1024) }
                }
                if (!tmp.renameTo(target)) {
                    tmp.copyTo(target, overwrite = true)
                    tmp.delete()
                }
            }
            replaceUsbDirWithStaging(staging)
            onProgress(CopyProgress(active = false, completed = true, total = files.size, current = files.size))
        } catch (e: Exception) {
            Log.e(TAG, "USB copy failed", e)
            staging.deleteRecursively()
            onProgress(CopyProgress(error = e.message ?: "Copy failed"))
        }
    }

    private fun copyDocumentFilesToUsbDir(docs: List<DocumentFile>, onProgress: (CopyProgress) -> Unit) {
        val staging = File(context.filesDir, "$USB_DIR_NAME.staging").also {
            it.deleteRecursively()
            it.mkdirs()
        }
        try {
            docs.forEachIndexed { idx, doc ->
                val name = sanitizeName(doc.name ?: "usb_${idx}")
                onProgress(CopyProgress(active = true, current = idx + 1, total = docs.size, fileName = name))
                val target = File(staging, name)
                val tmp = File(staging, "$name.tmp")
                context.contentResolver.openInputStream(doc.uri).use { input ->
                    requireNotNull(input) { "Cannot open ${doc.name}" }
                    FileOutputStream(tmp).use { output -> input.copyTo(output, 64 * 1024) }
                }
                if (!tmp.renameTo(target)) {
                    tmp.copyTo(target, overwrite = true)
                    tmp.delete()
                }
            }
            replaceUsbDirWithStaging(staging)
            onProgress(CopyProgress(active = false, completed = true, total = docs.size, current = docs.size))
        } catch (e: Exception) {
            Log.e(TAG, "SAF copy failed", e)
            staging.deleteRecursively()
            onProgress(CopyProgress(error = e.message ?: "Copy failed"))
        }
    }

    private fun replaceUsbDirWithStaging(staging: File) {
        val oldBackup = File(context.filesDir, "$USB_DIR_NAME.bak")
        oldBackup.deleteRecursively()
        if (usbDir.exists()) usbDir.renameTo(oldBackup)
        if (!staging.renameTo(usbDir)) {
            usbDir.mkdirs()
            staging.listFiles()?.forEach { it.copyTo(File(usbDir, it.name), overwrite = true) }
            staging.deleteRecursively()
        }
        oldBackup.deleteRecursively()
        usbDir.mkdirs()
    }

    private fun findRemovableRoots(): List<File> {
        val roots = linkedSetOf<File>()
        try {
            val sm = context.getSystemService(Context.STORAGE_SERVICE) as StorageManager
            @Suppress("UNCHECKED_CAST")
            val volumes = sm.storageVolumes ?: emptyList<StorageVolume>()
            for (vol in volumes) {
                if (!vol.isRemovable) continue
                volumeDirectory(vol)?.let { if (it.exists()) roots.add(it) }
            }
        } catch (e: Exception) {
            Log.w(TAG, "StorageManager volume scan failed", e)
        }
        // Fallback scan for common removable mount points.
        listOf("/storage", "/mnt/media_rw", "/mnt/usb", "/mnt/usb_storage").forEach { base ->
            File(base).listFiles()?.forEach { child ->
                if (child.isDirectory && child.canRead() && !child.absolutePath.contains("/emulated")) {
                    roots.add(child)
                }
            }
        }
        return roots.filter { it.exists() && it.canRead() }
    }

    private fun volumeDirectory(volume: StorageVolume): File? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                volume.directory
            } else {
                val m = StorageVolume::class.java.getMethod("getPath")
                val path = m.invoke(volume) as? String
                path?.let { File(it) }
            }
        } catch (_: Exception) {
            try {
                val m = StorageVolume::class.java.getMethod("getPath")
                (m.invoke(volume) as? String)?.let { File(it) }
            } catch (_: Exception) { null }
        }
    }

    private fun resolveAdSourceDir(root: File): File? {
        val adscreen = File(root, "adscreen")
        if (adscreen.isDirectory && listSupportedFiles(adscreen).isNotEmpty()) return adscreen
        if (listSupportedFiles(root).isNotEmpty()) return root
        // Some mounts expose /adscreen case-insensitively or nested.
        root.listFiles()?.firstOrNull { it.isDirectory && it.name.equals("adscreen", true) }?.let {
            if (listSupportedFiles(it).isNotEmpty()) return it
        }
        return null
    }

    private fun listSupportedFiles(dir: File): List<File> {
        return dir.listFiles()
            ?.filter { it.isFile && isSupported(it.name) }
            ?.sortedBy { it.name.lowercase(Locale.US) }
            ?: emptyList()
    }

    private fun listUsbMediaFiles(): List<File> {
        usbDir.mkdirs()
        return usbDir.listFiles()
            ?.filter { it.isFile && !it.name.endsWith(".tmp") && isSupported(it.name) }
            ?.sortedBy { it.name.lowercase(Locale.US) }
            ?: emptyList()
    }

    private fun persistTreePermission(uri: Uri) {
        try {
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION
            context.contentResolver.takePersistableUriPermission(uri, flags)
            prefs.edit().putString(KEY_SAF_URI, uri.toString()).apply()
        } catch (e: Exception) {
            Log.w(TAG, "Could not persist SAF permission", e)
        }
    }

    fun getPersistedTreeUri(): Uri? =
        prefs.getString(KEY_SAF_URI, null)?.let { runCatching { Uri.parse(it) }.getOrNull() }

    private fun sanitizeName(name: String): String {
        val clean = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
        return clean.ifBlank { "usb_${UUID.randomUUID()}" }
    }

    private fun isSupported(name: String): Boolean = isVideo(name) || isImage(name)
    private fun isVideo(name: String): Boolean = name.lowercase(Locale.US).endsWith(".mp4")
    private fun isImage(name: String): Boolean {
        val lower = name.lowercase(Locale.US)
        return lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png") || lower.endsWith(".webp")
    }

    companion object {
        private const val TAG = "UsbPlaylistManager"
        private const val PREFS_NAME = "adscreen_usb_playlist"
        private const val USB_DIR_NAME = "usb_playlist"
        private const val KEY_SOURCE = "playback_source"
        private const val KEY_PHOTO_MS = "photo_duration_ms"
        private const val KEY_ORIENTATION = "orientation"
        private const val KEY_FIT = "fit_mode"
        private const val KEY_TICKER_ENABLED = "ticker_enabled"
        private const val KEY_TICKER_TEXT = "ticker_text"
        private const val KEY_SAF_URI = "saf_tree_uri"

        val PHOTO_DURATION_OPTIONS = listOf(5_000L, 8_000L, 10_000L, 15_000L, 30_000L)
    }
}
