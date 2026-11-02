package com.adscreen.player.core.crypto

import android.content.Context
import android.content.SharedPreferences
import java.security.MessageDigest
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

class PinVerifier(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("adscreen_pin_state", Context.MODE_PRIVATE)

    fun savePolicy(saltHex: String, pinHashHex: String, maxAttempts: Int = 5) {
        prefs.edit()
            .putString(KEY_SALT_HEX, saltHex)
            .putString(KEY_HASH_HEX, pinHashHex)
            .putInt(KEY_MAX_ATTEMPTS, maxAttempts)
            .apply()
    }

    fun hasPolicy(): Boolean {
        return !prefs.getString(KEY_HASH_HEX, null).isNullOrBlank() &&
                !prefs.getString(KEY_SALT_HEX, null).isNullOrBlank()
    }

    fun isLockedOut(): Boolean {
        val lockoutUntil = prefs.getLong(KEY_LOCKOUT_UNTIL, 0L)
        return System.currentTimeMillis() < lockoutUntil
    }

    fun getRemainingLockoutSeconds(): Int {
        val diff = prefs.getLong(KEY_LOCKOUT_UNTIL, 0L) - System.currentTimeMillis()
        return if (diff > 0) (diff / 1000).toInt() else 0
    }

    fun verifyPin(enteredPin: String): Boolean {
        if (isLockedOut()) return false

        val saltHex = prefs.getString(KEY_SALT_HEX, null) ?: return false
        val expectedHashHex = prefs.getString(KEY_HASH_HEX, null) ?: return false

        val salt = hexToBytes(saltHex)
        val expectedHash = hexToBytes(expectedHashHex)

        // PBKDF2-HMAC-SHA256 with 210,000 iterations and 256 bits (32 bytes)
        val spec = PBEKeySpec(enteredPin.toCharArray(), salt, 210000, 256)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val computedHash = factory.generateSecret(spec).encoded

        val isValid = MessageDigest.isEqual(computedHash, expectedHash)

        if (isValid) {
            // Reset attempts on successful entry
            prefs.edit()
                .putInt(KEY_FAILED_ATTEMPTS, 0)
                .putLong(KEY_LOCKOUT_UNTIL, 0L)
                .apply()
            return true
        } else {
            // Record failed attempt and compute exponential backoff
            val currentAttempts = prefs.getInt(KEY_FAILED_ATTEMPTS, 0) + 1
            val maxAttempts = prefs.getInt(KEY_MAX_ATTEMPTS, 5)

            val editor = prefs.edit().putInt(KEY_FAILED_ATTEMPTS, currentAttempts)

            if (currentAttempts >= maxAttempts) {
                val excess = currentAttempts - maxAttempts
                // 30s, 60s, 120s, up to 15m (900s)
                val backoffSeconds = (30 * Math.pow(2.0, excess.toDouble())).toLong().coerceAtMost(900L)
                editor.putLong(KEY_LOCKOUT_UNTIL, System.currentTimeMillis() + backoffSeconds * 1000)
            }

            editor.apply()
            return false
        }
    }

    private fun hexToBytes(hex: String): ByteArray {
        val cleanHex = if (hex.startsWith("\\x")) hex.substring(2) else hex
        val len = cleanHex.length
        val data = ByteArray(len / 2)
        var i = 0
        while (i < len) {
            data[i / 2] = ((Character.digit(cleanHex[i], 16) shl 4) +
                    Character.digit(cleanHex[i + 1], 16)).toByte()
            i += 2
        }
        return data
    }

    companion object {
        private const val KEY_SALT_HEX = "salt_hex"
        private const val KEY_HASH_HEX = "hash_hex"
        private const val KEY_MAX_ATTEMPTS = "max_attempts"
        private const val KEY_FAILED_ATTEMPTS = "failed_attempts"
        private const val KEY_LOCKOUT_UNTIL = "lockout_until"
    }
}
