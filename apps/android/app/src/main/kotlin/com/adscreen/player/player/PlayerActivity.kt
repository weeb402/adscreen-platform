package com.adscreen.player.player

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import android.util.Log
import android.view.LayoutInflater
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.annotation.OptIn
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.lifecycleScope
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import coil.compose.AsyncImage
import com.adscreen.player.BuildConfig
import com.adscreen.player.R
import com.adscreen.player.core.analytics.PlaybackTelemetryTracker
import com.adscreen.player.core.analytics.TelemetryCredentials
import com.adscreen.player.core.crypto.EmergencyRecoveryVerifier
import com.adscreen.player.core.crypto.KeyStoreManager
import com.adscreen.player.core.crypto.PinVerifier
import com.adscreen.player.core.update.ApkInstaller
import com.adscreen.player.core.update.AppUpdateManager
import com.adscreen.player.core.update.AvailableUpdate
import com.adscreen.player.core.update.SilentApkInstaller
import com.adscreen.player.core.update.UpdateWorker
import com.adscreen.player.core.util.nowIso8601
import com.adscreen.player.data.api.DeviceApiClient
import com.adscreen.player.data.api.DeviceUnpairedException
import com.adscreen.player.data.cache.AssetCacheManager
import com.adscreen.player.data.cache.MediaCacheManager
import com.adscreen.player.data.db.LocalDatabase
import com.adscreen.player.data.model.EventsBatchRequest
import com.adscreen.player.data.model.HeartbeatRequest
import com.adscreen.player.data.model.ManifestItem
import com.adscreen.player.data.model.ManifestResponse
import com.adscreen.player.data.model.TickerConfig
import kotlinx.coroutines.isActive
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import com.adscreen.player.core.network.WifiAutoConnector
import com.adscreen.player.receivers.BootReceiver
import com.adscreen.player.kiosk.KioskManager
import com.adscreen.player.ui.pairing.PairingScreen
import com.adscreen.player.ui.pin.PinExitDialog
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import java.io.File
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.max

private const val SYNC_DRIFT_TOLERANCE_MS = 400L
private const val FORCE_SYNC_DEBOUNCE_MS = 2_000L
/** v1.3.3: while idle, bypass cached ETags every 10s until media is playable. */
private const val IDLE_CONTENT_RETRY_MS = 10_000L
private const val TAG = "PlayerActivity"

class PlayerActivity : ComponentActivity() {

    private lateinit var keyStoreManager: KeyStoreManager
    private lateinit var pinVerifier: PinVerifier
    private lateinit var recoveryVerifier: EmergencyRecoveryVerifier
    private lateinit var localDb: LocalDatabase
    private lateinit var cacheManager: AssetCacheManager
    private lateinit var apiClient: DeviceApiClient
    private lateinit var kioskManager: KioskManager
    private lateinit var appUpdateManager: AppUpdateManager
    private lateinit var telemetryTracker: PlaybackTelemetryTracker

    private val json = Json { ignoreUnknownKeys = true }

    // State
    private val isEnrolledState = mutableStateOf(false)
    private val isPairingLoading = mutableStateOf(false)
    private val pairingError = mutableStateOf<String?>(null)

    // Playback state
    private val activePlaylist = mutableStateListOf<ManifestItem>()
    private val currentItemIndex = mutableIntStateOf(0)
    private val isKioskActiveState = mutableStateOf(false)
    private val isPausedState = mutableStateOf(false)
    private val tickerState = mutableStateOf(TickerConfig())
    /** Visible on the idle "Ready — Waiting for Content" screen. */
    private val manifestStatus = mutableStateOf<String?>(null)

    // Sync alignment state (v1.2.2)
    private var serverClockOffsetMs: Long = 0L
    private var syncGroupId: String? = null
    private var playlistStartedAtMs: Long = 0L
    private val currentItemStartOffsetMs = mutableStateOf(0L) // seek/slot offset for active item when aligned

    private data class AlignedPlayback(
        val index: Int,
        val offsetWithinItemMs: Long,
        val positionInLoopMs: Long
    )

    // PIN modal
    private val showPinDialog = mutableStateOf(false)
    private val pinError = mutableStateOf<String?>(null)

    // OTA update dialog
    private val availableUpdate = mutableStateOf<AvailableUpdate?>(null)
    private val updateDownloading = mutableStateOf(false)
    private val updateProgress = mutableStateOf(0)
    private val updateError = mutableStateOf<String?>(null)
    private var dismissedUpdateVersionCode = 0
    private var unpairedHandled = false
    private var updateCheckJob: Job? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private val silentUpdateInProgress = AtomicBoolean(false)
    private lateinit var wifiAutoConnector: WifiAutoConnector
    private val manifestSyncMutex = Mutex()
    private val lastForcedSyncAtMs = java.util.concurrent.atomic.AtomicLong(0L)

    // Hidden admin exit gesture: 5 rapid taps in the top-left corner within 3 seconds
    private val topLeftTapTimes = mutableListOf<Long>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        installCrashWatchdog()

        // Feature 3: keep the panel awake 24/7 and hide the status/navigation
        // bars so the standee shows nothing but the active ad.
        configureKioskWindow()

        keyStoreManager = KeyStoreManager(applicationContext)
        pinVerifier = PinVerifier(applicationContext)
        recoveryVerifier = EmergencyRecoveryVerifier(applicationContext)
        localDb = LocalDatabase(applicationContext)
        val okHttpClient = OkHttpClient.Builder().build()
        cacheManager = AssetCacheManager(applicationContext, okHttpClient)
        apiClient = DeviceApiClient(okHttpClient)
        kioskManager = KioskManager(applicationContext)
        appUpdateManager = AppUpdateManager(cacheDir, okHttpClient)
        wifiAutoConnector = WifiAutoConnector(applicationContext)

        // Commercial panels frequently boot with the Wi-Fi radio switched off
        // and no one on site to open Settings. Reclaim it immediately and keep
        // a 10s watchdog alive while the device has no validated internet.
        wifiAutoConnector.reclaimWifi("app-launch")
        wifiAutoConnector.startWatchdog(lifecycleScope)
        BootReceiver.scheduleWifiWatchdog(applicationContext)

