package com.adscreen.player.core.crypto

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.adscreen.player.BuildConfig
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class KeyStoreManager(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("adscreen_secure_prefs", Context.MODE_PRIVATE)

    private val keyStore: KeyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply {
        load(null)
    }

    init {
        ensureMasterKey()
    }

    private fun ensureMasterKey() {
        if (!keyStore.containsAlias(KEY_ALIAS)) {
            val keyGenerator = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES,
                ANDROID_KEY_STORE
            )
            val spec = KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
            keyGenerator.init(spec)
            keyGenerator.generateKey()
        }
    }

    private fun getSecretKey(): SecretKey {
        return (keyStore.getEntry(KEY_ALIAS, null) as KeyStore.SecretKeyEntry).secretKey
    }

    private fun encrypt(plainText: String): String {
        val cipher = Cipher.getInstance(AES_GCM_NO_PADDING)
        cipher.init(Cipher.ENCRYPT_MODE, getSecretKey())
        val iv = cipher.iv
        val cipherText = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        // Combine IV (12 bytes) + CipherText
        val combined = ByteArray(iv.size + cipherText.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(cipherText, 0, combined, iv.size, cipherText.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decrypt(encryptedBase64: String): String? {
        return try {
            val combined = Base64.decode(encryptedBase64, Base64.NO_WRAP)
            if (combined.size < 12) return null
            val iv = ByteArray(12)
            System.arraycopy(combined, 0, iv, 0, 12)
            val cipherTextSize = combined.size - 12
            val cipherText = ByteArray(cipherTextSize)
            System.arraycopy(combined, 12, cipherText, 0, cipherTextSize)

            val cipher = Cipher.getInstance(AES_GCM_NO_PADDING)
            val spec = GCMParameterSpec(128, iv)
            cipher.init(Cipher.DECRYPT_MODE, getSecretKey(), spec)
            String(cipher.doFinal(cipherText), Charsets.UTF_8)
        } catch (e: Exception) {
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
            .putString(KEY_DEVICE_ID, encrypt(deviceId))
            .putString(KEY_ORG_ID, encrypt(orgId))
            .putString(KEY_DEVICE_SECRET, encrypt(deviceSecret))
            .putString(KEY_RECOVERY_KEY, encrypt(recoveryKey))
            .putString(KEY_SERVER_URL, serverUrl)
            .apply()
    }

    fun getDeviceId(): String? = prefs.getString(KEY_DEVICE_ID, null)?.let { decrypt(it) }
    fun getOrgId(): String? = prefs.getString(KEY_ORG_ID, null)?.let { decrypt(it) }
    fun getDeviceSecret(): String? = prefs.getString(KEY_DEVICE_SECRET, null)?.let { decrypt(it) }
    fun getRecoveryKey(): String? = prefs.getString(KEY_RECOVERY_KEY, null)?.let { decrypt(it) }
    fun getServerUrl(): String {
        val saved = prefs.getString(KEY_SERVER_URL, null)?.trim()
        // Migrate the old Supabase default (:54321) to the Next.js backend.
        val effective =
            if (saved.isNullOrBlank() || saved.contains(":54321")) {
                BuildConfig.DEFAULT_SERVER_URL
            } else {
                saved
            }
        return effective.trimEnd('/')
    }

    fun isEnrolled(): Boolean = !getDeviceId().isNullOrBlank() && !getDeviceSecret().isNullOrBlank()

    fun clearCredentials() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val ANDROID_KEY_STORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "adscreen_master_key"
        private const val AES_GCM_NO_PADDING = "AES/GCM/NoPadding"

        private const val KEY_DEVICE_ID = "enc_dev_id"
        private const val KEY_ORG_ID = "enc_org_id"
        private const val KEY_DEVICE_SECRET = "enc_dev_secret"
        private const val KEY_RECOVERY_KEY = "enc_rec_key"
        private const val KEY_SERVER_URL = "plain_server_url"
    }
}
