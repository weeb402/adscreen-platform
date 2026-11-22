package com.adscreen.player.core.snapshot

import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/**
 * Captures a tiny compressed JPEG of the active playback surface.
 *
 * The capture is deliberately low resolution (max 360px wide, quality 60,
 * hard cap 45 KB) so it can be uploaded every 15 minutes on slow shop Wi-Fi
 * without interrupting ad playback or exhausting 1-2 GB of RAM.
 */
object ScreenSnapshotter {
    private const val MAX_WIDTH = 360
    private const val JPEG_QUALITY = 60
    private const val MAX_BYTES = 45 * 1024

    suspend fun capture(view: View): ByteArray? {
        val bitmap = withContext(Dispatchers.Main) { captureBitmap(view) } ?: return null
        return withContext(Dispatchers.Default) {
            try {
                compressToJpeg(bitmap)
            } finally {
                bitmap.recycle()
            }
        }
    }

    private fun captureBitmap(view: View): Bitmap? {
        if (view.width <= 0 || view.height <= 0) return null

        val scale = (MAX_WIDTH.toFloat() / view.width.toFloat()).coerceAtMost(1f)
        val width = maxOf(1, (view.width * scale).toInt())
        val height = maxOf(1, (view.height * scale).toInt())
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)

        // Drawing the root view captures the Compose playback container and
        // TextureView layer without allocating a full-resolution bitmap.
        val canvas = Canvas(bitmap)
        canvas.scale(scale, scale)
        view.draw(canvas)
        return bitmap
    }

    private fun compressToJpeg(source: Bitmap): ByteArray {
        var working = source
        var ownsWorking = false
        try {
            while (true) {
                var quality = JPEG_QUALITY
                var lastOutput: ByteArray
                while (true) {
                    val output = ByteArrayOutputStream()
                    working.compress(Bitmap.CompressFormat.JPEG, quality, output)
                    lastOutput = output.toByteArray()
                    if (lastOutput.size <= MAX_BYTES || quality <= 30) break
                    quality -= 10
                }
                if (lastOutput.size <= MAX_BYTES || working.width <= 80) return lastOutput

                val scaled = Bitmap.createScaledBitmap(
                    working,
                    maxOf(1, (working.width * 0.75f).toInt()),
                    maxOf(1, (working.height * 0.75f).toInt()),
                    true
                )
                if (ownsWorking) working.recycle()
                working = scaled
                ownsWorking = true
            }
        } finally {
            if (ownsWorking) working.recycle()
        }
    }
}
