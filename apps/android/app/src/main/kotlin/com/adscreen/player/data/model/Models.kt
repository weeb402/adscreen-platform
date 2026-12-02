package com.adscreen.player.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

@Serializable
data class ClaimRequest(
    @SerialName("pairing_code") val pairingCode: String,
    @SerialName("app_version") val appVersion: String,
    @SerialName("hardware_info") val hardwareInfo: Map<String, String> = emptyMap()
)

@Serializable
data class ClaimResponse(
    @SerialName("device_id") val deviceId: String,
    @SerialName("org_id") val orgId: String,
    @SerialName("device_secret") val deviceSecret: String,
    @SerialName("recovery_key") val recoveryKey: String,
    @SerialName("kiosk_desired") val kioskDesired: Boolean = true
)

@Serializable
data class ManifestItem(
    @SerialName("id") val id: String = "",
    @SerialName("media_id") val mediaId: String = "",
    @SerialName("type") val type: String = "image", // video, image, website, instagram
    @SerialName("title") val title: String = "",
    @SerialName("storage_path") val storagePath: String? = null,
    @SerialName("url") val url: String? = null,
    @SerialName("sha256") val sha256: String? = null,
    @SerialName("size_bytes") val sizeBytes: Long? = null,
    @SerialName("duration_ms") val durationMs: Int = 10000,
    @SerialName("order_index") val orderIndex: Int = 0,
    @SerialName("fit_mode") val fitMode: String = "contain", // contain, cover
    @SerialName("transition") val transition: String = "cut", // cut, fade
    /** Local file path for USB/offline playback; bypasses cache lookup when set. */
    @SerialName("local_path") val localPath: String? = null
)

@Serializable
data class TickerConfig(
    @SerialName("enabled") val enabled: Boolean = false,
    @SerialName("text") val text: String = "",
    @SerialName("bg_color") val bgColor: String = "#0F172A",
    @SerialName("text_color") val textColor: String = "#FFFFFF",
    @SerialName("speed") val speed: String = "normal"
)

@Serializable
data class ManifestResponse(
    @SerialName("device_id") val deviceId: String? = null,
    @SerialName("org_id") val orgId: String? = null,
    @SerialName("campaign_id") val campaignId: String? = null,
    @SerialName("campaign_name") val campaignName: String? = null,
    @SerialName("playlist_id") val playlistId: String? = null,
    @SerialName("playlist_name") val playlistName: String? = null,
    @SerialName("paused") val paused: Boolean = false,
    @SerialName("kiosk_desired") val kioskDesired: Boolean = true,
    @SerialName("orientation") val orientation: String = "portrait",
    @SerialName("muted") val muted: Boolean? = null,
    /** Legacy mirror of [muted] for older portal deployments. */
    @SerialName("is_muted") val isMuted: Boolean = true,
    @SerialName("items") val items: List<ManifestItem> = emptyList(),
    @SerialName("synced_at") val syncedAt: String? = null,
    @SerialName("server_now_ms") val serverNowMs: Long? = null,
    @SerialName("sync_group_id") val syncGroupId: String? = null,
    @SerialName("playlist_started_at_ms") val playlistStartedAtMs: Long? = null,
    /** Canonical sync epoch used for exact playlist position alignment. */
    @SerialName("sync_epoch_ms") val syncEpochMs: Long? = null,
    @SerialName("ticker") val ticker: TickerConfig? = null
) {
    val effectiveMuted: Boolean
        get() = muted ?: isMuted
}

@Serializable
data class HeartbeatRequest(
    @SerialName("app_version") val appVersion: String,
    @SerialName("kiosk_capability") val kioskCapability: String,
    @SerialName("kiosk_active") val kioskActive: Boolean,
    @SerialName("current_item") val currentItem: String? = null,
    @SerialName("storage_free_bytes") val storageFreeBytes: Long = 0L,
    @SerialName("playback_state") val playbackState: String = "idle",
    /** v1.6.1 truthful ExoPlayer rendering state: playing while rendering, idle otherwise. */
    @SerialName("live_state") val liveState: String = "idle",
    @SerialName("hardware_info") val hardwareInfo: Map<String, String> = emptyMap(),
    // v1.5.0 connectivity telemetry. Nullable so older servers ignore them.
    @SerialName("activated_at") val activatedAt: String? = null,
    @SerialName("wifi_connected") val wifiConnected: Boolean? = null,
    @SerialName("wifi_connected_at") val wifiConnectedAt: String? = null,
    @SerialName("has_internet") val hasInternet: Boolean? = null,
    @SerialName("internet_verified_at") val internetVerifiedAt: String? = null,
    @SerialName("event_type") val eventType: String = "heartbeat"
)

@Serializable
data class HeartbeatResponse(
    @SerialName("ok") val ok: Boolean = true,
    @SerialName("server_time") val serverTime: String = "",
    @SerialName("commands_pending") val commandsPending: Boolean = false,
    @SerialName("kiosk_desired") val kioskDesired: Boolean = true,
    @SerialName("paused") val paused: Boolean = false,
    @SerialName("playback_state") val playbackState: String? = null,
    @SerialName("live_state") val liveState: String? = null,
    @SerialName("muted") val muted: Boolean? = null,
    @SerialName("is_muted") val legacyMuted: Boolean? = null
) {
    val effectiveMuted: Boolean?
        get() = muted ?: legacyMuted
}

@Serializable
data class UpdateCheckRequest(
    @SerialName("platform") val platform: String = "android",
    @SerialName("current_version_code") val currentVersionCode: Int
)