        telemetryTracker = PlaybackTelemetryTracker(
            context = applicationContext,
            apiClient = apiClient,
            credentials = {
                val deviceId = keyStoreManager.getDeviceId()
                val secret = keyStoreManager.getDeviceSecret()
                if (deviceId.isNullOrBlank() || secret.isNullOrBlank()) {
                    null
                } else {
                    TelemetryCredentials(keyStoreManager.getServerUrl(), deviceId, secret)
                }
            },
            isOnline = { wifiAutoConnector.hasValidatedInternet() }
        )
        telemetryTracker.start(lifecycleScope)

        kioskManager.recordAppStart()
        tickerState.value = loadCachedTicker()
        isEnrolledState.value = keyStoreManager.isEnrolled()

        if (isEnrolledState.value) {
            startPlaybackPipeline()
        }

        setContent {
            MaterialTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = Color.Black
                ) {
                    val isEnrolled by remember { isEnrolledState }
                    val pairingLoading by remember { isPairingLoading }
                    val pairingErr by remember { pairingError }

                    if (!isEnrolled) {
                        PairingScreen(
                            initialServerUrl = keyStoreManager.getServerUrl(),
                            isLoading = pairingLoading,
                            errorMessage = pairingErr,
                            onPair = { serverUrl, code ->
                                handlePairing(serverUrl, code)
                            }
                        )
                    } else {
                        val playlist = activePlaylist
                        val currentIndex by remember { currentItemIndex }
                        val isPaused by remember { isPausedState }
                        val update by remember { availableUpdate }
                        val downloadingUpdate by remember { updateDownloading }
                        val downloadProgress by remember { updateProgress }
                        val updateErrorMessage by remember { updateError }
                        val currentItem = playlist.getOrNull(currentIndex)
                        val startOffsetMs by remember { currentItemStartOffsetMs }
                        val ticker by remember { tickerState }
                        val showTicker = ticker.enabled && ticker.text.trim().isNotEmpty()

                        Box(modifier = Modifier.fillMaxSize()) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(bottom = if (showTicker) 54.dp else 0.dp)
                            ) {
                                if (currentItem != null) {
                                    key(currentItem.id, currentIndex, startOffsetMs) {
                                        PlayerItemView(
                                            item = currentItem,
                                            cacheManager = cacheManager,
                                            telemetryTracker = telemetryTracker,
                                            isPaused = isPaused,
                                            startOffsetMs = startOffsetMs,
                                            onItemFinished = {
                                                advanceNextItem()
                                            }
                                        )
                                    }
                                } else {
                                    val status by remember { manifestStatus }
                                    ReadyWaitingScreen(status = status)
                                }
                            }

                            if (showTicker) {
                                TickerBar(
                                    config = ticker,
                                    modifier = Modifier
                                        .align(Alignment.BottomCenter)
                                        .fillMaxWidth()
                                        .height(54.dp)
                                )
                            }

                            // Hidden admin exit gesture: 5 rapid taps in the top-left corner within 3 seconds
                            CornerTapTarget(Alignment.TopStart, enableExitGesture = true)
                            CornerTapTarget(Alignment.TopEnd)
                            CornerTapTarget(Alignment.BottomStart)
                            CornerTapTarget(Alignment.BottomEnd)

                            // PIN Exit Dialog
                            val showDialog by remember { showPinDialog }
                            val pinErr by remember { pinError }

                            if (showDialog) {
                                PinExitDialog(
                                    isLockedOut = pinVerifier.isLockedOut(),
                                    remainingLockoutSeconds = pinVerifier.getRemainingLockoutSeconds(),
                                    errorMessage = pinErr,
                                    onVerifyPin = { pin -> handlePinSubmit(pin) },
                                    onVerifyRecoveryCode = { code -> handleRecoverySubmit(code) },
                                    onDismiss = {
                                        showPinDialog.value = false
                                        pinError.value = null
                                    }
                                )
                            }

                            val release = update
                            val deviceOwner = remember { SilentApkInstaller.isDeviceOwner(this@PlayerActivity) }
                            // Final guard at render time: never show stale dialogs
                            // for the currently installed version code.
                            if (release != null &&
                                release.versionCode > BuildConfig.VERSION_CODE &&
                                !deviceOwner
                            ) {
                                UpdateAvailableDialog(
                                    update = release,
                                    isDownloading = downloadingUpdate,
                                    progress = downloadProgress,
                                    errorMessage = updateErrorMessage,
                                    onUpdateNow = { downloadAndInstallUpdate(release) },
                                    onLater = {
                                        dismissedUpdateVersionCode = release.versionCode
                                        availableUpdate.value = null
                                        updateError.value = null
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        // Re-apply immersive mode whenever the player regains focus (dialogs,
        // OTA prompts, or a system bar swipe can otherwise leave bars visible).
        if (hasFocus) {
            configureKioskWindow()
        }
    }

    private fun configureKioskWindow() {
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    private fun handlePairing(serverUrl: String, pairingCode: String) {
        lifecycleScope.launch {
            isPairingLoading.value = true
            pairingError.value = null

            val result = apiClient.claim(serverUrl, pairingCode, BuildConfig.VERSION_NAME)
            isPairingLoading.value = false

            result.onSuccess { resp ->
                keyStoreManager.saveEnrollment(
                    deviceId = resp.deviceId,
                    orgId = resp.orgId,
                    deviceSecret = resp.deviceSecret,
                    recoveryKey = resp.recoveryKey,
                    serverUrl = serverUrl
                )
                isEnrolledState.value = true
                unpairedHandled = false
                pairingError.value = null

                // Start playback and telemetry
                startPlaybackPipeline()

                // Auto-enter kiosk if desired
                if (resp.kioskDesired) {
                    kioskManager.enterKiosk(this@PlayerActivity)
                    isKioskActiveState.value = kioskManager.isKioskActive()
                }
            }.onFailure { err ->
                pairingError.value = err.message ?: "Failed to pair device"
            }
        }
    }

    private fun startPlaybackPipeline() {
        // 1. Load cached manifest immediately for offline instant start
        val cached = localDb.getCachedManifest()
        if (cached != null) {
            try {
                val manifest = json.decodeFromString<ManifestResponse>(cached.second)
                activePlaylist.clear()
                activePlaylist.addAll(playableItems(manifest))
                isPausedState.value = manifest.paused
                updateTickerFromManifest(manifest)
            } catch (e: Exception) {
                // Ignore parse error on stale cache
            }
        } else {
            tickerState.value = loadCachedTicker()
        }

        // 2. Fetch fresh manifest & sync
        syncManifest()
        startIdleContentRetryLoop()

        // 3. Start background telemetry & heartbeat loop
        startHeartbeatLoop()

        // 4. Check for a published APK update and keep checking periodically.
        startUpdateCheckLoop()
        registerNetworkUpdateTrigger()
        scheduleHourlyUpdateWorker()

        // 5. Mark clean run after 10 seconds of stability
        lifecycleScope.launch {
            delay(10000)
            kioskManager.recordCleanRun()
        }
    }

    /**
     * Keeps only manifest entries that can be played from this device. Videos
     * and images must already exist in the local media cache â€” they are never
     * streamed â€” so playback keeps looping with no network. Websites still
     * require a live URL. When a paired screen has no assigned ads the playlist
     * is empty and the neutral Ready / Waiting for Content screen is shown.
     */
    private fun playableItems(manifest: ManifestResponse): List<ManifestItem> =
        manifest.items
            .filter { item ->
                when (item.type) {
                    "video", "image" -> cacheManager.getLocalFile(item.sha256, item.mediaId) != null
                    "website", "instagram" -> !item.url.isNullOrBlank()
                    else -> false
                }
            }
            .sortedBy { it.orderIndex }

    /**
     * Cache file names owned by the current manifest. Used to delete assets
     * that have been removed from the active playlist.
     */
    private fun activeCacheNames(manifest: ManifestResponse): Set<String> =
        manifest.items.mapNotNull { item ->
            if (item.type != "video" && item.type != "image") return@mapNotNull null
            item.sha256?.takeIf { it.isNotBlank() } ?: "asset_${item.mediaId}"
        }.toSet()

    private fun loadCachedTicker(): TickerConfig {
        val raw = keyStoreManager.getTickerConfig() ?: return TickerConfig()
        return try {
            json.decodeFromString<TickerConfig>(raw)
        } catch (_: Exception) {
            TickerConfig()
        }
    }

    private fun updateTickerFromManifest(manifest: ManifestResponse) {
        val ticker = manifest.ticker ?: loadCachedTicker()
        tickerState.value = ticker
        try {
            keyStoreManager.saveTickerConfig(json.encodeToString(ticker))
        } catch (_: Exception) {
            // best effort
        }
    }

    private fun startUpdateCheckLoop() {
        if (updateCheckJob?.isActive == true) return

        updateCheckJob = lifecycleScope.launch(Dispatchers.IO) {
            delay(3_000)
            while (isActive) {
                checkForUpdates(silentIfDeviceOwner = true)
                delay(15 * 60 * 1000L)
            }
        }
    }

    private fun triggerImmediateUpdateCheck() {
        lifecycleScope.launch(Dispatchers.IO) {
            delay(5_000)
            checkForUpdates(silentIfDeviceOwner = true)
        }
    }

    private fun registerNetworkUpdateTrigger() {
        try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    triggerImmediateUpdateCheck()
                }
                override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
                    if (networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                        networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                    ) {
                        // Internet just came back: re-fetch an uncached manifest
                        // immediately so every screen recomputes serverClockOffsetMs
                        // and jumps to the exact shared positionInLoopMs.
                        forceSyncNow("wifi-validated")
                        lifecycleScope.launch(Dispatchers.IO) {
                            telemetryTracker.flush()
                        }
                        triggerImmediateUpdateCheck()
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
            // Best effort; periodic checks and WorkManager still cover updates.
        }
    }

    /**
     * Fetches a fresh, uncached manifest so the clock offset and loop position
     * are recalculated even when the previous ETag still matches. Debounced so
     * a burst of network callbacks cannot stampede the server.
     */
    private fun forceSyncNow(reason: String) {
        val now = SystemClock.elapsedRealtime()
        val last = lastForcedSyncAtMs.get()
        if (now - last < FORCE_SYNC_DEBOUNCE_MS) return
        if (!lastForcedSyncAtMs.compareAndSet(last, now)) return
        lifecycleScope.launch(Dispatchers.IO) {
            try {
                Log.i(TAG, "Instant re-sync triggered ($reason)")
                performManifestSync(force = true)
            } catch (_: Exception) {
                // Offline fallback keeps the cached playlist playing.
            }
        }
    }

    /**
     * v1.3.3 hotfix: a paired screen that is "Ready — Waiting for Content"
     * must not be trapped by a cached 304. Every 10 seconds we force an
     * uncached manifest fetch until at least one playable ad exists.
     */
    private fun startIdleContentRetryLoop() {
        lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                delay(IDLE_CONTENT_RETRY_MS)
                if (!isEnrolledState.value || activePlaylist.isNotEmpty()) continue
                withContext(Dispatchers.Main) {
                    if (manifestStatus.value.isNullOrBlank()) {
                        manifestStatus.value = "Checking for new ads…"
                    }
                }
                try {
                    performManifestSync(force = true)
                } catch (_: Exception) {
                    withContext(Dispatchers.Main) {
                        manifestStatus.value = "Offline — retrying content every 10 seconds"
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (::wifiAutoConnector.isInitialized) {
            wifiAutoConnector.reclaimWifi("app-resume")
        }
    }

    private fun scheduleHourlyUpdateWorker() {
        try {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<UpdateWorker>(60, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(applicationContext).enqueueUniquePeriodicWork(
                UpdateWorker.UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request
            )
        } catch (_: Exception) {
        }
    }

    private suspend fun checkForUpdates(silentIfDeviceOwner: Boolean) {
        try {
            val latest = appUpdateManager.fetchLatest(keyStoreManager.getServerUrl()) ?: return
            // v1.3.3 hotfix: this screen must never prompt to install itself.
            // Equal, older, missing and malformed version codes are all no-ops.
            if (latest.versionCode <= BuildConfig.VERSION_CODE) {
                withContext(Dispatchers.Main) { availableUpdate.value = null }
                return
            }
            val update = appUpdateManager.resolveUpdate(
                latest = latest,
                currentVersionCode = BuildConfig.VERSION_CODE
            ) ?: return

            val deviceOwner = SilentApkInstaller.isDeviceOwner(this)
            if (silentIfDeviceOwner && deviceOwner) {
                if (silentUpdateInProgress.getAndSet(true)) return
                val apkFile = appUpdateManager.download(update) { }
                if (apkFile == null) {
                    silentUpdateInProgress.set(false)
                    return
                }
                val started = SilentApkInstaller.installSilently(this, apkFile)
                if (!started) {
                    silentUpdateInProgress.set(false)
                    // Fallback to prompt path if silent session cannot be started
                    withContext(Dispatchers.Main) {
                        updateError.value = null
                        availableUpdate.value = update
                    }
                }
                return
            }

            if (update.versionCode > dismissedUpdateVersionCode) {
                withContext(Dispatchers.Main) {
                    if (availableUpdate.value == null && !updateDownloading.value) {
                        updateError.value = null
                        availableUpdate.value = update
                    }
                }
            }
        } catch (_: Exception) {
            // Offline or manifest unavailable: retry on the next cycle.
        }
    }

    private fun downloadAndInstallUpdate(update: AvailableUpdate) {
        if (updateDownloading.value) return

        updateDownloading.value = true
        updateProgress.value = 0
        updateError.value = null

        lifecycleScope.launch {
            val apkFile = withContext(Dispatchers.IO) {
                appUpdateManager.download(update) { percent ->
                    runOnUiThread { updateProgress.value = percent }
                }
            }

            updateDownloading.value = false

            if (apkFile == null) {
                updateError.value =
                    "The update download failed. Check the network connection and try again."
                return@launch
            }

            val installerOpened = if (SilentApkInstaller.isDeviceOwner(this@PlayerActivity)) {
                SilentApkInstaller.installSilently(this@PlayerActivity, apkFile) ||
                    ApkInstaller.install(this@PlayerActivity, apkFile)
            } else {
                ApkInstaller.install(this@PlayerActivity, apkFile)
            }
            if (installerOpened) {
                updateProgress.value = 0
                availableUpdate.value = null
            } else {
                updateError.value =
                    "Could not open the Android package installer. Allow installs from this app and retry."
            }
        }
    }

    private fun installCrashWatchdog() {
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            try {
                kioskManager.recordAppStart()
                val restartIntent = Intent(applicationContext, PlayerActivity::class.java).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP or
                            Intent.FLAG_ACTIVITY_CLEAR_TASK
                    )
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
                val pending = PendingIntent.getActivity(
                    applicationContext,
                    9001,
                    restartIntent,
                    flags
                )
                val alarm = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                val triggerAt = System.currentTimeMillis() + 2000L
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
                } else {
                    @Suppress("DEPRECATION")
                    alarm.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pending)
                }
            } catch (_: Exception) {
            } finally {
                previous?.uncaughtException(thread, throwable) ?: run {
                    android.os.Process.killProcess(android.os.Process.myPid())
                }
            }
        }
    }

    private fun handleUnpaired() {
        if (unpairedHandled) return
        unpairedHandled = true

        lifecycleScope.launch(Dispatchers.Main) {
            keyStoreManager.clearCredentials()
            localDb.clearCachedManifest()
            activePlaylist.clear()
            currentItemIndex.intValue = 0
            currentItemStartOffsetMs.value = 0L
            syncGroupId = null
            playlistStartedAtMs = 0L
            isPausedState.value = true
            availableUpdate.value = null
            updateDownloading.value = false
            updateProgress.value = 0
            updateError.value = null

            if (kioskManager.isKioskActive()) {
                kioskManager.exitKiosk(this@PlayerActivity)
            }
            isKioskActiveState.value = kioskManager.isKioskActive()

            pairingError.value =
                "This screen was unpaired from the client portal. Enter a new pairing code to reconnect."
            isEnrolledState.value = false
        }
    }

    private fun totalLoopMs(items: List<ManifestItem>): Long =
        items.sumOf { max(1000L, it.durationMs.toLong()) }

    /** All synced media must already be cached so alignment never waits on the network. */
    private fun canSyncPlaylist(items: List<ManifestItem>): Boolean =
        items.isNotEmpty() && items.all { item ->
            when (item.type) {
                "video", "image" -> cacheManager.getLocalFile(item.sha256, item.mediaId) != null
                "website", "instagram" -> !item.url.isNullOrBlank()
                else -> false
            }
        }

    /**
     * Maps the shared server clock onto the loop timeline and returns which item
     * should be playing and how far into it. Returns null when this screen is not
     * part of a synced group or the media is not ready.
     */
    private fun computeAlignedPlayback(items: List<ManifestItem>): AlignedPlayback? {
        if (items.isEmpty()) return null
        if (syncGroupId == null || playlistStartedAtMs <= 0L) return null
        if (!canSyncPlaylist(items)) return null

        val total = totalLoopMs(items)
        if (total <= 0L) return null

        val nowServerMs = SystemClock.elapsedRealtime() + serverClockOffsetMs
        val elapsed = nowServerMs - playlistStartedAtMs
        val positionInLoopMs = ((elapsed % total) + total) % total

        var cursor = 0L
        for ((index, item) in items.withIndex()) {
            val slot = max(1000L, item.durationMs.toLong())
            if (positionInLoopMs < cursor + slot || index == items.lastIndex) {
                return AlignedPlayback(
                    index = index,
                    offsetWithinItemMs = (positionInLoopMs - cursor).coerceAtLeast(0L),
                    positionInLoopMs = positionInLoopMs
                )
            }
            cursor += slot
        }
        return AlignedPlayback(0, 0L, positionInLoopMs)
    }

    private fun applySyncAlignment(manifest: ManifestResponse, playable: List<ManifestItem>) {
        val serverNow = manifest.serverNowMs
        if (serverNow != null && serverNow > 0L) {
            serverClockOffsetMs = serverNow - SystemClock.elapsedRealtime()
        }
        syncGroupId = manifest.syncGroupId
        playlistStartedAtMs = manifest.playlistStartedAtMs ?: 0L

        val aligned = computeAlignedPlayback(playable)
        if (aligned != null) {
            currentItemIndex.intValue = aligned.index
            currentItemStartOffsetMs.value = aligned.offsetWithinItemMs
        } else {
            currentItemIndex.intValue = 0
            currentItemStartOffsetMs.value = 0L
        }
    }

    private fun syncManifest(force: Boolean = false) {
        lifecycleScope.launch(Dispatchers.IO) {
            try {
                performManifestSync(force)
            } catch (e: DeviceUnpairedException) {
                handleUnpaired()
            } catch (_: Exception) {
                // Offline fallback: keep playing from the local cache.
            }
        }
    }

    private suspend fun performManifestSync(force: Boolean) {
        manifestSyncMutex.withLock {
            val serverUrl = keyStoreManager.getServerUrl()
            val deviceId = keyStoreManager.getDeviceId() ?: return@withLock
            val secret = keyStoreManager.getDeviceSecret() ?: return@withLock
            // A forced sync always bypasses the cached ETag so the response
            // carries a fresh server_now_ms. After a process start or reboot
            // the offset is likewise re-fetched before it is trusted.
            val lastEtag =
                if (force || serverClockOffsetMs == 0L) null
                else localDb.getCachedManifest()?.first

            // Sync PIN policy
            val pinPolicyRes = apiClient.fetchPinPolicy(serverUrl, deviceId, secret)
            pinPolicyRes.onSuccess { policy ->
                pinVerifier.savePolicy(policy.saltHex, policy.pinHashHex, policy.maxAttempts)
            }

            // Sync Manifest
            when (val res = apiClient.fetchManifest(serverUrl, deviceId, secret, lastEtag)) {
                is DeviceApiClient.ManifestResult.Success -> {
                    val manifest = res.manifest
                    val etag = res.etag
                    localDb.saveCachedManifest(etag, json.encodeToString(manifest))

                    // Download every active video/image into the local cache.
                    // Downloads are atomic (tmp -> final) and hash-verified, so
                    // a half-written file is never considered playable.
                    val activeNames = activeCacheNames(manifest)
                    var failedDownloads = 0
                    manifest.items.forEach { item ->
                        val url = item.url
                        if (!url.isNullOrBlank() && (item.type == "video" || item.type == "image")) {
                            if (cacheManager.downloadAsset(url, item.sha256, item.mediaId) == null) {
                                failedDownloads++
                            }
                        }
                    }

                    // Remove files that are no longer in the active playlist,
                    // then keep the remaining cache under its size quota.
                    cacheManager.pruneStale(activeNames)
                    cacheManager.evictLru(activeNames)

                    val playable = playableItems(manifest)

                    withContext(Dispatchers.Main) {
                        activePlaylist.clear()
                        activePlaylist.addAll(playable)
                        applySyncAlignment(manifest, playable)
                        isPausedState.value = manifest.paused
                        updateTickerFromManifest(manifest)
                        manifestStatus.value = when {
                            manifest.items.isEmpty() -> "Server reports no ads assigned yet"
                            playable.isEmpty() && failedDownloads > 0 ->
                                "$failedDownloads ad(s) failed to download or decode — retrying every 10 seconds"
                            playable.isEmpty() -> "Decoding media — retrying every 10 seconds"
                            else -> null
                        }

                        // Respect remote kiosk lock state from the client portal.
                        if (manifest.kioskDesired) {
                            if (!kioskManager.isKioskActive()) {
                                kioskManager.enterKiosk(this@PlayerActivity)
                            }
                        } else if (kioskManager.isKioskActive()) {
                            kioskManager.exitKiosk(this@PlayerActivity)
                        }
                        isKioskActiveState.value = kioskManager.isKioskActive()
                    }
                }
                is DeviceApiClient.ManifestResult.NotModified -> {
                    // Cache is fresh, nothing to change. A forced sync uses no ETag,
                    // so this only happens for ordinary periodic checks.
                }
                is DeviceApiClient.ManifestResult.Error -> {
                    if (res.exception is DeviceUnpairedException) {
                        handleUnpaired()
                        return@withLock
                    }
                    // Offline fallback: continue playing from local cache.
                    if (activePlaylist.isEmpty()) {
                        withContext(Dispatchers.Main) {
                            manifestStatus.value = "Offline — retrying content every 10 seconds"
                        }
                    }
                }
            }
        }
    }

    private fun startHeartbeatLoop() {
        lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                try {
                    val serverUrl = keyStoreManager.getServerUrl()
                    val deviceId = keyStoreManager.getDeviceId() ?: break
                    val secret = keyStoreManager.getDeviceSecret() ?: break

                    // 1. Send Heartbeat with truthful kiosk state
                    val stat = StatFs(Environment.getDataDirectory().path)
                    val freeBytes = stat.availableBlocksLong * stat.blockSizeLong

                    val currentItemTitle = activePlaylist.getOrNull(currentItemIndex.intValue)?.title

                    val heartbeatReq = HeartbeatRequest(
                        appVersion = BuildConfig.VERSION_NAME,
                        kioskCapability = kioskManager.detectCapability().apiValue,
                        kioskActive = kioskManager.isKioskActive(),
                        currentItem = currentItemTitle,
                        storageFreeBytes = freeBytes
                    )

                    val hbResult = apiClient.heartbeat(serverUrl, deviceId, secret, heartbeatReq)
                    if (hbResult.exceptionOrNull() is DeviceUnpairedException) {
                        handleUnpaired()
                        return@launch
                    }
                    val hb = hbResult.getOrNull()
                    if (hb != null) {
                        withContext(Dispatchers.Main) {
                            isPausedState.value = hb.paused

                            // Honor the server's persisted desired kiosk state.
                            // The API always returns a boolean (never null), so
                            // a missing field can no longer kick the device out
                            // of kiosk mode.
                            if (hb.kioskDesired) {
                                if (!kioskManager.isKioskActive()) {
                                    kioskManager.enterKiosk(this@PlayerActivity)
                                }
                            } else if (kioskManager.isKioskActive()) {
                                kioskManager.exitKiosk(this@PlayerActivity)
                            }
                            isKioskActiveState.value = kioskManager.isKioskActive()
                        }

                        if (hb.commandsPending) {
                            processPendingCommands(serverUrl, deviceId, secret)
                        }
                    }

                    // 2. Flush pending events & playback logs
                    flushTelemetry(serverUrl, deviceId, secret)
                } catch (e: Exception) {
                    if (e is DeviceUnpairedException) {
                        handleUnpaired()
                        break
                    }
                    // Backoff on network error
                }
                delay(60000) // 60 seconds
            }
        }
    }

