package com.adscreen.player.core.crypto

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.adscreen.player.BuildConfig
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Stores enrollment credentials in EncryptedSharedPreferences. Migrates
 * automatically from the legacy keystore-encrypted SharedPreferences used up to
 * v1.2.2 and from any plain SharedPreferences keys so paired standees stay
 * logged in after upgrading.
 */
class KeyStoreManager(context: Context) {

    private val appContext = context.applicationContext
    private val prefs: SharedPreferences = createEncryptedPrefs(appContext)

    init {
        migrateLegacyCredentials(appContext)
    }

    private fun createEncryptedPrefs(context: Context): SharedPreferences {
        return try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()

            try {
                EncryptedSharedPreferences.create(
                    context,
                    ENCRYPTED_PREFS_NAME,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                )
            } catch (t: Throwable) {
                // Corrupted encrypted prefs (e.g. keystore reset): start fresh so
                // the app can still boot and re-pair instead of crashing on launch.
                context.deleteSharedPreferences(ENCRYPTED_PREFS_NAME)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    val dir = File(context.applicationInfo.dataDir, "shared_prefs")
                    File(dir, "$ENCRYPTED_PREFS_NAME.xml.bak").delete()
                }
                try {
                    EncryptedSharedPreferences.create(
                        context,
                        ENCRYPTED_PREFS_NAME,
                        masterKey,
                        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                    )
                } catch (retry: Throwable) {
                    context.getSharedPreferences(ENCRYPTED_PREFS_NAME, Context.MODE_PRIVATE)
                }
            }
        } catch (t: Throwable) {
            // Android 7.0/7.1 devices can fail to initialize the Keystore or
            // EncryptedSharedPreferences. Fall back to plain private storage so
            // enrollment and playback can continue instead of crashing at startup.
            context.getSharedPreferences(ENCRYPTED_PREFS_NAME, Context.MODE_PRIVATE)
        }
    }

    private fun migrateLegacyCredentials(context: Context) {
        if (prefs.getBoolean(KEY_MIGRATED, false)) return

        // 1) Current/legacy custom keystore-encrypted prefs (v1.2.x)
        try {
            val legacy = context.getSharedPreferences(LEGACY_PREFS_NAME, Context.MODE_PRIVATE)
            if (legacy.all.isNotEmpty()) {
                val migrated = readLegacyKeystorePrefs(legacy)
                if (migrated != null) {
                    saveEnrollment(
                        deviceId = migrated.deviceId,
                        orgId = migrated.orgId,
                        deviceSecret = migrated.deviceSecret,
                        recoveryKey = migrated.recoveryKey,
                        serverUrl = migrated.serverUrl
                    )
                    legacy.edit().clear().apply()
                }
            }
        } catch (_: Exception) {
            // best effort
        }

        // 2) Truly plain SharedPreferences from older builds (if any)
        val plainPrefsNames = listOf("adscreen_prefs", "adscreen_device_prefs", "player_prefs")
        for (name in plainPrefsNames) {
            try {
                val plain = context.getSharedPreferences(name, Context.MODE_PRIVATE)
                if (plain.all.isEmpty()) continue
                val deviceId = plain.getString("device_id", null)
                    ?: plain.getString("deviceId", null)
                    ?: plain.getString(KEY_DEVICE_ID, null)
                val orgId = plain.getString("org_id", null)
                    ?: plain.getString("orgId", null)
                    ?: plain.getString(KEY_ORG_ID, null)
                val secret = plain.getString("device_secret", null)
                    ?: plain.getString("deviceSecret", null)
                    ?: plain.getString("bearer_token", null)
                    ?: plain.getString("token", null)
                    ?: plain.getString(KEY_DEVICE_SECRET, null)
                val recovery = plain.getString("recovery_key", null)
                    ?: plain.getString("recoveryKey", null)
                    ?: plain.getString(KEY_RECOVERY_KEY, null)
                    ?: ""
                val server = plain.getString("server_url", null)
                    ?: plain.getString("serverUrl", null)
                    ?: plain.getString(KEY_SERVER_URL, null)
                    ?: BuildConfig.DEFAULT_SERVER_URL
                if (!deviceId.isNullOrBlank() && !secret.isNullOrBlank()) {
                    saveEnrollment(
                        deviceId = deviceId,
                        orgId = orgId ?: "",
                        deviceSecret = secret,
                        recoveryKey = recovery,
                        serverUrl = server
                    )
                    plain.edit().clear().apply()
                }
            } catch (_: Exception) {
                // ignore
            }
        }

        prefs.edit().putBoolean(KEY_MIGRATED, true).apply()
    }

    private data class LegacyEnrollment(
        val deviceId: String,
        val orgId: String,
        val deviceSecret: String,
        val recoveryKey: String,
        val serverUrl: String
    )

    private fun readLegacyKeystorePrefs(legacy: SharedPreferences): LegacyEnrollment? {
        return try {
            val keyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }
            if (!keyStore.containsAlias(LEGACY_KEY_ALIAS)) return null
            val secretKey = (keyStore.getEntry(LEGACY_KEY_ALIAS, null) as KeyStore.SecretKeyEntry).secretKey

            fun decrypt(encryptedBase64: String): String? {
                return try {
                    val combined = Base64.decode(encryptedBase64, Base64.NO_WRAP)
                    if (combined.size < 12) return null
                    val iv = ByteArray(12)
                    System.arraycopy(combined, 0, iv, 0, 12)
                    val cipherText = ByteArray(combined.size - 12)
                    System.arraycopy(combined, 12, cipherText, 0, cipherText.size)
                    val cipher = Cipher.getInstance(AES_GCM_NO_PADDING)
                    cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(128, iv))
                    String(cipher.doFinal(cipherText), Charsets.UTF_8)
                } catch (_: Exception) {
                    null
                }
            }

            val deviceId = legacy.getString(KEY_DEVICE_ID, null)?.let { decrypt(it) }
            val orgId = legacy.getString(KEY_ORG_ID, null)?.let { decrypt(it) } ?: ""
            val secret = legacy.getString(KEY_DEVICE_SECRET, null)?.let { decrypt(it) }
            val recovery = legacy.getString(KEY_RECOVERY_KEY, null)?.let { decrypt(it) } ?: ""
            val server = legacy.getString(KEY_SERVER_URL, null) ?: BuildConfig.DEFAULT_SERVER_URL
            if (deviceId.isNullOrBlank() || secret.isNullOrBlank()) null
            else LegacyEnrollment(deviceId, orgId, secret, recovery, server)
        } catch (_: Exception) {
            null
        }
    }

    fun saveEnrollment(
        deviceId: String,
        orgId: String,
        deviceSecret: String,
        recoveryKey: String,
        serverUrl: String
    ) {
        prefs.edit()
            .putString(KEY_DEVICE_ID, deviceId)
            .putString(KEY_ORG_ID, orgId)
            .putString(KEY_DEVICE_SECRET, deviceSecret)
            .putString(KEY_RECOVERY_KEY, recoveryKey)
            .putString(KEY_SERVER_URL, serverUrl)
            .putBoolean(KEY_MIGRATED, true)
            .apply()
    }

    fun getDeviceId(): String? = prefs.getString(KEY_DEVICE_ID, null)
    fun getOrgId(): String? = prefs.getString(KEY_ORG_ID, null)
    fun getDeviceSecret(): String? = prefs.getString(KEY_DEVICE_SECRET, null)
    fun getRecoveryKey(): String? = prefs.getString(KEY_RECOVERY_KEY, null)

    fun getServerUrl(): String {
        val saved = prefs.getString(KEY_SERVER_URL, null)?.trim()
        val effective =
            if (saved.isNullOrBlank() || saved.contains(":54321")) {
                BuildConfig.DEFAULT_SERVER_URL
            } else {
                saved
            }
        return effective.trimEnd('/')
    }

    fun isEnrolled(): Boolean = !getDeviceId().isNullOrBlank() && !getDeviceSecret().isNullOrBlank()

    fun saveTickerConfig(json: String?) {
        val editor = prefs.edit()
        if (json.isNullOrBlank()) {
            editor.remove(KEY_TICKER_CONFIG)
        } else {
            editor.putString(KEY_TICKER_CONFIG, json)
        }
        editor.apply()
    }

    fun getTickerConfig(): String? = prefs.getString(KEY_TICKER_CONFIG, null)

    /** Persisted remote mute state so a reboot never blares before first sync. */
    fun saveMuted(muted: Boolean) {
        prefs.edit().putBoolean(KEY_MUTED, muted).apply()
    }

    fun getMuted(): Boolean = prefs.getBoolean(KEY_MUTED, true)

    fun clearCredentials() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val ENCRYPTED_PREFS_NAME = "adscreen_encrypted_prefs"
        private const val LEGACY_PREFS_NAME = "adscreen_secure_prefs"
        private const val ANDROID_KEY_STORE = "AndroidKeyStore"
        private const val LEGACY_KEY_ALIAS = "adscreen_master_key"
        private const val AES_GCM_NO_PADDING = "AES/GCM/NoPadding"

        private const val KEY_DEVICE_ID = "enc_dev_id"
        private const val KEY_ORG_ID = "enc_org_id"
        private const val KEY_DEVICE_SECRET = "enc_dev_secret"
        private const val KEY_RECOVERY_KEY = "enc_rec_key"
        private const val KEY_SERVER_URL = "plain_server_url"
        private const val KEY_MIGRATED = "credentials_migrated"
        private const val KEY_TICKER_CONFIG = "ticker_config_json"
        private const val KEY_MUTED = "muted"
    }
}