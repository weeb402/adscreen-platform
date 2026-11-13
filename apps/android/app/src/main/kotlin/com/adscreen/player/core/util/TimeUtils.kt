package com.adscreen.player.core.util

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * ISO-8601 UTC timestamp with milliseconds (for example
 * 2026-11-13T09:30:00.000Z).
 *
 * Kept on java.text instead of java.time so the player can run on
 * Android 7.0 (API 24) without core library desugaring.
 */
fun nowIso8601(): String {
    val formatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    formatter.timeZone = TimeZone.getTimeZone("UTC")
    return formatter.format(Date())
}