    private suspend fun processPendingCommands(serverUrl: String, deviceId: String, secret: String) {
        val cmdsResult = apiClient.fetchCommands(serverUrl, deviceId, secret)
        if (cmdsResult.exceptionOrNull() is DeviceUnpairedException) {
            throw DeviceUnpairedException("Commands rejected this device credential")
        }
        cmdsResult.onSuccess { commands ->
            for (cmd in commands) {
                var succeeded = true
                var msg: String? = null

                // Older portal versions queued "start"; canonicalize it.
                val commandType = if (cmd.type == "start") "play" else cmd.type

                when (commandType) {
                    "sync_now" -> syncManifest(force = true)
                    "clear_cache" -> {
                        cacheManager.clearAll()
                        MediaCacheManager.clear()
                        syncManifest()
                    }
                    "play" -> {
                        withContext(Dispatchers.Main) {
                            isPausedState.value = false
                            if (!kioskManager.isKioskActive()) {
                                kioskManager.enterKiosk(this@PlayerActivity)
                            }
                            isKioskActiveState.value = kioskManager.isKioskActive()
                        }
                    }
                    "resume" -> {
                        withContext(Dispatchers.Main) {
                            isPausedState.value = false
                        }
                    }
                    "pause" -> {
                        withContext(Dispatchers.Main) {
                            isPausedState.value = true
                        }
                    }
                    "stop" -> {
                        withContext(Dispatchers.Main) {
                            isPausedState.value = true
                            kioskManager.exitKiosk(this@PlayerActivity)
                            isKioskActiveState.value = kioskManager.isKioskActive()
                        }
                    }
                    "enter_kiosk" -> {
                        withContext(Dispatchers.Main) {
                            kioskManager.enterKiosk(this@PlayerActivity)
                            isKioskActiveState.value = kioskManager.isKioskActive()
                        }
                    }
                    "exit_kiosk" -> {
                        withContext(Dispatchers.Main) {
                            kioskManager.exitKiosk(this@PlayerActivity)
                            isKioskActiveState.value = kioskManager.isKioskActive()
                        }
                    }
                    "reboot" -> {
                        // Attempt reboot if device owner; otherwise report the
                        // capability limitation honestly.
                        msg = "Reboot requires device owner privileges"
                    }
                    else -> {
                        succeeded = false
                        msg = "Unknown command type: ${cmd.type}"
                    }
                }

                apiClient.ackCommand(serverUrl, deviceId, secret, cmd.id, if (succeeded) "succeeded" else "failed", msg)
            }
        }
    }

