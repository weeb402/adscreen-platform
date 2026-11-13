package com.adscreen.player.ui.pairing

/**
 * Normalizes pairing-code input to six uppercase alphanumeric characters.
 * The kiosk backend no longer uses a hyphen (`A1B2C3`).
 */
internal fun formatPairingCodeInput(input: String): String =
    input.uppercase().filter { it.isLetterOrDigit() }.take(6)

internal fun isPairingCodeComplete(input: String): Boolean =
    input.length == 6 && input.all { it.isLetterOrDigit() }