@Serializable
data class AppRelease(
    @SerialName("version_code") val versionCode: Int,
    @SerialName("version_name") val versionName: String,
    @SerialName("download_url") val downloadUrl: String,
    @SerialName("sha256_checksum") val sha256Checksum: String? = null,
    @SerialName("size_bytes") val sizeBytes: Long = 0L,
    @SerialName("mandatory") val mandatory: Boolean = false,
    @SerialName("published_at") val publishedAt: String? = null
)

@Serializable
data class UpdateCheckResponse(
    @SerialName("update_available") val updateAvailable: Boolean = false,
    @SerialName("platform") val platform: String = "android",
    @SerialName("current_version_code") val currentVersionCode: Int = 0,
    @SerialName("release") val release: AppRelease? = null
)

/**
 * Public update manifest served from
 * https://adscreen-web.vercel.app/downloads/latest.json
 */
@Serializable
data class LatestAndroidRelease(
    @SerialName("fileName") val fileName: String = "",
    @SerialName("sizeBytes") val sizeBytes: Long = 0L,
    @SerialName("sha256") val sha256: String? = null,
    @SerialName("minOs") val minOs: String? = null,
    @SerialName("downloadUrl") val downloadUrl: String = ""
)

@Serializable
data class LatestManifest(
    @SerialName("version") val version: String = "",
    @SerialName("versionCode") val versionCode: Int = 0,
    @SerialName("android") val android: LatestAndroidRelease? = null,
    @SerialName("releasedAt") val releasedAt: String? = null
)

@Serializable
data class CommandItem(
    @SerialName("id") val id: String,
    @SerialName("type") val type: String, // play, pause, resume, stop, sync_now, enter_kiosk, exit_kiosk, reboot
    @SerialName("payload") val payload: JsonObject = JsonObject(emptyMap()),
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("expires_at") val expiresAt: String? = null
)

@Serializable
data class CommandsListResponse(
    @SerialName("commands") val commands: List<CommandItem> = emptyList()
)

@Serializable
data class CommandAckRequest(
    @SerialName("status") val status: String, // succeeded, failed
    @SerialName("result_message") val resultMessage: String? = null
)

@Serializable
data class EventEntry(
    @SerialName("idempotency_key") val idempotencyKey: String,
    @SerialName("kind") val kind: String,
    @SerialName("payload") val payload: Map<String, String> = emptyMap(),
    @SerialName("occurred_at") val occurredAt: String
)

@Serializable
data class PlaybackLogEntry(
    @SerialName("idempotency_key") val idempotencyKey: String,
    @SerialName("media_id") val mediaId: String,
    @SerialName("campaign_id") val campaignId: String? = null,
    @SerialName("playlist_id") val playlistId: String? = null,
    @SerialName("started_at") val startedAt: String,
    @SerialName("duration_ms") val durationMs: Int,
    @SerialName("completed") val completed: Boolean = true
)

@Serializable
data class EventsBatchRequest(
    @SerialName("events") val events: List<EventEntry> = emptyList(),
    @SerialName("playback_logs") val playbackLogs: List<PlaybackLogEntry> = emptyList()
)

@Serializable
data class PinPolicyResponse(
    @SerialName("version") val version: Int = 1,
    @SerialName("kdf") val kdf: String = "PBKDF2WithHmacSHA256",
    @SerialName("kdf_params") val kdfParams: Map<String, Int>? = null,
    @SerialName("max_attempts") val maxAttempts: Int = 5,
    @SerialName("verify_endpoint") val verifyEndpoint: String = "/api/v1/device/pin/verify"
)

@Serializable
data class PinVerifyRequest(
    @SerialName("pin") val pin: String
)

@Serializable
data class PinVerifyResponse(
    @SerialName("valid") val valid: Boolean = false
)

@Serializable
data class MediaUrlRequest(
    @SerialName("media_id") val mediaId: String? = null,
    @SerialName("storage_path") val storagePath: String? = null
)

@Serializable
data class MediaUrlResponse(
    @SerialName("download_url") val downloadUrl: String,
    @SerialName("expires_in") val expiresIn: Int = 3600
)

/**
 * v1.3.3 Proof-of-Play event. `actual_play_ms` is measured from real rendered
 * frames, never from wall-clock slot length: video time only accumulates while
 * ExoPlayer is READY and actively playing, and image time only while the ad is
 * in the foreground and not paused.
 */
@Serializable
data class ImpressionEvent(
    @SerialName("event_id") val eventId: String,
    @SerialName("media_id") val mediaId: String,
    @SerialName("media_title") val mediaTitle: String = "",
    @SerialName("media_type") val mediaType: String = "image",
    @SerialName("started_at") val startedAt: String,
    @SerialName("ended_at") val endedAt: String,
    @SerialName("duration_ms") val durationMs: Long,
    @SerialName("actual_play_ms") val actualPlayMs: Long,
    @SerialName("device_online_during_play") val deviceOnlineDuringPlay: Boolean,
    @SerialName("total_screen_runtime_ms") val totalScreenRuntimeMs: Long = 0L,
    @SerialName("play_count") val playCount: Int = 1
)

@Serializable
data class ImpressionsBatchRequest(
    @SerialName("events") val events: List<ImpressionEvent>
)

@Serializable
data class ImpressionsBatchResponse(
    @SerialName("ok") val ok: Boolean = true,
    @SerialName("accepted_event_ids") val acceptedEventIds: List<String> = emptyList(),
    @SerialName("duplicate_event_ids") val duplicateEventIds: List<String> = emptyList(),
    @SerialName("rejected_event_ids") val rejectedEventIds: List<String> = emptyList(),
    @SerialName("received") val received: Int = 0
)