    private suspend fun flushTelemetry(serverUrl: String, deviceId: String, secret: String) {
        val events = localDb.getPendingEvents(25)
        val logs = localDb.getPendingPlaybackLogs(25)

        if (events.isEmpty() && logs.isEmpty()) return

        val batch = EventsBatchRequest(events = events, playbackLogs = logs)
        val res = apiClient.sendEventsBatch(serverUrl, deviceId, secret, batch)
        if (res.exceptionOrNull() is DeviceUnpairedException) {
            throw DeviceUnpairedException("Events rejected this device credential")
        }
        if (res.isSuccess) {
            localDb.removeEvents(events.map { it.idempotencyKey })
            localDb.removePlaybackLogs(logs.map { it.idempotencyKey })
        }
    }

    private fun advanceNextItem() {
        if (activePlaylist.isEmpty()) return

        val prevItem = activePlaylist.getOrNull(currentItemIndex.intValue)
        if (prevItem != null) {
            // Record playback log
            localDb.enqueuePlaybackLog(
                mediaId = prevItem.mediaId,
                campaignId = null,
                playlistId = null,
                startedAt = nowIso8601(),
                durationMs = prevItem.durationMs,
                completed = true
            )
        }

        // Synced groups re-derive their position from the shared server clock at
        // every transition. Correct only when the index moved or drift exceeds
        // 400ms so small timing jitter does not cause visible re-seeks.
        val aligned = computeAlignedPlayback(activePlaylist)
        if (aligned != null) {
            val indexChanged = aligned.index != currentItemIndex.intValue
            val drift = aligned.offsetWithinItemMs - currentItemStartOffsetMs.value
            if (indexChanged || abs(drift) > SYNC_DRIFT_TOLERANCE_MS) {
                currentItemIndex.intValue = aligned.index
                currentItemStartOffsetMs.value = aligned.offsetWithinItemMs
                return
            }
        }

        currentItemIndex.intValue = (currentItemIndex.intValue + 1) % activePlaylist.size
        currentItemStartOffsetMs.value = 0L
    }

