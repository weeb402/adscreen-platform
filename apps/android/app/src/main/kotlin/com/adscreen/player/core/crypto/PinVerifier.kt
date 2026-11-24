package com.adscreen.player.core.crypto

import android.content.Context
import android.content.SharedPreferences
import kotlin.math.pow

/**
 * Tracks local Exit PIN lockout state only.
 *
 * The PIN hash and salt are never sent to a player. Verification is performed
 * by the authenticated /api/v1/device/pin/verify endpoint; this class records
 * the server decision so repeated attempts cannot be brute-forced locally.
 */
class PinVerifier(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("adscreen_pin_state", Context.MODE_PRIVATE)

    fun savePolicy(maxAttempts: Int = 5) {
        prefs.edit()
            .putInt(KEY_MAX_ATTEMPTS, maxAttempts.coerceAtLeast(1))
            .apply()
    }

    fun hasPolicy(): Boolean = prefs.getInt(KEY_MAX_ATTEMPTS, 0) > 0

    fun isLockedOut(): Boolean {
        val lockoutUntil = prefs.getLong(KEY_LOCKOUT_UNTIL, 0L)
        return System.currentTimeMillis() < lockoutUntil
    }

    fun getRemainingLockoutSeconds(): Int {
        val diff = prefs.getLong(KEY_LOCKOUT_UNTIL, 0L) - System.currentTimeMillis()
        return if (diff > 0) (diff / 1000).toInt() else 0
    }

    fun recordSuccess() {
        prefs.edit()
            .putInt(KEY_FAILED_ATTEMPTS, 0)
            .putLong(KEY_LOCKOUT_UNTIL, 0L)
            .apply()
    }

    fun recordFailure() {
        val currentAttempts = prefs.getInt(KEY_FAILED_ATTEMPTS, 0) + 1
        val maxAttempts = prefs.getInt(KEY_MAX_ATTEMPTS, 5).coerceAtLeast(1)
        val editor = prefs.edit().putInt(KEY_FAILED_ATTEMPTS, currentAttempts)

        if (currentAttempts >= maxAttempts) {
            val excess = currentAttempts - maxAttempts
            val backoffSeconds = (30 * 2.0.pow(excess.toDouble())).toLong().coerceAtMost(900L)
            editor.putLong(KEY_LOCKOUT_UNTIL, System.currentTimeMillis() + backoffSeconds * 1000)
        }
        editor.apply()
    }

    fun clear() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val KEY_MAX_ATTEMPTS = "max_attempts"
        private const val KEY_FAILED_ATTEMPTS = "failed_attempts"
        private const val KEY_LOCKOUT_UNTIL = "lockout_until"
    }
}
