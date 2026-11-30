package com.adscreen.player.core.analytics

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.SystemClock
import com.adscreen.player.core.util.nowIso8601
import com.adscreen.player.data.api.DeviceApiClient
import com.adscreen.player.data.api.DeviceUnpairedException
import com.adscreen.player.data.db.LocalDatabase
import com.adscreen.player.data.model.ImpressionEvent
import com.adscreen.player.data.model.ManifestItem
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong

private const val FLUSH_INTERVAL_MS = 30_000L
private const val RUNTIME_TICK_MS = 10_000L
private const val MAX_BATCH_SIZE = 100
private const val MIN_VERIFIED_PLAY_MS = 1_000L
private val FLUSH_BACKOFF_MS = longArrayOf(1_000L, 2_000L, 4_000L)

/**
 * Device credentials needed to upload an impression batch. Kept as a callback
 * so the tracker never holds a stale secret after re-pairing.
 */
data class TelemetryCredentials(
    val serverUrl: String,
    val deviceId: String,
    val deviceSecret: String
)

/** Serializable on-disk queue. Written atomically after every state change. */
@Serializable
private data class PersistedTelemetry(
    val events: List<ImpressionEvent> = emptyList(),
    val total_screen_runtime_ms: Long = 0L,
    val creative_play_counts: Map<String, Int> = emptyMap()
)

/** One ad play currently rendering. Active time is supplied by PlayerItemView. */
class ImpressionSession internal constructor(
    val eventId: String,
    val startedAt: String
) {
    private val activeMs = AtomicLong(0L)

    internal fun addActiveTime(deltaMs: Long) {
        if (deltaMs > 0L) activeMs.addAndGet(deltaMs)
    }

    internal fun consumeActiveMs(): Long = activeMs.get().coerceAtLeast(0L)
}

/**
 * v1.3.3 Proof-of-Play tracker.
 *
 * Every completed ad play is written to filesDir/pending_impressions.json via
 * atomic tmp-file + rename before any network call, so power cuts and long
 * offline periods lose zero data. Batches of at most 100 events are flushed
 * every 30 seconds and immediately when a NET_CAPABILITY_VALIDATED network
 * appears. The server deduplicates by event_id, making retries safe.
 */
