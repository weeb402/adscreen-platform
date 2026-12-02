package com.adscreen.player.kiosk

import android.app.Activity
import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.os.Build
import android.os.UserManager
import android.view.WindowManager
import com.adscreen.player.receivers.KioskDeviceAdminReceiver

class KioskManager(private val context: Context) {

    private val dpm: DevicePolicyManager =
        context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val am: ActivityManager =
        context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    private val adminComponent =
        ComponentName(context, KioskDeviceAdminReceiver::class.java)

    private val prefs: SharedPreferences =
        context.getSharedPreferences("adscreen_kiosk_prefs", Context.MODE_PRIVATE)

    /**
     * Truthfully detects OS privilege level.
     */
    fun detectCapability(): KioskCapability {
        val packageName = context.packageName
        return when {
            dpm.isDeviceOwnerApp(packageName) -> KioskCapability.DEVICE_OWNER
            dpm.isProfileOwnerApp(packageName) -> KioskCapability.PROFILE_OWNER
            dpm.isAdminActive(adminComponent) -> KioskCapability.DEVICE_ADMIN
            else -> KioskCapability.UNPROVISIONED
        }
    }

    /**
     * Truthfully reports whether LockTask mode is actively enforced by Android OS.
     * Never returns true unless ActivityManager confirms LOCK_TASK_MODE_LOCKED or PINNED.
     */
    fun isKioskActive(): Boolean {
        return am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
    }

    /**
     * Checks if crash loop safety has been triggered.
     * If 3 crashes occurred within 60 seconds, bypass auto-lock to prevent bricking.
     */
    fun isCrashLoopSafetyTriggered(): Boolean {
        val count = prefs.getInt(KEY_CRASH_COUNT, 0)
        val firstCrashTime = prefs.getLong(KEY_FIRST_CRASH_TIME, 0L)
        val now = System.currentTimeMillis()

        if (count >= 3 && (now - firstCrashTime) < 60000L) {
            return true
        }
        return false
    }

    fun recordAppStart() {
        // Clear crash loop counter if app runs cleanly for 10 seconds
        val count = prefs.getInt(KEY_CRASH_COUNT, 0)
        val now = System.currentTimeMillis()
        val firstTime = prefs.getLong(KEY_FIRST_CRASH_TIME, 0L)

        if (now - firstTime > 60000L) {
            prefs.edit().putInt(KEY_CRASH_COUNT, 1).putLong(KEY_FIRST_CRASH_TIME, now).apply()
        } else {
            prefs.edit().putInt(KEY_CRASH_COUNT, count + 1).apply()
        }
    }

    fun recordCleanRun() {
        prefs.edit().putInt(KEY_CRASH_COUNT, 0).putLong(KEY_FIRST_CRASH_TIME, 0L).apply()
    }

    /**
     * v1.6.2: Screen pinning / Lock Task Mode is intentionally disabled.
     * Keep the screen awake and fullscreen behavior; never call startLockTask().
     */
    fun enterKiosk(activity: Activity): Boolean {
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        return false
    }

    /**
     * v1.6.2: Screen pinning disabled; keep exit as a safe no-op.
     */
    fun exitKiosk(activity: Activity): Boolean {
        try {
            if (am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE) {
                activity.stopLockTask()
            }
        } catch (_: Exception) {
        }
        return true
    }

    companion object {
        private const val KEY_CRASH_COUNT = "crash_count"
        private const val KEY_FIRST_CRASH_TIME = "first_crash_time"
    }
}
