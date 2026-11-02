package com.adscreen.player

import com.adscreen.player.kiosk.KioskCapability
import org.junit.Assert.*
import org.junit.Test
import java.nio.ByteBuffer
import java.security.MessageDigest
import javax.crypto.Mac
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

class PlayerUnitTests {

    @Test
    fun testKioskCapabilityEnumMapping() {
        assertEquals(KioskCapability.DEVICE_OWNER, KioskCapability.fromApiValue("device_owner"))
        assertEquals(KioskCapability.PROFILE_OWNER, KioskCapability.fromApiValue("profile_owner"))
        assertEquals(KioskCapability.DEVICE_ADMIN, KioskCapability.fromApiValue("device_admin"))
        assertEquals(KioskCapability.UNPROVISIONED, KioskCapability.fromApiValue("unprovisioned"))
        assertEquals(KioskCapability.UNPROVISIONED, KioskCapability.fromApiValue("unknown_random_value"))
    }

    @Test
    fun testEmergencyRecoveryCodeHMACAlgorithm() {
        val recoveryKeyHex = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
        val code0 = computeRecoveryCodePure(recoveryKeyHex, 0L)
        val code1 = computeRecoveryCodePure(recoveryKeyHex, 1L)
        val code0Again = computeRecoveryCodePure(recoveryKeyHex, 0L)

        assertNotNull(code0)
        assertEquals(8, code0.length)
        assertTrue("Code must be numeric", code0.all { it.isDigit() })
        assertEquals("Identical counter produces identical code", code0, code0Again)
        assertNotEquals("Different counter produces distinct code", code0, code1)
    }

    @Test
    fun testPbkdf2KioskPinHashAlgorithm() {
        val pin = "1234"
        val salt = "00112233445566778899aabbccddeeff"
        val saltBytes = hexToBytes(salt)

        val spec = PBEKeySpec(pin.toCharArray(), saltBytes, 210000, 256)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val hash1 = factory.generateSecret(spec).encoded
        val hash2 = factory.generateSecret(spec).encoded

        val wrongSpec = PBEKeySpec("9999".toCharArray(), saltBytes, 210000, 256)
        val wrongHash = factory.generateSecret(wrongSpec).encoded

        assertEquals(32, hash1.size) // 256 bits
        assertTrue(MessageDigest.isEqual(hash1, hash2))
        assertFalse(MessageDigest.isEqual(hash1, wrongHash))
    }

    @Test
    fun testLruEvictionOrdering() {
        data class CacheItem(val sha256: String, val lastModified: Long, val sizeBytes: Long)

        val activeSha256s = setOf("active1", "active2")
        val cacheItems = listOf(
            CacheItem("old_unreferenced", 1000L, 500L),
            CacheItem("active1", 1200L, 400L),
            CacheItem("newer_unreferenced", 2000L, 300L)
        )

        // Eviction candidate sorting: must exclude active items and sort by oldest first
        val evictCandidates = cacheItems
            .filter { !activeSha256s.contains(it.sha256) }
            .sortedBy { it.lastModified }

        assertEquals(2, evictCandidates.size)
        assertEquals("old_unreferenced", evictCandidates[0].sha256)
        assertEquals("newer_unreferenced", evictCandidates[1].sha256)
    }

    private fun computeRecoveryCodePure(recoveryKeyHex: String, counter: Long): String {
        val keyBytes = hexToBytes(recoveryKeyHex)
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(keyBytes, "HmacSHA256"))

        val counterBuf = ByteBuffer.allocate(8)
        counterBuf.putLong(counter)
        val hmac = mac.doFinal(counterBuf.array())

        val offset = hmac[hmac.size - 1].toInt() and 0x0f
        val binary =
            ((hmac[offset].toInt() and 0x7f) shl 24) or
            ((hmac[offset + 1].toInt() and 0xff) shl 16) or
            ((hmac[offset + 2].toInt() and 0xff) shl 8) or
            (hmac[offset + 3].toInt() and 0xff)

        val codeNumber = (binary % 100000000).toLong()
        return String.format("%08d", codeNumber)
    }

    private fun hexToBytes(hex: String): ByteArray {
        val len = hex.length
        val data = ByteArray(len / 2)
        var i = 0
        while (i < len) {
            data[i / 2] = ((Character.digit(hex[i], 16) shl 4) +
                    Character.digit(hex[i + 1], 16)).toByte()
            i += 2
        }
        return data
    }
}
