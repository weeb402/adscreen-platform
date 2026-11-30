package com.adscreen.player.data.api

import com.adscreen.player.data.cache.MediaCacheManager
import com.adscreen.player.data.model.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.atomic.AtomicInteger

/**
 * Thrown when the backend rejects a device credential with HTTP 401. This
 * happens when the screen was unpaired in the client portal or its secret was
 * rotated; the player must wipe local enrollment and re-enter pairing.
 */
class DeviceUnpairedException(message: String = "Device is no longer paired") : Exception(message)

/** Server rejected a PIN attempt; [code] distinguishes invalid PIN from lockout. */
class PinVerificationException(
    val code: String,
    message: String,
    val locked: Boolean = false
) : Exception(message)

class DeviceApiClient(
    private val client: OkHttpClient = MediaCacheManager.createHttpClient()
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    /** Last HTTP status observed by the diagnostic overlay (0 = no response). */
    private val lastManifestHttpCode = AtomicInteger(0)
    private val lastHeartbeatHttpCode = AtomicInteger(0)
    private val lastImpressionsHttpCode = AtomicInteger(0)

    val manifestHttpCode: Int get() = lastManifestHttpCode.get()
    val heartbeatHttpCode: Int get() = lastHeartbeatHttpCode.get()
    val impressionsHttpCode: Int get() = lastImpressionsHttpCode.get()

    suspend fun claim(serverUrl: String, pairingCode: String, appVersion: String): Result<ClaimResponse> =
        withContext(Dispatchers.IO) {
            try {
                val reqBody = json.encodeToString(
                    ClaimRequest(
                        pairingCode = pairingCode,
                        appVersion = appVersion,
                        hardwareInfo = mapOf("os" to "Android", "sdk" to android.os.Build.VERSION.SDK_INT.toString())
                    )
                ).toRequestBody(jsonMediaType)

                val request = Request.Builder()
                    .url("${serverUrl.trimEnd('/')}/api/v1/device/claim")
                    .post(reqBody)
                    .build()

                val response = client.newCall(request).execute()
                val bodyStr = response.body?.string() ?: ""

                if (response.isSuccessful) {
                    val claimResp = json.decodeFromString<ClaimResponse>(bodyStr)
                    Result.success(claimResp)
                } else {
                    Result.failure(Exception("Claim failed (${response.code}): $bodyStr"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    sealed class ManifestResult {
        data class Success(val manifest: ManifestResponse, val etag: String) : ManifestResult()
        object NotModified : ManifestResult()
        data class Error(val exception: Throwable) : ManifestResult()
    }

    suspend fun fetchManifest(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        lastEtag: String?
    ): ManifestResult = withContext(Dispatchers.IO) {
        try {
            val reqBuilder = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/manifest")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)

            if (!lastEtag.isNullOrBlank()) {
                reqBuilder.header("If-None-Match", lastEtag)
            }

            val response = client.newCall(reqBuilder.build()).execute()
            lastManifestHttpCode.set(response.code)

            if (response.code == 304) {
                return@withContext ManifestResult.NotModified
            }

            if (response.code == 401) {
                return@withContext ManifestResult.Error(
                    DeviceUnpairedException("Manifest rejected this device credential")
                )
            }

            val bodyStr = response.body?.string() ?: ""
            if (response.isSuccessful) {
                val manifest = json.decodeFromString<ManifestResponse>(bodyStr)
                val etag = response.header("ETag") ?: ""
                ManifestResult.Success(manifest, etag)
            } else {
                ManifestResult.Error(Exception("Manifest fetch error (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            lastManifestHttpCode.set(0)
            ManifestResult.Error(e)
        }
    }

    suspend fun heartbeat(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        heartbeatReq: HeartbeatRequest
    ): Result<HeartbeatResponse> = withContext(Dispatchers.IO) {
        try {
            val reqBody = json.encodeToString(heartbeatReq).toRequestBody(jsonMediaType)
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/heartbeat")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .post(reqBody)
                .build()

            val response = client.newCall(request).execute()
            lastHeartbeatHttpCode.set(response.code)
            val bodyStr = response.body?.string() ?: ""

            if (response.code == 401) {
                throw DeviceUnpairedException("Heartbeat rejected this device credential")
            }

            if (response.isSuccessful) {
                Result.success(json.decodeFromString<HeartbeatResponse>(bodyStr))
            } else {
                Result.failure(Exception("Heartbeat failed (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            lastHeartbeatHttpCode.set(0)
            Result.failure(e)
        }
    }

    suspend fun fetchCommands(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String
    ): Result<List<CommandItem>> = withContext(Dispatchers.IO) {
        try {
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/commands")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .get()
                .build()

            val response = client.newCall(request).execute()
            val bodyStr = response.body?.string() ?: ""

            if (response.code == 401) {
                throw DeviceUnpairedException("Commands rejected this device credential")
            }

            if (response.isSuccessful) {
                val listResp = json.decodeFromString<CommandsListResponse>(bodyStr)
                Result.success(listResp.commands)
            } else {
                Result.failure(Exception("Fetch commands failed (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun ackCommand(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        commandId: String,
        status: String,
        resultMessage: String?
    ): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val reqBody = json.encodeToString(CommandAckRequest(status, resultMessage)).toRequestBody(jsonMediaType)
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/commands/$commandId/ack")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .post(reqBody)
                .build()

            val response = client.newCall(request).execute()
            if (response.code == 401) {
                throw DeviceUnpairedException("Command acknowledgement rejected this device credential")
            }
            if (response.isSuccessful) {
                Result.success(Unit)
            } else {
                Result.failure(Exception("Ack failed (${response.code})"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendEventsBatch(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        batch: EventsBatchRequest
    ): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val reqBody = json.encodeToString(batch).toRequestBody(jsonMediaType)
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/events")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .post(reqBody)
                .build()

            val response = client.newCall(request).execute()
            if (response.code == 401) {
                throw DeviceUnpairedException("Events rejected this device credential")
            }
            if (response.isSuccessful) {
                Result.success(Unit)
            } else {
                Result.failure(Exception("Events post failed (${response.code})"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * Proof-of-Play ingestion. v1.6.1 posts the durable queue to the canonical
     * /api/v1/device/proof-of-play route; the server deduplicates by event_id, so
     * a retry after a timeout is safe and never double-counts an impression.
     */
    suspend fun sendImpressions(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        events: List<ImpressionEvent>
    ): Result<ImpressionsBatchResponse> = withContext(Dispatchers.IO) {
        try {
            val reqBody = json.encodeToString(ImpressionsBatchRequest(events))
                .toRequestBody(jsonMediaType)
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/proof-of-play")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .post(reqBody)
                .build()

            val response = client.newCall(request).execute()
            lastImpressionsHttpCode.set(response.code)
            val bodyStr = response.body?.string() ?: ""

            if (response.code == 401) {
                throw DeviceUnpairedException("Impressions rejected this device credential")
            }

            if (response.isSuccessful) {
                if (bodyStr.isBlank()) {
                    Result.success(
                        ImpressionsBatchResponse(acceptedEventIds = events.map { it.eventId })
                    )
                } else {
                    // Never infer acceptance from `received`. Only IDs the server
                    // explicitly accepted may be removed from the durable queue.
                    Result.success(json.decodeFromString<ImpressionsBatchResponse>(bodyStr))
                }
            } else {
                Result.failure(Exception("Impressions post failed (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            lastImpressionsHttpCode.set(0)
            Result.failure(e)
        }
    }

    suspend fun checkForUpdate(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        currentVersionCode: Int,
        platform: String = "android"
    ): Result<UpdateCheckResponse> = withContext(Dispatchers.IO) {
        try {
            val reqBody = json.encodeToString(
                UpdateCheckRequest(
                    platform = platform,
                    currentVersionCode = currentVersionCode
                )
            ).toRequestBody(jsonMediaType)
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/update-check")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .post(reqBody)
                .build()

            val response = client.newCall(request).execute()
            val bodyStr = response.body?.string() ?: ""

            if (response.code == 401) {
                throw DeviceUnpairedException("Update check rejected this device credential")
            }

            if (response.isSuccessful) {
                Result.success(json.decodeFromString<UpdateCheckResponse>(bodyStr))
            } else {
                Result.failure(Exception("Update check failed (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun fetchPinPolicy(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String
    ): Result<PinPolicyResponse> = withContext(Dispatchers.IO) {        try {
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/pin-policy")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .get()
                .build()

            val response = client.newCall(request).execute()
            val bodyStr = response.body?.string() ?: ""

            if (response.code == 401) {
                throw DeviceUnpairedException("PIN policy rejected this device credential")
            }

            if (response.isSuccessful) {
                Result.success(json.decodeFromString<PinPolicyResponse>(bodyStr))
            } else {
                Result.failure(Exception("PIN policy failed (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * Verifies the standard Exit PIN on the server. No KDF material is stored
     * on the device and no hash/salt is ever returned by pin-policy.
     */
    suspend fun verifyPin(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        pin: String
    ): Result<Boolean> = withContext(Dispatchers.IO) {
        try {
            val reqBody = json.encodeToString(PinVerifyRequest(pin)).toRequestBody(jsonMediaType)
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/pin/verify")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .post(reqBody)
                .build()

            val response = client.newCall(request).execute()
            val bodyStr = response.body?.string() ?: ""

            if (response.code == 401) {
                throw DeviceUnpairedException("PIN verification rejected this device credential")
            }

            if (response.isSuccessful) {
                val parsed = json.decodeFromString<PinVerifyResponse>(bodyStr)
                Result.success(parsed.valid)
            } else {
                val error = runCatching {
                    json.parseToJsonElement(bodyStr).jsonObject["error"]?.jsonObject
                }.getOrNull()
                throw PinVerificationException(
                    code = error?.get("code")?.toString()?.trim('"') ?: "PIN_VERIFY_FAILED",
                    message = error?.get("message")?.toString()?.trim('"')
                        ?: "PIN verification failed (${response.code})",
                    locked = response.code == 429
                )
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun fetchMediaSignedUrl(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        mediaId: String?,
        storagePath: String?
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val reqBody = json.encodeToString(MediaUrlRequest(mediaId, storagePath)).toRequestBody(jsonMediaType)
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/media-url")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .post(reqBody)
                .build()

            val response = client.newCall(request).execute()
            val bodyStr = response.body?.string() ?: ""

            if (response.code == 401) {
                throw DeviceUnpairedException("Media URL rejected this device credential")
            }

            if (response.isSuccessful) {
                val resp = json.decodeFromString<MediaUrlResponse>(bodyStr)
                Result.success(resp.downloadUrl)
            } else {
                Result.failure(Exception("Media URL fetch failed (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /**
     * Uploads a low-resolution JPEG screen preview. The backend stores it in
     * private Supabase Storage and returns only a signed URL to portal users.
     */
    suspend fun uploadSnapshot(
        serverUrl: String,
        deviceId: String,
        deviceSecret: String,
        jpegBytes: ByteArray
    ): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val request = Request.Builder()
                .url("${serverUrl.trimEnd('/')}/api/v1/device/snapshot")
                .header("Authorization", "Bearer $deviceSecret")
                .header("X-Device-Id", deviceId)
                .header("Content-Type", "image/jpeg")
                .post(jpegBytes.toRequestBody("image/jpeg".toMediaType()))
                .build()

            val response = client.newCall(request).execute()
            val bodyStr = response.body?.string().orEmpty()

            if (response.code == 401) {
                throw DeviceUnpairedException("Snapshot upload rejected this device credential")
            }
            if (response.isSuccessful) {
                Result.success(Unit)
            } else {
                Result.failure(Exception("Snapshot upload failed (${response.code}): $bodyStr"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
