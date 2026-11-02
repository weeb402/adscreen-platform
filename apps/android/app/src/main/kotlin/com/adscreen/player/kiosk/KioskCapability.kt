package com.adscreen.player.kiosk

enum class KioskCapability(val apiValue: String, val displayName: String) {
    DEVICE_OWNER("device_owner", "Device Owner (Full Dedicated Kiosk)"),
    PROFILE_OWNER("profile_owner", "Work Profile Owner (Partial)"),
    DEVICE_ADMIN("device_admin", "Device Administrator (Legacy)"),
    UNPROVISIONED("unprovisioned", "Unprovisioned (Screen Pinning Only)");

    companion object {
        fun fromApiValue(value: String): KioskCapability {
            return entries.find { it.apiValue == value } ?: UNPROVISIONED
        }
    }
}