class PlaybackTelemetryTracker(
    context: Context,
    private val apiClient: DeviceApiClient,
    private val localDb: LocalDatabase,
    private val credentials: suspend () -> TelemetryCredentials?,
    private val isOnline: () -> Boolean
) {
    private val appContext = context.applicationContext
    private val queueFile = File(appContext.filesDir, "pending_impressions.json")
    private val tempFile = File(appContext.filesDir, "pending_impressions.json.tmp")
    private val rejectedFile = File(appContext.filesDir, "rejected_impressions.json")
    private val rejectedTempFile = File(appContext.filesDir, "rejected_impressions.json.tmp")
    private val json = Json { ignoreUnknownKeys = true }

    private val stateMutex = Mutex()
    private val flushMutex = Mutex()
    private var state = PersistedTelemetry()
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var lastRuntimeTickMs = SystemClock.elapsedRealtime()
    private var scope: CoroutineScope? = null
    private var flushJob: Job? = null
    private var runtimeJob: Job? = null

    init {
        load()
    }

    private fun load() {
        if (!queueFile.exists()) return
        try {
            state = json.decodeFromString<PersistedTelemetry>(queueFile.readText())
        } catch (_: Exception) {
            // Never let a truncated file block playback. Quarantine it and
            // start fresh; acknowledged events are still safe on the server.
            try {
                queueFile.renameTo(File(appContext.filesDir, "pending_impressions.json.corrupt"))
            } catch (_: Exception) {
            }
            state = PersistedTelemetry()
            persistLocked()
        }
    }

    /** Atomic durable write. Must be called while holding stateMutex. */
    private fun persistLocked() {
        try {
            FileOutputStream(tempFile).use { out ->
                out.write(json.encodeToString(state).toByteArray(Charsets.UTF_8))
                out.fd.sync()
            }
            if (!tempFile.renameTo(queueFile)) {
                queueFile.delete()
                tempFile.renameTo(queueFile)
            }
        } catch (_: Exception) {
            // In-memory state remains authoritative; the next write retries.
        }
    }

    private fun loadRejected(): List<ImpressionEvent> {
        if (!rejectedFile.exists()) return emptyList()
        return try {
            json.decodeFromString<List<ImpressionEvent>>(rejectedFile.readText())
        } catch (_: Exception) {
            try {
                rejectedFile.renameTo(File(appContext.filesDir, "rejected_impressions.json.corrupt"))
            } catch (_: Exception) {
            }
            emptyList()
        }
    }

    /** Quarantine server-rejected events so they are never retried or counted. */
    private fun quarantineLocked(rejected: List<ImpressionEvent>) {
        if (rejected.isEmpty()) return
        try {
            val existing = loadRejected().associateBy { it.eventId }.toMutableMap()
            rejected.forEach { existing[it.eventId] = it }
            FileOutputStream(rejectedTempFile).use { out ->
                out.write(json.encodeToString(existing.values.toList()).toByteArray(Charsets.UTF_8))
                out.fd.sync()
            }
            if (!rejectedTempFile.renameTo(rejectedFile)) {
                rejectedFile.delete()
                rejectedTempFile.renameTo(rejectedFile)
            }
        } catch (_: Exception) {
            // Quarantine is diagnostic only; the active queue must still drop
            // rejected IDs so they cannot be double-counted on retry.
        }
    }

    /**
     * Wipes every queue that could carry plays from a previous tenant. Called
     * on unpair and immediately before a new enrollment is persisted.
     */
    suspend fun clearTelemetryQueues() = withContext(Dispatchers.IO) {
        flushJob?.cancel()
        runtimeJob?.cancel()
        flushJob = null
        runtimeJob = null

        stateMutex.withLock {
            state = PersistedTelemetry()
            persistLocked()
        }
        queueFile.delete()
        tempFile.delete()
        rejectedFile.delete()
        rejectedTempFile.delete()
        localDb.clearTelemetryQueues()
    }

    /** Starts the 30s flush loop, screen-runtime counter and network trigger. */
    fun start(coroutineScope: CoroutineScope) {
        if (flushJob?.isActive == true) return
        scope = coroutineScope

        flushJob = coroutineScope.launch(Dispatchers.IO) {
            while (isActive) {
                delay(FLUSH_INTERVAL_MS)
                flush()
            }
        }

        runtimeJob = coroutineScope.launch(Dispatchers.IO) {
            lastRuntimeTickMs = SystemClock.elapsedRealtime()
            while (isActive) {
                delay(RUNTIME_TICK_MS)
                val now = SystemClock.elapsedRealtime()
                val delta = now - lastRuntimeTickMs
                lastRuntimeTickMs = now
                if (delta > 0L) {
                    stateMutex.withLock {
                        state = state.copy(
                            total_screen_runtime_ms = state.total_screen_runtime_ms + delta
                        )
                        persistLocked()
                    }
                }
            }
        }

        registerValidatedNetworkTrigger(coroutineScope)
    }

    private fun registerValidatedNetworkTrigger(coroutineScope: CoroutineScope) {
        try {
            val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    coroutineScope.launch(Dispatchers.IO) {
                        // Capabilities alone are not internet: the monitor's
                        // HTTPS-probe-verified flag is the only safe trigger.
                        if (isOnline()) flush()
                    }
                }

                override fun onCapabilitiesChanged(
                    network: Network,
                    networkCapabilities: NetworkCapabilities
                ) {
                    if (networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) {
                        coroutineScope.launch(Dispatchers.IO) {
                            if (isOnline()) flush()
                        }
                    }
                }
            }
            val request = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                .build()
            cm.registerNetworkCallback(request, callback)
            networkCallback = callback
        } catch (_: Exception) {
            // The periodic 30s flush still covers this case.
        }
    }

    /** Opens a new play session. Call once per composable item instance. */
    fun beginImpression(item: ManifestItem): ImpressionSession {
        return ImpressionSession(
            eventId = UUID.randomUUID().toString(),
            startedAt = nowIso8601()
        )
    }

    /** Records active rendered time. Video callers gate this on READY+playing. */
    fun addActiveTime(session: ImpressionSession, deltaMs: Long) {
        session.addActiveTime(deltaMs)
    }

    /**
     * Finalizes one ad play and persists it immediately, before any upload is
     * attempted. Safe to call more than once: event_id deduplication drops
     * duplicate records in memory and on the server.
     */
    suspend fun completeImpression(
        session: ImpressionSession,
        item: ManifestItem,
        durationMs: Long,
        deviceOnlineDuringPlay: Boolean
    ) {
        val mediaId = item.mediaId.ifBlank { item.id }.ifBlank { "unknown" }
        val endedAt = nowIso8601()
        val activeMs = session.consumeActiveMs().coerceAtMost(durationMs.coerceAtLeast(0L))
        // VERIFIED PLAYS require at least one real second of display time.
        // Short sync jumps and skipped/unrendered assets are not impressions.
        if (activeMs < MIN_VERIFIED_PLAY_MS) return

        stateMutex.withLock {
            if (state.events.any { it.eventId == session.eventId }) return@withLock
            val playCount = (state.creative_play_counts[mediaId] ?: 0) + 1
            val event = ImpressionEvent(
                eventId = session.eventId,
                mediaId = mediaId,
                mediaTitle = item.title,
                mediaType = item.type,
                startedAt = session.startedAt,
                endedAt = endedAt,
                durationMs = durationMs,
                actualPlayMs = activeMs,
                deviceOnlineDuringPlay = deviceOnlineDuringPlay,
                totalScreenRuntimeMs = state.total_screen_runtime_ms,
                playCount = playCount
            )
            state = state.copy(
                events = state.events + event,
                creative_play_counts = state.creative_play_counts + (mediaId to playCount)
            )
            persistLocked()
        }

        if (deviceOnlineDuringPlay || isOnline()) flush()
    }

    /** Uploads the oldest batch. Acknowledged events are removed; the rest retry. */
    suspend fun flush() {
        if (!isOnline() || !flushMutex.tryLock()) return
        try {
            val creds = credentials() ?: return
            val batch: List<ImpressionEvent> = stateMutex.withLock { state.events.take(MAX_BATCH_SIZE) }
            if (batch.isEmpty()) return

            val result = apiClient.sendImpressions(
                creds.serverUrl,
                creds.deviceId,
                creds.deviceSecret,
                batch
            )
            val failure = result.exceptionOrNull()
            if (failure != null) {
                // Keep everything queued. A 401 means the screen was
                // unpaired; PlayerActivity handles re-pairing separately.
                if (failure is DeviceUnpairedException) return
            } else {
                val response = result.getOrNull()
                // A 200 with ok=false means the server explicitly refused the
                // batch. Keep every event in the durable retry queue.
                if (response != null && !response.ok) return
                val accepted = response?.acceptedEventIds?.toSet().orEmpty()
                val duplicates = response?.duplicateEventIds?.toSet().orEmpty()
                val rejected = response?.rejectedEventIds?.toSet().orEmpty()
                // Duplicates were already accepted by the server; rejected IDs
                // are explicitly not accepted and are moved to quarantine.
                val acknowledged = accepted + duplicates
                stateMutex.withLock {
                    quarantineLocked(batch.filter { it.eventId in rejected })
                    state = state.copy(
                        events = state.events.filterNot {
                            it.eventId in acknowledged || it.eventId in rejected
                        }
                    )
                    persistLocked()
                }
            }
        } finally {
            flushMutex.unlock()
        }
    }

    /**
     * Drains every queued proof-of-play event to /api/device/proof-of-play with
     * exponential backoff. Called the moment internet is verified so an offline
     * shift's impressions land before anything else, without double-counting.
     */
    suspend fun flushAllWithBackoff() {
        for (attempt in 0..FLUSH_BACKOFF_MS.size) {
            flush()
            if (pendingCount() == 0) return
            if (attempt < FLUSH_BACKOFF_MS.size) {
                delay(FLUSH_BACKOFF_MS[attempt])
            }
        }
    }

    /** Snapshot of current network validity, used for impression metadata. */
    fun isDeviceOnline(): Boolean = isOnline()

    /** Current durable queue size, exposed for diagnostics/tests. */
    suspend fun pendingCount(): Int = stateMutex.withLock { state.events.size }

    fun stop() {
        flushJob?.cancel()
        runtimeJob?.cancel()
        flushJob = null
        runtimeJob = null
        scope = null
        try {
            networkCallback?.let {
                val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                cm.unregisterNetworkCallback(it)
            }
        } catch (_: Exception) {
        } finally {
            networkCallback = null
        }
    }
}