    private fun onAdminCornerTapped() {
        val now = System.currentTimeMillis()
        topLeftTapTimes.add(now)
        topLeftTapTimes.removeAll { now - it > 3000 }

        if (topLeftTapTimes.size >= 5) {
            topLeftTapTimes.clear()
            showPinDialog.value = true
            pinError.value = null
        }
    }

    private fun handlePinSubmit(pin: String) {
        if (pinVerifier.verifyPin(pin)) {
            showPinDialog.value = false
            pinError.value = null
            kioskManager.exitKiosk(this)
            isKioskActiveState.value = kioskManager.isKioskActive()
        } else {
            pinError.value = "Invalid PIN"
        }
    }

    private fun handleRecoverySubmit(code: String) {
        val recoveryKey = keyStoreManager.getRecoveryKey()
        if (recoveryKey.isNullOrBlank()) {
            pinError.value = "No recovery key available"
            return
        }

        if (recoveryVerifier.verifyAndAdvance(recoveryKey, code)) {
            showPinDialog.value = false
            pinError.value = null
            kioskManager.exitKiosk(this)
            isKioskActiveState.value = kioskManager.isKioskActive()
            localDb.enqueueEvent("emergency_recovery_used")
        } else {
            pinError.value = "Invalid Emergency Code"
        }
    }

