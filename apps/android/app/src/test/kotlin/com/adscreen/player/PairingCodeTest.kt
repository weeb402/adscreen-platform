package com.adscreen.player

import com.adscreen.player.ui.pairing.formatPairingCodeInput
import com.adscreen.player.ui.pairing.isPairingCodeComplete
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pairing codes moved from 8 characters to 6. These tests lock in the current
 * six-character contract so the Android client cannot regress to accepting or
 * submitting an outdated code length.
 */
class PairingCodeTest {

    @Test
    fun testPairingCodeIsSixUppercaseAlphanumericCharacters() {
        assertEquals("A1B2C3", formatPairingCodeInput("a1b2c3"))
        assertEquals("A1B2C3", formatPairingCodeInput("A1B2-C3"))
        assertEquals("A1B2C3", formatPairingCodeInput(" A1 B2 C3 "))
    }

    @Test
    fun testPairingCodeInputIsTruncatedToSixCharacters() {
        assertEquals("ABCDEF", formatPairingCodeInput("abcdefgh"))
        assertEquals(6, formatPairingCodeInput("abcdefgh").length)
    }

    @Test
    fun testPairingCodeCompletenessRequiresExactlySixCharacters() {
        assertTrue(isPairingCodeComplete("A1B2C3"))
        assertFalse("Seven characters must be rejected", isPairingCodeComplete("A1B2C3D"))
        assertFalse("Five characters must be rejected", isPairingCodeComplete("A1B2C"))
        assertFalse("Punctuation must be rejected", isPairingCodeComplete("A1B2-3"))
    }
}
