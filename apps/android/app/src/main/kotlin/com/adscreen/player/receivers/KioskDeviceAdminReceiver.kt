package com.adscreen.player.receivers

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.UserManager
import android.util.Log

class KioskDeviceAdminReceiver : DeviceAdminReceiver() {

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        Log.i(TAG, "Device Admin / Owner enabled")
        applyDeviceOwnerRestrictions(context)
    }

    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        super.onProfileProvisioningComplete(context, intent)
        applyDeviceOwnerRestrictions(context)
    }

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
        Log.w(TAG, "Device Admin / Owner disabled")
    }

    override fun onLockTaskModeEntering(context: Context, intent: Intent, pkg: String) {
        super.onLockTaskModeEntering(context, intent, pkg)
        Log.i(TAG, "Entered LockTask mode for package: $pkg")
    }

    override fun onLockTaskModeExiting(context: Context, intent: Intent) {
        super.onLockTaskModeExiting(context, intent)
        Log.i(TAG, "Exited LockTask mode")
    }

    companion object {
        private const val TAG = "KioskAdminReceiver"

        fun applyDeviceOwnerRestrictions(context: Context) {
            try {
                val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
                val admin = ComponentName(context, KioskDeviceAdminReceiver::class.java)
                if (!dpm.isDeviceOwnerApp(context.packageName)) return

                dpm.setLockTaskPackages(admin, arrayOf(context.packageName))
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
                    dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
                }
                dpm.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT)
                // USB pen drives must stay readable at all times so the
                // adscreen_master.key technician kill-switch can be detected.
                // Never add DISALLOW_USB_FILE_TRANSFER or
                // DISALLOW_MOUNT_PHYSICAL_MEDIA here.
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                    try {
                        dpm.setPermissionGrantState(
                            admin,
                            context.packageName,
                            android.Manifest.permission.MANAGE_EXTERNAL_STORAGE,
                            DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED
                        )
                    } catch (e: Exception) {
                        Log.w(TAG, "Unable to grant MANAGE_EXTERNAL_STORAGE", e)
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to apply device owner restrictions", e)
            }
        }
    }
}