    @Composable
    private fun BoxScope.CornerTapTarget(alignment: Alignment, enableExitGesture: Boolean = false) {
        Box(
            modifier = Modifier
                .align(alignment)
                .size(72.dp)
                .background(Color.Transparent)
        ) {
            Button(
                onClick = { if (enableExitGesture) onAdminCornerTapped() },
                colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
                modifier = Modifier.fillMaxSize()
            ) {}
        }
    }

    override fun onDestroy() {
        try {
            if (::wifiAutoConnector.isInitialized) {
                wifiAutoConnector.stopWatchdog()
            }
            if (::telemetryTracker.isInitialized) {
                telemetryTracker.stop()
            }
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            networkCallback?.let { cm.unregisterNetworkCallback(it) }
        } catch (_: Exception) {
        } finally {
            networkCallback = null
            super.onDestroy()
        }
    }
}

@OptIn(UnstableApi::class)
@Composable
fun PlayerItemView(
    item: ManifestItem,
    cacheManager: AssetCacheManager,
    telemetryTracker: PlaybackTelemetryTracker,
    isPaused: Boolean,
    startOffsetMs: Long = 0L,
    onItemFinished: () -> Unit
) {
    val context = LocalContext.current
    val offsetMs = startOffsetMs.coerceAtLeast(0L)
    val remainingSlotMs = max(1000L, item.durationMs.toLong() - offsetMs)
    val coroutineScope = rememberCoroutineScope()
    val impressionSession = remember(item.id, offsetMs) { telemetryTracker.beginImpression(item) }
    val impressionCompleted = remember(impressionSession) { AtomicBoolean(false) }

    fun finishImpression() {
        if (!impressionCompleted.compareAndSet(false, true)) return
        coroutineScope.launch(Dispatchers.IO) {
            telemetryTracker.completeImpression(
                session = impressionSession,
                item = item,
                durationMs = remainingSlotMs,
                deviceOnlineDuringPlay = telemetryTracker.isDeviceOnline()
            )
        }
        onItemFinished()
    }

    when (item.type) {
        "video" -> {
            val cachedFile = cacheManager.getLocalFile(item.sha256, item.mediaId)

            if (cachedFile == null) {
                // Not cached yet: never stream. Skip so the playlist stays
                // healthy while the offline sync finishes downloading it.
                LaunchedEffect(item.id) {
                    delay(500)
                    finishImpression()
                }
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color.Black)
                )
            } else {
                val videoUri = android.net.Uri.fromFile(cachedFile)

                // Software/naive decoder fallback keeps unusual signage codecs
                // (e.g. MJPEG or HEVC on cheap boards) rendering instead of
                // failing to a black picture.
                val renderersFactory = remember {
                    DefaultRenderersFactory(context).setEnableDecoderFallback(true)
                }

                val exoPlayer = remember(item.id, cachedFile.absolutePath) {
                    ExoPlayer.Builder(context, renderersFactory).build().apply {
                        // Assign a slot length via duration_ms and loop the
                        // local media within that slot so short clips fill the
                        // full ad time even when the network is down.
                        repeatMode = Player.REPEAT_MODE_ONE
                        playWhenReady = !isPaused
                        setMediaItem(MediaItem.fromUri(videoUri))
                        prepare()
                    }
                }

                LaunchedEffect(exoPlayer, isPaused, offsetMs) {
                    exoPlayer.playWhenReady = !isPaused
                    // Join the shared timeline: seek into the clip when aligned,
                    // but leave small drift alone to avoid stutter.
                    if (offsetMs > 0L && abs(exoPlayer.currentPosition - offsetMs) > SYNC_DRIFT_TOLERANCE_MS) {
                        exoPlayer.seekTo(offsetMs)
                    }
                }

                // Exact actual play time: only count frames that really rendered.
                // Buffering/stalls (STATE_BUFFERING, !playWhenReady, !isPlaying)
                // are deliberately excluded.
                LaunchedEffect(exoPlayer, impressionSession, isPaused) {
                    var last = SystemClock.elapsedRealtime()
                    while (isActive) {
                        delay(200)
                        val now = SystemClock.elapsedRealtime()
                        val rendering =
                            !isPaused &&
                                exoPlayer.playWhenReady &&
                                exoPlayer.playbackState == Player.STATE_READY &&
                                exoPlayer.isPlaying
                        if (rendering) {
                            telemetryTracker.addActiveTime(impressionSession, now - last)
                        }
                        last = now
                    }
                }

                LaunchedEffect(item.id, isPaused, offsetMs) {
                    if (!isPaused) {
                        delay(remainingSlotMs)
                        finishImpression()
                    }
                }

                DisposableEffect(exoPlayer) {
                    onDispose {
                        exoPlayer.release()
                    }
                }

                AndroidView(
                    factory = { ctx ->
                        // Inflate the TextureView-backed PlayerView. The default
                        // SurfaceView path renders a black picture (with audio)
                        // on some commercial signage boards because the surface
                        // is not composited with the Compose hierarchy.
                        (LayoutInflater.from(ctx)
                            .inflate(R.layout.view_texture_player, null) as PlayerView).apply {
                            player = exoPlayer
                            useController = false
                            setShutterBackgroundColor(android.graphics.Color.TRANSPARENT)
                            resizeMode =
                                if (item.fitMode == "cover") {
                                    AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                                } else {
                                    AspectRatioFrameLayout.RESIZE_MODE_FIT
                                }
                        }
                    },
                    update = { view ->
                        view.player = exoPlayer
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        "image" -> {
            val cachedFile = cacheManager.getLocalFile(item.sha256, item.mediaId)

            if (cachedFile == null) {
                LaunchedEffect(item.id) {
                    delay(500)
                    finishImpression()
                }
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color.Black)
                )
            } else {
                // Images count real foreground display milliseconds.
                LaunchedEffect(impressionSession, isPaused) {
                    var last = SystemClock.elapsedRealtime()
                    while (isActive) {
                        delay(200)
                        val now = SystemClock.elapsedRealtime()
                        if (!isPaused) {
                            telemetryTracker.addActiveTime(impressionSession, now - last)
                        }
                        last = now
                    }
                }

                LaunchedEffect(item.id, isPaused, offsetMs) {
                    if (!isPaused) {
                        delay(remainingSlotMs)
                        finishImpression()
                    }
                }

                AsyncImage(
                    model = cachedFile,
                    contentDescription = item.title,
                    contentScale = if (item.fitMode == "cover") ContentScale.Crop else ContentScale.Fit,
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        "website", "instagram" -> {
            val targetUrl = item.url ?: "about:blank"

            LaunchedEffect(impressionSession, isPaused) {
                var last = SystemClock.elapsedRealtime()
                while (isActive) {
                    delay(200)
                    val now = SystemClock.elapsedRealtime()
                    if (!isPaused) {
                        telemetryTracker.addActiveTime(impressionSession, now - last)
                    }
                    last = now
                }
            }

            LaunchedEffect(item.id, isPaused, offsetMs) {
                if (!isPaused) {
                    delay(remainingSlotMs)
                    finishImpression()
                }
            }

            AndroidView(
                factory = { ctx ->
                    WebView(ctx).apply {
                        @SuppressLint("SetJavaScriptEnabled")
                        settings.javaScriptEnabled = true
                        settings.allowFileAccess = false
                        settings.allowContentAccess = false
                        settings.setGeolocationEnabled(false)

                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                                // Keep inside WebView, block malicious schemes
                                val urlStr = request?.url?.toString() ?: ""
                                return !urlStr.startsWith("https://") && !urlStr.startsWith("http://")
                            }
                        }
                        loadUrl(targetUrl)
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        }

        else -> {
            // Unknown/placeholder items are never rendered as ads. Skip them so
            // the playlist advances to the next real item.
            LaunchedEffect(item.id) {
                delay(500)
                finishImpression()
            }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black)
            )
        }
    }
}

@Composable
fun UpdateAvailableDialog(
    update: AvailableUpdate,
    isDownloading: Boolean,
    progress: Int,
    errorMessage: String?,
    onUpdateNow: () -> Unit,
    onLater: () -> Unit
) {
    AlertDialog(
        onDismissRequest = {
            if (!isDownloading) onLater()
        },
        containerColor = Color(0xFF0B1020),
        titleContentColor = Color.White,
        textContentColor = Color(0xFFE2E8F0),
        title = {
            Text(
                text = "New Update Available (v${update.versionName})",
                fontWeight = FontWeight.Black,
                fontSize = 20.sp,
                color = Color.White
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Install the latest AdScreen Player to keep this screen synced and secure.",
                    fontSize = 13.sp,
                    color = Color(0xFFCBD5E1)
                )

                if (isDownloading) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(10.dp)
                            .background(Color(0xFF1E293B)),
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(progress.coerceIn(0, 100) / 100f)
                                .fillMaxHeight()
                                .background(Color(0xFFFDE047))
                        )
                    }
                    Text(
                        text = "Downloading updateâ€¦ $progress%",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFFFDE047)
                    )
                }

                if (!errorMessage.isNullOrBlank()) {
                    Text(
                        text = errorMessage,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFFFCA5A5)
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = onUpdateNow,
                enabled = !isDownloading,
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color(0xFFD60002),
                    contentColor = Color.White,
                    disabledContainerColor = Color(0xFF7F1D1D),
                    disabledContentColor = Color(0xFFFCA5A5)
                )
            ) {
                Text(
                    text = if (isDownloading) "Downloadingâ€¦" else "Update Now",
                    fontWeight = FontWeight.Bold
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onLater, enabled = !isDownloading) {
                Text(
                    text = "Later",
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFFFDE047)
                )
            }
        }
    )
}

