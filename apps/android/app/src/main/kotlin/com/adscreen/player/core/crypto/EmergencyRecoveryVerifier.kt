package com.adscreen.player.core.crypto

import android.content.Context
import android.content.SharedPreferences
import java.nio.ByteBuffer
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class EmergencyRecoveryVerifier(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("adscreen_recovery_state", Context.MODE_PRIVATE)

    fun getCurrentCounter(): Long {
        return prefs.getLong(KEY_COUNTER, 0L)
    }

    private fun setCounter(counter: Long) {
        prefs.edit().putLong(KEY_COUNTER, counter).apply()
    }

    fun computeCode(recoveryKeyHex: String, counter: Long): String {
        val keyBytes = hexToBytes(recoveryKeyHex)
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(keyBytes, "HmacSHA256"))

        val counterBuf = ByteBuffer.allocate(8)
        counterBuf.putLong(counter)
        val hmac = mac.doFinal(counterBuf.array())

        // Dynamic truncation: take 4 bytes using lower 4 bits of last byte as offset
        val offset = hmac[hmac.size - 1].toInt() and 0x0f
        val binary =
            ((hmac[offset].toInt() and 0x7f) shl 24) or
            ((hmac[offset + 1].toInt() and 0xff) shl 16) or
            ((hmac[offset + 2].toInt() and 0xff) shl 8) or
            (hmac[offset + 3].toInt() and 0xff)

        val codeNumber = (binary % 100000000).toLong()
        return String.format("%08d", codeNumber)
    }

    /**
     * Verifies the 8-digit emergency recovery code against the current counter
     * and window (+1, +2) to tolerate synchronization skew.
     * Returns true and advances the counter if valid.
     */
    fun verifyAndAdvance(recoveryKeyHex: String, enteredCode: String): Boolean {
        val cleanCode = enteredCode.replace(" ", "").trim()
        if (cleanCode.length != 8) return false

        val currentCounter = getCurrentCounter()

        // Check current counter, counter+1, counter+2
        for (step in 0L..2L) {
            val testCounter = currentCounter + step
            val expectedCode = computeCode(recoveryKeyHex, testCounter)
            if (expectedCode == cleanCode) {
                // Advance counter to prevent replay
                setCounter(testCounter + 1)
                return true
            }
        }
        return false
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
        private const val KEY_COUNTER = "recovery_counter_last_used"
    }
}