@Composable
fun ReadyWaitingScreen(status: String? = null) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = BuildConfig.APP_NAME,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = Color(0xFF64748B),
            letterSpacing = 2.sp
        )
        Text(
            text = "Ready",
            fontSize = 32.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White,
            modifier = Modifier.padding(top = 16.dp)
        )
        Text(
            text = "Waiting for Content",
            fontSize = 18.sp,
            fontWeight = FontWeight.Medium,
            color = Color(0xFF818CF8),
            modifier = Modifier.padding(top = 4.dp)
        )
        Text(
            text = "No ads are assigned to this screen yet.",
            fontSize = 13.sp,
            color = Color(0xFF94A3B8),
            modifier = Modifier.padding(top = 16.dp)
        )
        Text(
            text = "Assign a campaign or playlist from the Client Portal to start playback.",
            fontSize = 12.sp,
            color = Color(0xFF64748B),
            modifier = Modifier.padding(top = 4.dp)
        )
        if (!status.isNullOrBlank()) {
            Text(
                text = status,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFFFCA5A5),
                modifier = Modifier.padding(top = 20.dp)
            )
        }
    }
}

@Composable
fun TickerBar(config: TickerConfig, modifier: Modifier = Modifier) {
    val bg = remember(config.bgColor) { parseHexColorSafe(config.bgColor, Color(0xFF0F172A)) }
    val fg = remember(config.textColor) { parseHexColorSafe(config.textColor, Color.White) }
    val speedPxPerSec = when (config.speed) {
        "slow" -> 45f
        "fast" -> 140f
        else -> 85f
    }
    val density = LocalDensity.current
    val screenWidthPx = with(density) { LocalConfiguration.current.screenWidthDp.dp.toPx() }
    val scrollState = rememberScrollState()
    val spacerPx = screenWidthPx.toInt().coerceAtLeast(200)
    val spacerDp = with(density) { spacerPx.toDp() }

    LaunchedEffect(config.text, config.speed, config.enabled) {
        scrollState.scrollTo(0)
        if (!config.enabled || config.text.trim().isEmpty()) return@LaunchedEffect
        while (isActive) {
            delay(16L)
            val max = scrollState.maxValue
            if (max <= 0) continue
            val delta = speedPxPerSec / 60f
            val next = scrollState.value + delta.toInt().coerceAtLeast(1)
            if (next >= max) {
                scrollState.scrollTo(0)
            } else {
                scrollState.scrollTo(next)
            }
        }
    }

    Box(
        modifier = modifier
            .background(bg)
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.CenterStart
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .horizontalScroll(scrollState, enabled = false),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = config.text,
                color = fg,
                fontSize = 20.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Visible
            )
            Box(modifier = Modifier.width(spacerDp))
            Text(
                text = config.text,
                color = fg,
                fontSize = 20.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Visible
            )
            Box(modifier = Modifier.width(spacerDp))
        }
    }
}

private fun parseHexColorSafe(value: String, fallback: Color): Color {
    return try {
        val v = value.trim().removePrefix("#")
        val argb = when (v.length) {
            3 -> {
                val r = v[0].toString().repeat(2)
                val g = v[1].toString().repeat(2)
                val b = v[2].toString().repeat(2)
                (0xFF000000 or r.toLong(16).shl(16) or g.toLong(16).shl(8) or b.toLong(16)).toInt()
            }
            6 -> (0xFF000000 or v.toLong(16)).toInt()
            8 -> v.toLong(16).toInt()
            else -> return fallback
        }
        Color(argb)
    } catch (_: Exception) {
        fallback
    }
}

