package com.adscreen.player.player

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.PendingIntent
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.content.pm.ActivityInfo
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.PowerManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.MotionEvent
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
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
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
import com.adscreen.player.core.network.ConnectivityMonitor
import com.adscreen.player.core.network.ConnectivityStateStore
import com.adscreen.player.core.network.HeartbeatContext
import com.adscreen.player.core.update.ApkInstaller
import com.adscreen.player.core.update.AppUpdateManager
import com.adscreen.player.core.update.AvailableUpdate
import com.adscreen.player.core.update.SilentApkInstaller
import com.adscreen.player.core.update.UpdateWorker
import com.adscreen.player.core.util.nowIso8601
import com.adscreen.player.data.api.DeviceApiClient
import com.adscreen.player.data.api.DeviceUnpairedException
import com.adscreen.player.data.api.PinVerificationException
import com.adscreen.player.data.cache.AssetCacheManager
import com.adscreen.player.data.cache.MediaCacheManager
import com.adscreen.player.data.db.LocalDatabase
import com.adscreen.player.data.model.EventsBatchRequest
import com.adscreen.player.data.model.HeartbeatRequest
import com.adscreen.player.data.model.HeartbeatResponse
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
import com.adscreen.player.core.network.WifiAutoConnector
import com.adscreen.player.core.snapshot.ScreenSnapshotter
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
import java.util.Locale
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.max

private const val SYNC_DRIFT_TOLERANCE_MS = 1200L
private const val DIAGNOSTIC_GESTURE_WINDOW_MS = 2_500L
private const val DIAGNOSTIC_GESTURE_COUNT = 5
private const val FORCE_SYNC_DEBOUNCE_MS = 2_000L
/** v1.3.4: while idle, bypass cached ETags every 10s until media is playable. */
private const val IDLE_CONTENT_RETRY_MS = 10_000L
private const val DOWNLOAD_RETRY_DELAY_MS = 5_000L
private const val ANDROID_MEDIA_CACHE_LIMIT_BYTES = 500L * 1024L * 1024L
private const val TAG = "PlayerActivity"

// TODO(RE-ENABLE-OTA): Uncomment after multi-version APK testing is complete.
// OTA classes, helpers and imports are intentionally retained; only active
// execution/scheduling call sites are commented out with OTA_DISABLED_FOR_VERSION_TESTING.
private val SILENT_SYNC_BACKOFF_MS = longArrayOf(10_000L, 20_000L, 30_000L)
private const val SNAPSHOT_INTERVAL_MS = 15L * 60L * 1000L
private const val FREEZE_WATCHDOG_SAMPLE_MS = 10_000L
private const val FREEZE_PROGRESS_MS = 500L
private const val FREEZE_STALL_MS = 15_000L

private fun calculateInSampleSize(
    options: BitmapFactory.Options,
    requestedWidth: Int,
    requestedHeight: Int
): Int {
    val height = options.outHeight
    val width = options.outWidth
    var inSampleSize = 1
    if (height > requestedHeight || width > requestedWidth) {
        val halfHeight = height / 2
        val halfWidth = width / 2
        while (
            halfHeight / inSampleSize >= requestedHeight &&
            halfWidth / inSampleSize >= requestedWidth
        ) {
            inSampleSize *= 2
        }
    }
    return inSampleSize.coerceAtLeast(1)
}

private fun decodeSampledBitmap(path: String, requestedWidth: Int, requestedHeight: Int): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

    return BitmapFactory.decodeFile(
        path,
        BitmapFactory.Options().apply {
            inSampleSize = calculateInSampleSize(bounds, requestedWidth, requestedHeight)
            // RGB_565 halves bitmap memory versus ARGB_8888 on low-RAM boards.
            inPreferredConfig = Bitmap.Config.RGB_565
        }
    )
}

/**
 * Live media-transfer snapshot rendered by the high-contrast status card.
 * Byte counts are absolute so the UI can print "8.4 MB / 12.3 MB".
 */
data class MediaTransferStatus(
    val active: Boolean,
    val fileIndex: Int,
    val totalFiles: Int,
    val fileName: String,
    val percent: Int,
    val downloadedBytes: Long,
    val totalBytes: Long,
    val statusMessage: String? = null,
    val errorMessage: String? = null,
    val warningMessage: String? = null
)

@OptIn(UnstableApi::class)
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
    private lateinit var connectivityStateStore: ConnectivityStateStore
    private lateinit var connectivityMonitor: ConnectivityMonitor
    private lateinit var usbManager: com.adscreen.player.core.usb.UsbPlaylistManager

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
    private val remoteMutedState = mutableStateOf(true)
    /** Set by the composable frame loop; powers truthful live_state heartbeats. */
    @Volatile
    private var contentRendering = false
    @Volatile
    private var savedMusicVolume: Int? = null
    /** Visible on the idle "Ready — Waiting for Content" screen. */
    private val manifestStatus = mutableStateOf<String?>(null)
    private val lastSyncDiagnostic = mutableStateOf("Sync: checking manifest...")

    // v1.3.4+ media transfer status + verified emergency-recovery panel
    private val transferStatus = mutableStateOf<MediaTransferStatus?>(null)
    private val playlistWarningState = mutableStateOf<String?>(null)
    private val technicianPanelVisible = mutableStateOf(false)
    private val technicianMessage = mutableStateOf<String?>(null)
    private val technicianBusy = mutableStateOf(false)
    @Volatile
    private var technicianOverride = false
    private var downloadRetryJob: Job? = null
    private var idleRetryJob: Job? = null
    private var heartbeatJob: Job? = null

    // Sync alignment state (v1.2.2)
    private var serverClockOffsetMs: Long = 0L
    private var syncGroupId: String? = null
    /** Legacy epoch kept only for servers that predate sync_epoch_ms. */
    private var playlistStartedAtMs: Long = 0L
    /** Canonical shared-loop epoch preferred by v1.6.0 servers. */
    private var syncEpochMs: Long = 0L
    private var lastAlignmentKey: String = ""
    private var syncDriftJob: Job? = null
    private val currentItemStartOffsetMs = mutableStateOf(0L) // seek/slot offset for active item when aligned

    private data class AlignedPlayback(
        val index: Int,
        val offsetWithinItemMs: Long,
        val positionInLoopMs: Long
    )

    // PIN modal
    private val showPinDialog = mutableStateOf(false)
    private val pinError = mutableStateOf<String?>(null)

    // Hidden diagnostics: 5 taps or 5 hardware-key presses within 2.5 seconds,
    // handled at Activity level so Compose overlays cannot double-count them.
    private val diagnosticOverlayVisible = mutableStateOf(false)
    private val diagnosticSnapshot = mutableStateOf("")
    private val diagnosticGestureTimes = mutableListOf<Long>()
    private var diagnosticHideJob: Job? = null

    // v1.6.2 USB Pendrive Mode
    private val usbSettingsState = mutableStateOf(com.adscreen.player.core.usb.UsbPlaylistManager.UsbSettings())
    private val usbCopyProgressState = mutableStateOf(com.adscreen.player.core.usb.UsbPlaylistManager.CopyProgress())
    private val usbHasPlaylistState = mutableStateOf(false)
    private val usbSafLauncher = registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            lifecycleScope.launch(Dispatchers.IO) {
                val ok = usbManager.importFromTreeUri(uri) { progress ->
                    usbCopyProgressState.value = progress
                }
                usbHasPlaylistState.value = usbManager.hasUsbPlaylist()
                if (ok) {
                    withContext(Dispatchers.Main) {
                        usbSettingsState.value = usbManager.setPlaybackSource(
                            com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB
                        )
                        applyUsbModeToPlayer()
                    }
                }
            }
        }
    }
    private val usbStoragePermissionLauncher = registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            lifecycleScope.launch(Dispatchers.IO) { scanUsbForImport("storage-permission-granted") }
        }
    }
    private var usbRootsContentObserver: android.database.ContentObserver? = null

    // OTA update dialog
    private val availableUpdate = mutableStateOf<AvailableUpdate?>(null)
    private val updateDownloading = mutableStateOf(false)
    private val updateProgress = mutableStateOf(0)
    private val updateError = mutableStateOf<String?>(null)
    private var dismissedUpdateVersionCode = 0
    private var unpairedHandled = false
    private var updateCheckJob: Job? = null
    private val silentUpdateInProgress = AtomicBoolean(false)
    private lateinit var wifiAutoConnector: WifiAutoConnector
    private val manifestSyncMutex = Mutex()
    private val lastForcedSyncAtMs = java.util.concurrent.atomic.AtomicLong(0L)

    // Android 7-10 showroom reliability state.
    private lateinit var sharedExoPlayer: ExoPlayer
    private var wifiLock: WifiManager.WifiLock? = null
    private var waitingWakeLock: PowerManager.WakeLock? = null
    private var silentRetryJob: Job? = null
    private var snapshotJob: Job? = null
    @Volatile
    private var silentSyncFailureCount = 0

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
        // v1.3.4: 15s connect / 60s read/write timeouts so a large MP4 can
        // finish over a slow shop connection while metadata stays responsive.
        val okHttpClient: OkHttpClient = MediaCacheManager.createHttpClient()
        cacheManager = AssetCacheManager(applicationContext, okHttpClient)
        apiClient = DeviceApiClient(okHttpClient)
        kioskManager = KioskManager(applicationContext)
        appUpdateManager = AppUpdateManager(cacheDir, okHttpClient)
        wifiAutoConnector = WifiAutoConnector(applicationContext)
        usbManager = com.adscreen.player.core.usb.UsbPlaylistManager(applicationContext)
        usbSettingsState.value = usbManager.getSettings()
        usbHasPlaylistState.value = usbManager.hasUsbPlaylist()

        // One player is reused for the whole playlist. Rebuilding ExoPlayer per
        // ad is the primary OOM source on 1-2 GB Android 7-9 signage boards.
        val renderersFactory = DefaultRenderersFactory(applicationContext)
            .setEnableDecoderFallback(true)
        sharedExoPlayer = ExoPlayer.Builder(applicationContext, renderersFactory).build()
        sharedExoPlayer.volume = 0f
        remoteMutedState.value = keyStoreManager.getMuted()
        applyRemoteMute(remoteMutedState.value, persist = false)
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        acquirePlaybackWifiLock()

        Log.i(TAG, "OTA auto-update is commented out for manual version testing")
        Log.i(TAG, "Screen pinning / Lock Task Mode is disabled for v1.6.2")

        // Commercial panels frequently boot with the Wi-Fi radio switched off
        // and no one on site to open Settings. Reclaim it immediately and keep
        // a 10s watchdog alive while the device has no validated internet.
        wifiAutoConnector.reclaimWifi("app-launch")
        wifiAutoConnector.startWatchdog(lifecycleScope)
        BootReceiver.scheduleWifiWatchdog(applicationContext)

        connectivityStateStore = ConnectivityStateStore(applicationContext)
        val activationIso = connectivityStateStore.ensureActivatedAt()
        Log.i(TAG, "Player start activation timestamp: $activationIso")

        telemetryTracker = PlaybackTelemetryTracker(
            context = applicationContext,
            apiClient = apiClient,
            localDb = localDb,
            credentials = { currentTelemetryCredentials() },
            // Capabilities alone are not proof of internet. Only the monitor's
            // HTTPS-verified fact may unlock proof-of-play uploads.
            isOnline = { connectivityStateStore.read().hasInternet }
        )
        telemetryTracker.start(lifecycleScope)

        // Single source of truth for Wi-Fi/internet facts. Every candidate
        // network must pass the 5s HTTPS /api/health probe; on first success
        // this sends an urgent heartbeat, drains proof-of-play with backoff and
        // pulls a fresh manifest. While Wi-Fi stays up but the probe fails,
        // it retries every 30 seconds.
        connectivityMonitor = ConnectivityMonitor(
            context = applicationContext,
            apiClient = apiClient,
            store = connectivityStateStore,
            credentials = { currentTelemetryCredentials() },
            heartbeatContext = { buildHeartbeatContext() },
            onHeartbeat = { response -> applyHeartbeatResponse(response) },
            onVerifiedFlush = {
                telemetryTracker.flushAllWithBackoff()
                currentTelemetryCredentials()?.let { creds ->
                    flushTelemetry(creds.serverUrl, creds.deviceId, creds.deviceSecret)
                }
                forceSyncNow("internet-verified")
            },
            onUnpaired = { handleUnpaired() }
        )
        connectivityMonitor.start(lifecycleScope)

        kioskManager.recordAppStart()
        tickerState.value = loadCachedTicker()
        isEnrolledState.value = keyStoreManager.isEnrolled()

        if (isEnrolledState.value) {
            startPlaybackPipeline()
        }

        observeUsbEvents()
        registerUsbRootsObserver()
        ensureUsbStorageAccess(requestIfMissing = true)
        lifecycleScope.launch(Dispatchers.IO) { scanUsbForImport("startup") }
        if (usbSettingsState.value.playbackSource == com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB &&
            usbManager.hasUsbPlaylist()
        ) {
            applyUsbModeToPlayer()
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
                    val versionLabel = remember {
                        "v${BuildConfig.VERSION_NAME} (Build ${BuildConfig.VERSION_CODE})"
                    }
                    val deviceLabel = remember { shortDeviceId() }
                    val techVisible by remember { technicianPanelVisible }
                    val techBusy by remember { technicianBusy }
                    val techMessage by remember { technicianMessage }

                    if (techVisible) {
                        TechnicianControlPanel(
                            versionLabel = versionLabel,
                            deviceLabel = deviceLabel,
                            message = techMessage,
                            isBusy = techBusy,
                            onExitToHome = { exitToAndroidHome() },
                            onForceResync = { forceResyncAndClearMedia() },
                            onRemoveDeviceOwner = { removeDeviceOwnerLock() },
                            onUninstall = { requestUninstall() },
                            onClose = {
                                technicianPanelVisible.value = false
                                technicianMessage.value = null
                            }
                        )
                    } else if (!isEnrolled) {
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
                        val remoteMuted by remember { remoteMutedState }
                        val showTicker = ticker.enabled && ticker.text.trim().isNotEmpty()
                        val transfer by remember { transferStatus }
                        val playlistWarning by remember { playlistWarningState }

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
                                            sharedExoPlayer = sharedExoPlayer,
                                            isPaused = isPaused,
                                            muted = remoteMuted,
                                            startOffsetMs = startOffsetMs,
                                            onRenderingStateChanged = { rendering ->
                                                contentRendering = rendering
                                            },
                                            onItemFinished = {
                                                advanceNextItem()
                                            }
                                        )
                                    }
                                    if (!playlistWarning.isNullOrBlank()) {
                                        PlaylistCacheWarningBadge(
                                            message = playlistWarning!!,
                                            modifier = Modifier
                                                .align(Alignment.TopEnd)
                                                .padding(top = 16.dp, end = 16.dp)
                                        )
                                    }
                                } else {
                                    val status by remember { manifestStatus }
                                    val lastSync by remember { lastSyncDiagnostic }
                                    ReadyWaitingScreen(
                                        status = status,
                                        lastSync = lastSync,
                                        versionLabel = versionLabel,
                                        deviceLabel = deviceLabel,
                                        transfer = transfer,
                                        playlistWarning = playlistWarning
                                    )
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

                            // While ads already play, surface an active transfer
                            // or a download error without hiding the ad itself.
                            val transferNow = transfer
                            if (transferNow != null &&
                                (transferNow.active || transferNow.errorMessage != null)
                            ) {
                                TransferStatusCard(
                                    status = transferNow,
                                    modifier = Modifier
                                        .align(Alignment.BottomStart)
                                        .padding(
                                            start = 16.dp,
                                            end = 16.dp,
                                            bottom = if (showTicker) 70.dp else 16.dp
                                        )
                                        .widthIn(max = 560.dp)
                                )
                            }

                            // Hidden admin exit gesture: 5 rapid taps in the top-left corner within 3 seconds
                            CornerTapTarget(Alignment.TopStart, enableExitGesture = true)
                            // Diagnostics are handled by dispatchTouchEvent; do
                            // not also count Compose taps here.
                            CornerTapTarget(Alignment.TopEnd)
                            CornerTapTarget(Alignment.BottomStart)
                            CornerTapTarget(Alignment.BottomEnd)

                            val diagnosticVisible by remember { diagnosticOverlayVisible }
                            val usbProgress by remember { usbCopyProgressState }
                            val usbSettings by remember { usbSettingsState }
                            val usbHasPlaylist by remember { usbHasPlaylistState }
                            UsbCopyProgressBanner(
                                progress = usbProgress,
                                modifier = Modifier
                                    .align(Alignment.TopCenter)
                                    .padding(top = 12.dp)
                            )
                            if (diagnosticVisible) {
                                DiagnosticHud(
                                    snapshotText = diagnosticSnapshot.value,
                                    usbSettings = usbSettings,
                                    usbHasPlaylist = usbHasPlaylist,
                                    onSourceChange = { onUsbSourceSelected(it) },
                                    onSelectFolder = { usbSafLauncher.launch(null) },
                                    onPhotoDurationChange = { ms -> updateUsbSettings { it.copy(photoDurationMs = ms) } },
                                    onOrientationChange = { o -> updateUsbSettings { it.copy(orientation = o) } },
                                    onFitModeChange = { f -> updateUsbSettings { it.copy(fitMode = f) } },
                                    onTickerEnabledChange = { e -> updateUsbSettings { it.copy(tickerEnabled = e) } },
                                    onTickerTextChange = { t -> updateUsbSettings { it.copy(tickerText = t) } },
                                    onClose = { diagnosticOverlayVisible.value = false },
                                    modifier = Modifier
                                        .align(Alignment.TopEnd)
                                        .padding(top = 12.dp, end = 12.dp)
                                        .widthIn(max = 420.dp)
                                )
                            }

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
                                    /* OTA_DISABLED_FOR_VERSION_TESTING
                                    onUpdateNow = { downloadAndInstallUpdate(release) },
                                    */
                                    onUpdateNow = {},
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

    /**
     * Keeps Wi-Fi awake while this Activity is active. Android 7-10 otherwise
     * drops the radio during long idle periods and the showroom screen stays
     * offline until someone walks over and wakes the device.
     */
    private fun acquirePlaybackWifiLock() {
        try {
            // onResume can fire repeatedly; never stack a second lock.
            wifiLock?.let { existing ->
                try {
                    if (existing.isHeld) existing.release()
                } catch (_: Exception) {
                }
            }
            wifiLock = null

            val manager = getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return
            val lockMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            } else {
                @Suppress("DEPRECATION")
                WifiManager.WIFI_MODE_FULL_HIGH_PERF
            }
            wifiLock = manager.createWifiLock(lockMode, "$TAG:playback").apply {
                setReferenceCounted(false)
                if (!isHeld) acquire()
            }
            Log.i(TAG, "Persistent Wi-Fi lock acquired (mode=$lockMode)")
        } catch (e: Exception) {
            Log.w(TAG, "Could not acquire Wi-Fi lock", e)
        }
    }

    private fun acquireWaitingWakeLock() {
        try {
            val existing = waitingWakeLock
            if (existing?.isHeld == true) return
            val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
            waitingWakeLock = powerManager.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "$TAG:waiting-content"
            ).apply {
                setReferenceCounted(false)
                acquire(30 * 60 * 1000L)
            }
            Log.i(TAG, "Waiting-content WakeLock acquired")
        } catch (e: Exception) {
            Log.w(TAG, "Could not acquire waiting WakeLock", e)
        }
    }

    private fun releaseWaitingWakeLock() {
        try {
            waitingWakeLock?.let { lock ->
                if (lock.isHeld) lock.release()
            }
        } catch (_: Exception) {
        } finally {
            waitingWakeLock = null
        }
    }

    private fun updateWaitingLocks() {
        if (isEnrolledState.value && activePlaylist.isEmpty()) {
            acquireWaitingWakeLock()
        } else {
            releaseWaitingWakeLock()
        }
    }

    /**
     * Remote mute is enforced in both places: ExoPlayer volume for rendered
     * media and the system music stream as a fallback for other audio paths.
     * The last unmuted system volume is restored when the client unmutes.
     */
    private fun applyRemoteMute(muted: Boolean, persist: Boolean = true) {
        if (persist) keyStoreManager.saveMuted(muted)
        remoteMutedState.value = muted
        if (::sharedExoPlayer.isInitialized) {
            sharedExoPlayer.volume = if (muted) 0f else 1f
        }
        try {
            val audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
            if (muted) {
                if (savedMusicVolume == null) {
                    savedMusicVolume = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                }
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0)
            } else {
                val maxVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                val restore = savedMusicVolume ?: maxVolume
                audioManager.setStreamVolume(
                    AudioManager.STREAM_MUSIC,
                    restore.coerceIn(0, maxVolume),
                    0
                )
                savedMusicVolume = null
            }
        } catch (e: Exception) {
            Log.w(TAG, "Could not apply system audio mute fallback: ${e.message}")
        }
    }

    /**
     * Applies the tenant's remote orientation and mute settings. Called both
     * from the cached offline-first manifest and from every successful sync so
     * an unplugged board never boots into the wrong rotation or blares audio.
     */
    private fun applyDisplaySettings(manifest: ManifestResponse) {
        val requested = when (manifest.orientation.trim().lowercase()) {
            "reverse_portrait" -> ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT
            "landscape" -> ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
            // Legacy "auto" and unknown values default to portrait.
            else -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }
        if (requestedOrientation != requested) {
            requestedOrientation = requested
        }
        applyRemoteMute(manifest.effectiveMuted)
    }

    private fun handlePairing(serverUrl: String, pairingCode: String) {
        lifecycleScope.launch {
            isPairingLoading.value = true
            pairingError.value = null

            val result = apiClient.claim(serverUrl, pairingCode, BuildConfig.VERSION_NAME)
            isPairingLoading.value = false

            val resp = result.getOrNull()
            if (resp == null) {
                pairingError.value = result.exceptionOrNull()?.message ?: "Failed to pair device"
                return@launch
            }

            // A new enrollment must never inherit telemetry from the old tenant.
            withContext(Dispatchers.IO) {
                telemetryTracker.clearTelemetryQueues()
            }
            pinVerifier.clear()
            stopBackgroundLoops()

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
            if (resp.kioskDesired && !technicianOverride) {
                kioskManager.enterKiosk(this@PlayerActivity)
                isKioskActiveState.value = kioskManager.isKioskActive()
            }
        }
    }

    /**
     * Cancels every background producer before an enrollment change. Without
     * this, re-pairing leaves two idle/heartbeat loops writing to the new tenant.
     */
    private fun stopBackgroundLoops() {
        idleRetryJob?.cancel()
        idleRetryJob = null
        heartbeatJob?.cancel()
        heartbeatJob = null
        syncDriftJob?.cancel()
        syncDriftJob = null
        silentRetryJob?.cancel()
        silentRetryJob = null
        downloadRetryJob?.cancel()
        downloadRetryJob = null
        snapshotJob?.cancel()
        snapshotJob = null
        updateCheckJob?.cancel()
        updateCheckJob = null
    }

    private fun startPlaybackPipeline() {
        stopBackgroundLoops()
        telemetryTracker.start(lifecycleScope)

        // 1. OFFLINE-FIRST COLD BOOT: publish the cached playlist before any
        // network call or heartbeat is awaited so morning power-ons play ads
        // immediately while the shop router is still booting.
        val cached = localDb.getCachedManifest()
        if (cached != null) {
            try {
                val manifest = json.decodeFromString<ManifestResponse>(cached.second)
                activePlaylist.clear()
                activePlaylist.addAll(playableItems(manifest))
                isPausedState.value = manifest.paused
                updateTickerFromManifest(manifest)
                applyDisplaySettings(manifest)
                // Protect only the cached playlist assets, evict everything else.
                cacheManager.evictLru(activeCacheNames(manifest), ANDROID_MEDIA_CACHE_LIMIT_BYTES)
                Log.i(TAG, "Offline-first cold boot: ${activePlaylist.size} cached item(s) ready before network sync")
            } catch (e: Exception) {
                // Ignore parse error on stale cache
                Log.w(TAG, "Cached playlist could not be decoded", e)
            }
        } else {
            tickerState.value = loadCachedTicker()
        }

        // 2. Fetch fresh manifest & sync in the background (never blocks playback).
        syncManifest()
        startIdleContentRetryLoop()
        startSilentReconnectLoop()
        startSyncDriftWatchdog()

        // 3. Start background telemetry & heartbeat loop
        startHeartbeatLoop()

        // 4. OTA is intentionally paused for multi-version APK testing.
        // TODO(RE-ENABLE-OTA): Uncomment after multi-version APK testing is complete
        /* OTA_DISABLED_FOR_VERSION_TESTING
        startUpdateCheckLoop()
        scheduleHourlyUpdateWorker()
        */
        // Network reactions are owned by ConnectivityMonitor: it only treats a
        // network as online after the HTTPS probe succeeds, so no duplicate
        // capabilities-based trigger can flush stale/offline queues.

        // 5. Periodic low-resolution screen preview upload (does not block ads).
        startSnapshotLoop()

        // 6. Mark clean run after 10 seconds of stability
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

    private fun playlistDownloadBytes(manifest: ManifestResponse): Long =
        manifest.items
            .asSequence()
            .filter { (it.type == "video" || it.type == "image") && !it.url.isNullOrBlank() }
            .mapNotNull { it.sizeBytes?.takeIf { size -> size > 0L } }
            .sum()

    private fun playlistCacheWarning(playlistBytes: Long): String? {
        if (playlistBytes <= ANDROID_MEDIA_CACHE_LIMIT_BYTES) return null
        val mb = (playlistBytes + (1024L * 1024L) - 1L) / (1024L * 1024L)
        return "Warning: This playlist is about ${mb} MB and exceeds the 500 MB on-device cache. Playback will continue, but some media may need to re-download."
    }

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
        if (idleRetryJob?.isActive == true) return
        idleRetryJob = lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                delay(IDLE_CONTENT_RETRY_MS)
                val hasTransferError = transferStatus.value?.errorMessage != null
                if (!isEnrolledState.value ||
                    (activePlaylist.isNotEmpty() && !hasTransferError)
                ) {
                    continue
                }
                withContext(Dispatchers.Main) {
                    if (manifestStatus.value.isNullOrBlank()) {
                        manifestStatus.value = "Checking for new ads…"
                    }
                }
                try {
                    performManifestSync(force = true)
                } catch (_: Exception) {
                    withContext(Dispatchers.Main) {
                        manifestStatus.value = "Reconnecting silently — cached ads will play when ready"
                    }
                }
            }
        }
    }

    /**
     * Silent 10s -> 20s -> 30s reconnect cadence. Failures never produce a
     * Toast/dialog; the cached playlist simply keeps playing.
     */
    private fun startSilentReconnectLoop() {
        if (silentRetryJob?.isActive == true) return
        silentRetryJob = lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                val backoffIndex = silentSyncFailureCount.coerceAtMost(SILENT_SYNC_BACKOFF_MS.lastIndex)
                delay(SILENT_SYNC_BACKOFF_MS[backoffIndex])
                if (!isEnrolledState.value) continue

                val offline = !wifiAutoConnector.hasValidatedInternet()
                if (!offline && silentSyncFailureCount == 0) continue

                try {
                    performManifestSync(force = true)
                    silentSyncFailureCount = 0
                } catch (_: Exception) {
                    silentSyncFailureCount =
                        (silentSyncFailureCount + 1).coerceAtMost(SILENT_SYNC_BACKOFF_MS.lastIndex)
                    Log.i(TAG, "Silent sync retry failed; next attempt in ${SILENT_SYNC_BACKOFF_MS[silentSyncFailureCount]}ms")
                }
            }
        }
    }

    private fun startSnapshotLoop() {
        if (snapshotJob?.isActive == true) return
        snapshotJob = lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                delay(SNAPSHOT_INTERVAL_MS)
                captureAndUploadSnapshot("scheduled")
            }
        }
    }

    private suspend fun captureAndUploadSnapshot(reason: String) {
        val serverUrl = keyStoreManager.getServerUrl()
        val deviceId = keyStoreManager.getDeviceId()
        val secret = keyStoreManager.getDeviceSecret()
        if (!isEnrolledState.value || serverUrl.isNullOrBlank() ||
            deviceId.isNullOrBlank() || secret.isNullOrBlank()
        ) {
            return
        }

        val jpeg = ScreenSnapshotter.capture(window.decorView)
        if (jpeg == null) {
            Log.i(TAG, "Screen snapshot skipped ($reason): playback surface not ready")
            return
        }

        val result = apiClient.uploadSnapshot(serverUrl, deviceId, secret, jpeg)
        if (result.exceptionOrNull() is DeviceUnpairedException) {
            handleUnpaired()
            return
        }
        result.onFailure { error ->
            Log.i(TAG, "Screen snapshot upload failed ($reason): ${error.message ?: "unknown error"}")
        }
        result.onSuccess {
            Log.i(TAG, "Screen snapshot uploaded ($reason): ${jpeg.size} bytes")
        }
    }

    override fun onResume() {
        super.onResume()
        if (::wifiAutoConnector.isInitialized) {
            wifiAutoConnector.reclaimWifi("app-resume")
            acquirePlaybackWifiLock()
        }
        updateWaitingLocks()
        if (::usbManager.isInitialized) {
            lifecycleScope.launch(Dispatchers.IO) { scanUsbForImport("resume") }
        }
        if (isEnrolledState.value && activePlaylist.isEmpty()) {
            lastSyncDiagnostic.value = "Sync: checking manifest..."
            syncManifest(force = true)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
    }

    /**
     * Immediately releases LockTask + kiosk flags and opens the full-screen
     * Technician Control Panel. Only reachable after a successful per-device
     * PBKDF2 Emergency Recovery code verification.
     */
    private fun unlockTechnicianPanel(message: String) {
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            technicianOverride = true
            showPinDialog.value = false
            pinError.value = null
            try {
                if (kioskManager.isKioskActive()) {
                    kioskManager.exitKiosk(this@PlayerActivity)
                }
            } catch (e: Exception) {
                Log.w(TAG, "exitKiosk during recovery unlock failed", e)
            }
            try {
                if (kioskManager.isKioskActive()) stopLockTask()
            } catch (_: Exception) {
                // Not in lock task mode, or OEM rejected the call.
            }
            isKioskActiveState.value = false
            technicianMessage.value = message
            technicianPanelVisible.value = true
        }
    }

    private fun shortDeviceId(): String {
        val raw = keyStoreManager.getDeviceId().orEmpty().replace("-", "")
        return if (raw.isBlank()) "UNPAIRED" else raw.take(8).uppercase(Locale.US)
    }

    private fun publishTransfer(status: MediaTransferStatus) {
        runOnUiThread {
            transferStatus.value = status
            if (status.active && status.totalFiles > 0) {
                lastSyncDiagnostic.value =
                    "Sync: downloading ${status.fileIndex}/${status.totalFiles} (${status.percent}%)"
            } else if (!status.errorMessage.isNullOrBlank()) {
                lastSyncDiagnostic.value = "Sync: ${status.errorMessage}"
            }
        }
    }

    private fun scheduleDownloadRetry() {
        downloadRetryJob?.cancel()
        downloadRetryJob = lifecycleScope.launch(Dispatchers.IO) {
            delay(DOWNLOAD_RETRY_DELAY_MS)
            try {
                performManifestSync(force = true)
            } catch (_: Exception) {
                // The idle retry loop will keep trying.
            }
        }
    }

    private fun exitToAndroidHome() {
        if (technicianBusy.value) return
        technicianBusy.value = true
        technicianMessage.value = "Stopping AdScreen and returning to Android Home…"
        try {
            kioskManager.exitKiosk(this)
        } catch (_: Exception) {
        }
        try {
            if (kioskManager.isKioskActive()) stopLockTask()
        } catch (_: Exception) {
        }
        isKioskActiveState.value = false
        technicianPanelVisible.value = false

        try {
            finishAffinity()
        } catch (_: Exception) {
        }

        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(homeIntent)
        } catch (e: Exception) {
            technicianBusy.value = false
            technicianMessage.value = "Could not open Android Home: ${e.message ?: "unknown error"}"
            technicianPanelVisible.value = true
        }
    }

    private fun forceResyncAndClearMedia() {
        if (technicianBusy.value) return
        technicianBusy.value = true
        technicianMessage.value = "Clearing media cache and re-syncing…"
        lifecycleScope.launch {
            try {
                withContext(Dispatchers.IO) {
                    cacheManager.clearAll()
                    MediaCacheManager.clear()
                    localDb.clearCachedManifest()
                }
                withContext(Dispatchers.Main) {
                    activePlaylist.clear()
                    currentItemIndex.intValue = 0
                    currentItemStartOffsetMs.value = 0L
                    transferStatus.value = null
                    manifestStatus.value = "Media cache cleared. Downloading assigned ads…"
                }

                withContext(Dispatchers.IO) {
                    performManifestSync(force = true)
                }

                technicianMessage.value =
                    "Re-sync complete. ${activePlaylist.size} playable item(s) ready on this screen."
            } catch (e: Exception) {
                technicianMessage.value =
                    "Re-sync failed: ${e.message ?: "check network and retry"}"
            } finally {
                technicianBusy.value = false
            }
        }
    }

    private fun removeDeviceOwnerLock() {
        if (technicianBusy.value) return
        technicianBusy.value = true
        try {
            val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            if (dpm.isDeviceOwnerApp(packageName)) {
                try {
                    kioskManager.exitKiosk(this)
                } catch (_: Exception) {
                }
                dpm.clearDeviceOwnerApp(packageName)
                technicianOverride = true
                isKioskActiveState.value = false
                technicianMessage.value =
                    "Device Owner lock removed. This app can no longer force kiosk mode."
            } else {
                technicianMessage.value = "This app is not a Device Owner; nothing to remove."
            }
        } catch (e: Exception) {
            technicianMessage.value =
                "Could not remove Device Owner: ${e.message ?: "unknown error"}"
        } finally {
            technicianBusy.value = false
        }
    }

    private fun requestUninstall() {
        if (technicianBusy.value) return
        try {
            kioskManager.exitKiosk(this)
        } catch (_: Exception) {
        }
        try {
            if (kioskManager.isKioskActive()) stopLockTask()
        } catch (_: Exception) {
        }
        try {
            val uninstall = Intent(
                Intent.ACTION_DELETE,
                Uri.parse("package:$packageName")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(uninstall)
        } catch (e: Exception) {
            technicianMessage.value =
                "Could not open the uninstaller: ${e.message ?: "unknown error"}"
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
                try {
                    val apkFile = appUpdateManager.download(update) { } ?: return
                    val started = SilentApkInstaller.installSilently(this, apkFile)
                    if (!started) {
                        // Fallback to prompt path if silent session cannot be started
                        withContext(Dispatchers.Main) {
                            updateError.value = null
                            availableUpdate.value = update
                        }
                    }
                } finally {
                    // A cancelled download or thrown installer error must never
                    // leave silent updates permanently disabled.
                    silentUpdateInProgress.set(false)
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
            // Stop producers and wipe queued telemetry before credentials are
            // removed, so no previous-tenant play is uploaded after re-pairing.
            stopBackgroundLoops()
            withContext(Dispatchers.IO) {
                telemetryTracker.clearTelemetryQueues()
            }
            pinVerifier.clear()

            keyStoreManager.clearCredentials()
            localDb.clearCachedManifest()
            activePlaylist.clear()
            currentItemIndex.intValue = 0
            currentItemStartOffsetMs.value = 0L
            syncGroupId = null
            playlistStartedAtMs = 0L
            syncEpochMs = 0L
            lastAlignmentKey = ""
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
        val epoch = if (syncEpochMs > 0L) syncEpochMs else playlistStartedAtMs
        if (syncGroupId == null || epoch <= 0L) return null
        if (!canSyncPlaylist(items)) return null

        val total = totalLoopMs(items)
        if (total <= 0L) return null

        val nowServerMs = SystemClock.elapsedRealtime() + serverClockOffsetMs
        val elapsed = nowServerMs - epoch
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

    private fun alignmentKey(items: List<ManifestItem>): String =
        items.joinToString("|") { "${it.id}:${it.durationMs}" }

    /** Loop-aware distance between two timeline positions, never > total/2. */
    private fun loopAwareDelta(first: Long, second: Long, total: Long): Long {
        if (total <= 0L) return abs(first - second)
        val raw = abs((first - second) % total)
        return minOf(raw, total - raw)
    }

    /** Current playback position projected onto the shared loop timeline. */
    private fun currentLoopPositionMs(items: List<ManifestItem>): Long {
        if (items.isEmpty()) return 0L
        val index = currentItemIndex.intValue.coerceIn(0, items.lastIndex)
        val before = items.take(index).sumOf { max(1000L, it.durationMs.toLong()) }
        val playerPos = if (::sharedExoPlayer.isInitialized) {
            sharedExoPlayer.currentPosition.coerceAtLeast(0L)
        } else {
            0L
        }
        // Still images have no ExoPlayer clock; use the last seek offset so the
        // watchdog can still detect a wrong slot without inventing progress.
        val within =
            if (items[index].type == "video" && playerPos > 0L) playerPos
            else currentItemStartOffsetMs.value
        return before + within
    }

    private fun applySyncAlignment(manifest: ManifestResponse, playable: List<ManifestItem>) {
        val serverNow = manifest.serverNowMs
        if (serverNow != null && serverNow > 0L) {
            // v1.6.0 contract: server wall clock mapped onto monotonic uptime.
            serverClockOffsetMs = serverNow - SystemClock.elapsedRealtime()
        }
        syncGroupId = manifest.syncGroupId
        playlistStartedAtMs = manifest.playlistStartedAtMs ?: 0L
        syncEpochMs = manifest.syncEpochMs?.takeIf { it > 0L } ?: playlistStartedAtMs

        val newKey = alignmentKey(playable)
        val playlistChanged = newKey != lastAlignmentKey
        lastAlignmentKey = newKey

        val aligned = computeAlignedPlayback(playable)
        if (aligned != null) {
            val drift = loopAwareDelta(
                aligned.positionInLoopMs,
                currentLoopPositionMs(playable),
                totalLoopMs(playable)
            )
            // A new playlist or a >1.2s disagreement with the server clock is a
            // real drift; sub-second jitter is left alone to avoid visible seeks.
            if (playlistChanged || drift > SYNC_DRIFT_TOLERANCE_MS) {
                currentItemIndex.intValue = aligned.index
                currentItemStartOffsetMs.value = aligned.offsetWithinItemMs
            }
        } else {
            currentItemIndex.intValue = 0
            currentItemStartOffsetMs.value = 0L
        }
    }

    /** Periodic guard for clocks that drift after the initial manifest fetch. */
    private fun startSyncDriftWatchdog() {
        if (syncDriftJob?.isActive == true) return
        syncDriftJob = lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                delay(2_000L)
                withContext(Dispatchers.Main) { correctSyncDriftIfNeeded() }
            }
        }
    }

    private fun correctSyncDriftIfNeeded() {
        val items = activePlaylist
        if (items.isEmpty() || syncEpochMs <= 0L) return
        val aligned = computeAlignedPlayback(items) ?: return
        val drift = loopAwareDelta(
            aligned.positionInLoopMs,
            currentLoopPositionMs(items),
            totalLoopMs(items)
        )
        if (drift > SYNC_DRIFT_TOLERANCE_MS) {
            currentItemIndex.intValue = aligned.index
            currentItemStartOffsetMs.value = aligned.offsetWithinItemMs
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
            if (isUsbModeActive()) {
                withContext(Dispatchers.Main) {
                    lastSyncDiagnostic.value = "Playback source: USB Pendrive Mode (cloud sync paused)"
                }
                return@withLock
            }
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
                // policy contains no hash/salt; verification is server-side.
                pinVerifier.savePolicy(policy.maxAttempts)
            }

            // Sync Manifest
            withContext(Dispatchers.Main) {
                lastSyncDiagnostic.value = "Sync: checking manifest..."
            }
            when (val res = apiClient.fetchManifest(serverUrl, deviceId, secret, lastEtag)) {
                is DeviceApiClient.ManifestResult.Success -> {
                    silentSyncFailureCount = 0
                    val manifest = res.manifest
                    val etag = res.etag
                    localDb.saveCachedManifest(etag, json.encodeToString(manifest))
                    withContext(Dispatchers.Main) {
                        lastSyncDiagnostic.value =
                            "Sync: HTTP 200 - ${manifest.items.size} items"
                    }

                    // Download every active video/image into the local cache.
                    // Downloads use HTTP Range resume + byte-size verification,
                    // and only atomically rename `.tmp` -> final after success,
                    // so a half-written file is never considered playable.
                    val activeNames = activeCacheNames(manifest)
                    val playlistBytes = playlistDownloadBytes(manifest)
                    val playlistWarning = playlistCacheWarning(playlistBytes)
                    withContext(Dispatchers.Main) {
                        playlistWarningState.value = playlistWarning
                    }

                    // Before new downloads, remove files not in the active playlist
                    // and evict oldest non-active files to stay under the 500 MB
                    // on-device cache ceiling. Active playlist files are protected.
                    cacheManager.pruneStale(activeNames)
                    cacheManager.evictLru(activeNames, ANDROID_MEDIA_CACHE_LIMIT_BYTES)
                    cacheManager.pruneUnreferencedIfLowStorage(activeNames)

                    val seenAssetIds = HashSet<String>()
                    val downloadItems = manifest.items.filter { item ->
                        val assetId = item.mediaId.ifBlank { item.id }
                        (item.type == "video" || item.type == "image") &&
                            !item.url.isNullOrBlank() &&
                            assetId.isNotBlank() &&
                            seenAssetIds.add(assetId)
                    }
                    val totalFiles = downloadItems.size
                    var failedDownloads = 0
                    var lastDownloadError: String? = null
                    var earlyPlaybackStarted = false

                    if (totalFiles > 0) {
                        publishTransfer(
                            MediaTransferStatus(
                                active = true,
                                fileIndex = 0,
                                totalFiles = totalFiles,
                                fileName = "",
                                percent = 0,
                                downloadedBytes = 0L,
                                totalBytes = 0L,
                                statusMessage = "Preparing media transfer.",
                                warningMessage = playlistWarning
                            )
                        )
                    }

                    downloadItems.forEachIndexed { index, item ->
                        val url = item.url ?: return@forEachIndexed
                        val label = item.title.ifBlank { "Media ${index + 1}" }
                        val expectedSize = item.sizeBytes?.takeIf { it > 0L }

                        publishTransfer(
                            MediaTransferStatus(
                                active = true,
                                fileIndex = index + 1,
                                totalFiles = totalFiles,
                                fileName = label,
                                percent = 0,
                                downloadedBytes = 0L,
                                totalBytes = expectedSize ?: 0L,
                                statusMessage = "Starting download.",
                                warningMessage = playlistWarning
                            )
                        )

                        try {
                            val result = cacheManager.downloadAssetWithProgress(
                                downloadUrl = url,
                                expectedSha256 = item.sha256,
                                mediaId = item.mediaId,
                                expectedSizeBytes = expectedSize
                            ) { downloaded, total ->
                                val percent = if (total > 0L) {
                                    ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                                } else {
                                    0
                                }
                                publishTransfer(
                                    MediaTransferStatus(
                                        active = true,
                                        fileIndex = index + 1,
                                        totalFiles = totalFiles,
                                        fileName = label,
                                        percent = percent,
                                        downloadedBytes = downloaded,
                                        totalBytes = total,
                                        statusMessage = "Downloading.",
                                        warningMessage = playlistWarning
                                    )
                                )
                            }

                            if (result.file == null) {
                                failedDownloads += 1
                                lastDownloadError = result.errorMessage ?: "Download failed"
                            } else if (!earlyPlaybackStarted) {
                                // Start playing the first downloaded item immediately;
                                // continue downloading remaining items in the background.
                                val playableNow = playableItems(manifest)
                                if (playableNow.isNotEmpty()) {
                                    earlyPlaybackStarted = true
                                    withContext(Dispatchers.Main) {
                                        if (!isUsbModeActive() && activePlaylist.isEmpty()) {
                                            activePlaylist.clear()
                                            activePlaylist.addAll(playableNow)
                                            applySyncAlignment(manifest, playableNow)
                                            isPausedState.value = manifest.paused
                                            updateTickerFromManifest(manifest)
                                            applyDisplaySettings(manifest)
                                            manifestStatus.value = null
                                        }
                                    }
                                }
                            }
                        } catch (e: Exception) {
                            failedDownloads += 1
                            lastDownloadError = e.message ?: "Download failed"
                            Log.w(TAG, "Isolated media download failure for ${item.mediaId}: ${e.message}", e)
                        }
                    }

                    // Enforce the 500 MB hard ceiling again after downloads.
                    cacheManager.pruneStale(activeNames)
                    cacheManager.evictLru(activeNames, ANDROID_MEDIA_CACHE_LIMIT_BYTES)
                    cacheManager.pruneUnreferencedIfLowStorage(activeNames)

                    if (totalFiles > 0) {
                        if (failedDownloads == 0) {
                            downloadRetryJob?.cancel()
                            publishTransfer(
                                MediaTransferStatus(
                                    active = false,
                                    fileIndex = totalFiles,
                                    totalFiles = totalFiles,
                                    fileName = "",
                                    percent = 100,
                                    downloadedBytes = 0L,
                                    totalBytes = 0L,
                                    statusMessage = "Media ready",
                                    warningMessage = playlistWarning
                                )
                            )
                        } else {
                            publishTransfer(
                                MediaTransferStatus(
                                    active = false,
                                    fileIndex = (totalFiles - failedDownloads).coerceAtLeast(0),
                                    totalFiles = totalFiles,
                                    fileName = "",
                                    percent = 0,
                                    downloadedBytes = 0L,
                                    totalBytes = 0L,
                                    statusMessage = "Retrying in 5 seconds.",
                                    errorMessage = "Download failed: $lastDownloadError",
                                    warningMessage = playlistWarning
                                )
                            )
                            scheduleDownloadRetry()
                        }
                    } else {
                        publishTransfer(
                            MediaTransferStatus(
                                active = false,
                                fileIndex = 0,
                                totalFiles = 0,
                                fileName = "",
                                percent = 100,
                                downloadedBytes = 0L,
                                totalBytes = 0L,
                                statusMessage = if (manifest.items.isEmpty()) {
                                    "No media assigned"
                                } else {
                                    "No downloadable media"
                                },
                                warningMessage = playlistWarning
                            )
                        )
                    }

                    val playable = playableItems(manifest)

                    withContext(Dispatchers.Main) {
                        if (!isUsbModeActive()) {
                            activePlaylist.clear()
                            activePlaylist.addAll(playable)
                            applySyncAlignment(manifest, playable)
                            isPausedState.value = manifest.paused
                            updateTickerFromManifest(manifest)
                            applyDisplaySettings(manifest)
                            manifestStatus.value = when {
                                manifest.items.isEmpty() -> "Server reports no ads assigned yet"
                                playable.isEmpty() && failedDownloads > 0 ->
                                    "Download failed: ${lastDownloadError ?: "unknown error"} — retrying automatically"
                                playable.isEmpty() -> "Decoding media — retrying every 10 seconds"
                                else -> null
                            }
                            lastSyncDiagnostic.value = when {
                                manifest.items.isEmpty() -> "Sync: HTTP 200 - 0 items"
                                playable.isEmpty() && failedDownloads > 0 ->
                                    "Sync: ${lastDownloadError ?: "download failed"}"
                                playable.isEmpty() -> "Sync: HTTP 200 - ${manifest.items.size} items, decoding"
                                failedDownloads > 0 ->
                                    "Sync: HTTP 200 - ${playable.size} ready, $failedDownloads failed"
                                else -> "Sync: HTTP 200 - ${playable.size} items ready"
                            }
                        }

                        // Screen pinning is disabled in v1.6.2; keep kiosk desired state for telemetry only.
                        isKioskActiveState.value = kioskManager.isKioskActive()
                        updateWaitingLocks()
                    }
                }
                is DeviceApiClient.ManifestResult.NotModified -> {
                    // Cache is fresh, nothing to change. A forced sync uses no ETag,
                    // so this only happens for ordinary periodic checks.
                    val cachedManifest = localDb.getCachedManifest()?.second?.let { cachedJson ->
                        runCatching { json.decodeFromString<ManifestResponse>(cachedJson) }.getOrNull()
                    }
                    if (cachedManifest != null) {
                        val warning = playlistCacheWarning(playlistDownloadBytes(cachedManifest))
                        withContext(Dispatchers.Main) {
                            playlistWarningState.value = warning
                            val current = transferStatus.value
                            if (current != null && current.warningMessage != warning) {
                                transferStatus.value = current.copy(warningMessage = warning)
                            }
                            lastSyncDiagnostic.value =
                                "Sync: HTTP 304 - ${cachedManifest.items.size} items"
                        }
                    } else {
                        withContext(Dispatchers.Main) {
                            lastSyncDiagnostic.value = "Sync: HTTP 304 - up to date"
                        }
                    }
                }
                is DeviceApiClient.ManifestResult.Error -> {
                    if (res.exception is DeviceUnpairedException) {
                        handleUnpaired()
                        return@withLock
                    }
                    // Offline fallback: continue playing from local cache and
                    // retry silently with 10s/20s/30s backoff.
                    silentSyncFailureCount =
                        (silentSyncFailureCount + 1).coerceAtMost(SILENT_SYNC_BACKOFF_MS.lastIndex)
                    val errMsg = res.exception.message ?: "unknown error"
                    withContext(Dispatchers.Main) {
                        lastSyncDiagnostic.value = "Sync: $errMsg"
                        if (activePlaylist.isEmpty()) {
                            manifestStatus.value = "Reconnecting silently — cached ads will play when ready"
                        }
                    }
                }
            }
        }
    }

    private fun computePlaybackState(): String {
        val transfer = transferStatus.value
        val hasPlayableItem = activePlaylist.getOrNull(currentItemIndex.intValue) != null
        val transferActive = transfer?.active == true
        val hasError = !transfer?.errorMessage.isNullOrBlank() ||
            (manifestStatus.value?.startsWith("Download failed") == true) ||
            (manifestStatus.value?.startsWith("Decoding media") == true)

        return when {
            isPausedState.value -> "idle"
            hasPlayableItem -> "playing"
            transferActive -> "syncing"
            hasError -> "error"
            else -> "idle"
        }
    }

    /**
     * v1.6.1 live state. The composable frame loop sets [contentRendering] only
     * while an ad is actually on screen (ExoPlayer READY+playing for video), so
     * a paused screen or empty playlist can never report "playing".
     */
    private fun computeLiveState(): String {
        if (isPausedState.value || activePlaylist.isEmpty() || !contentRendering) return "idle"
        return "playing"
    }

    private fun startHeartbeatLoop() {
        if (heartbeatJob?.isActive == true) return
        heartbeatJob = lifecycleScope.launch(Dispatchers.IO) {
            while (isActive) {
                try {
                    val serverUrl = keyStoreManager.getServerUrl()
                    val deviceId = keyStoreManager.getDeviceId() ?: break
                    val secret = keyStoreManager.getDeviceSecret() ?: break

                    // 1. Send Heartbeat with truthful kiosk state
                    val stat = StatFs(Environment.getDataDirectory().path)
                    val freeBytes = stat.availableBlocksLong * stat.blockSizeLong

                    val currentItemTitle = activePlaylist.getOrNull(currentItemIndex.intValue)?.title

                    val (playbackState, liveState) = withContext(Dispatchers.Main) {
                        computePlaybackState() to computeLiveState()
                    }
                    val connectivity = connectivityMonitor.snapshot()
                    val heartbeatReq = HeartbeatRequest(
                        appVersion = BuildConfig.VERSION_NAME,
                        kioskCapability = kioskManager.detectCapability().apiValue,
                        kioskActive = kioskManager.isKioskActive(),
                        currentItem = currentItemTitle,
                        storageFreeBytes = freeBytes,
                        playbackState = playbackState,
                        liveState = liveState,
                        activatedAt = connectivity.activatedAt,
                        wifiConnected = connectivity.wifiConnected,
                        wifiConnectedAt = connectivity.wifiConnectedAt,
                        hasInternet = connectivity.hasInternet,
                        internetVerifiedAt = connectivity.internetVerifiedAt,
                        eventType = "heartbeat"
                    )

                    val hbResult = apiClient.heartbeat(serverUrl, deviceId, secret, heartbeatReq)
                    if (hbResult.exceptionOrNull() is DeviceUnpairedException) {
                        handleUnpaired()
                        return@launch
                    }
                    hbResult.getOrNull()?.let { applyHeartbeatResponse(it) }

                    // 2. Flush pending events & durable proof-of-play logs.
                    // Both queues retry on the next heartbeat if offline.
                    flushTelemetry(serverUrl, deviceId, secret)
                    telemetryTracker.flush()

                    // If the device is still waiting for content, sync immediately
                    // after each heartbeat instead of waiting for long intervals.
                    if (activePlaylist.isEmpty()) {
                        syncManifest(force = true)
                    }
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

    /** Fresh credentials for every telemetry call, so re-pairing never leaks. */
    private suspend fun currentTelemetryCredentials(): TelemetryCredentials? {
        val deviceId = keyStoreManager.getDeviceId()
        val secret = keyStoreManager.getDeviceSecret()
        if (deviceId.isNullOrBlank() || secret.isNullOrBlank()) return null
        return TelemetryCredentials(keyStoreManager.getServerUrl(), deviceId, secret)
    }

    /** Kiosk/playback facts attached to urgent connectivity heartbeats. */
    private fun buildHeartbeatContext(): HeartbeatContext {
        val stat = StatFs(Environment.getDataDirectory().path)
        return HeartbeatContext(
            kioskCapability = kioskManager.detectCapability().apiValue,
            kioskActive = kioskManager.isKioskActive(),
            currentItem = activePlaylist.getOrNull(currentItemIndex.intValue)?.title,
            storageFreeBytes = stat.availableBlocksLong * stat.blockSizeLong,
            playbackState = computePlaybackState(),
            liveState = computeLiveState()
        )
    }

    /** Shared by the 60s heartbeat and the monitor's urgent verification beat. */
    private suspend fun applyHeartbeatResponse(hb: HeartbeatResponse) {
        withContext(Dispatchers.Main) {
            isPausedState.value = hb.paused
            hb.effectiveMuted?.let { muted -> applyRemoteMute(muted) }

            // Honor the server's persisted desired kiosk state. The API always
            // returns a boolean (never null), so a missing field can no longer
            // kick the device out of kiosk mode.
            if (hb.kioskDesired && !technicianOverride) {
                if (!kioskManager.isKioskActive()) {
                    kioskManager.enterKiosk(this@PlayerActivity)
                }
            } else if (!technicianOverride && kioskManager.isKioskActive()) {
                kioskManager.exitKiosk(this@PlayerActivity)
            }
            isKioskActiveState.value = kioskManager.isKioskActive()
        }

        if (hb.commandsPending) {
            val creds = currentTelemetryCredentials() ?: return
            processPendingCommands(creds.serverUrl, creds.deviceId, creds.deviceSecret)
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
                            if (!technicianOverride && !kioskManager.isKioskActive()) {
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
                            if (!technicianOverride) {
                                kioskManager.enterKiosk(this@PlayerActivity)
                            }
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
                    "capture_snapshot" -> {
                        val jpeg = ScreenSnapshotter.capture(window.decorView)
                        if (jpeg == null) {
                            succeeded = false
                            msg = "Screen preview unavailable"
                        } else {
                            val result = apiClient.uploadSnapshot(serverUrl, deviceId, secret, jpeg)
                            if (result.exceptionOrNull() is DeviceUnpairedException) {
                                throw DeviceUnpairedException("Snapshot upload rejected this device credential")
                            }
                            result.onFailure { error ->
                                succeeded = false
                                msg = "Snapshot upload failed: ${error.message ?: "unknown error"}"
                            }
                            result.onSuccess { msg = "Snapshot uploaded" }
                        }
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

        // Playback is recorded once by PlaybackTelemetryTracker.completeImpression().
        // The legacy playback_queue write was removed because it double-counted
        // every verified impression.

        // Synced groups re-derive their position from the shared server clock at
        // every transition. Correct only when the index moved or drift exceeds
        // 1.2s so small timing jitter does not cause visible re-seeks.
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

    /** Five taps anywhere, counted once at Activity level. */
    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) recordDiagnosticGesture()
        return super.dispatchTouchEvent(ev)
    }

    /** Five hardware-key presses also reveal the same diagnostic HUD. */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) recordDiagnosticGesture()
        return super.dispatchKeyEvent(event)
    }

    private fun recordDiagnosticGesture() {
        val now = System.currentTimeMillis()
        diagnosticGestureTimes.add(now)
        diagnosticGestureTimes.removeAll { now - it > DIAGNOSTIC_GESTURE_WINDOW_MS }
        if (diagnosticGestureTimes.size >= DIAGNOSTIC_GESTURE_COUNT) {
            diagnosticGestureTimes.clear()
            showDiagnosticOverlay()
        }
    }

    /** Snapshot at reveal time; HTTP codes come from the shared API client. */
    private fun showDiagnosticOverlay() {
        val deviceId = keyStoreManager.getDeviceId().orEmpty()
        val code = if (deviceId.isBlank()) {
            "UNPAIRED"
        } else {
            deviceId.replace("-", "").take(8).uppercase(Locale.US)
        }
        diagnosticSnapshot.value = listOf(
            "App Version: v${BuildConfig.VERSION_NAME} (build ${BuildConfig.VERSION_CODE})",
            "Device ID: ${deviceId.ifBlank { "UNPAIRED" }}",
            "Device Code: $code",
            "Heartbeat HTTP: ${apiClient.heartbeatHttpCode}",
            "Play Log HTTP: ${apiClient.impressionsHttpCode}",
            "Muted: ${remoteMutedState.value}",
            "Sync Offset (ms): $serverClockOffsetMs"
        ).joinToString("\n")
        diagnosticOverlayVisible.value = true
        diagnosticHideJob?.cancel()
    }

    private fun handlePinSubmit(pin: String) {
        if (pinVerifier.isLockedOut()) {
            pinError.value =
                "Too many failed attempts. Try again in ${pinVerifier.getRemainingLockoutSeconds()}s."
            return
        }

        lifecycleScope.launch(Dispatchers.IO) {
            val serverUrl = keyStoreManager.getServerUrl()
            val deviceId = keyStoreManager.getDeviceId()
            val secret = keyStoreManager.getDeviceSecret()
            if (serverUrl.isNullOrBlank() || deviceId.isNullOrBlank() || secret.isNullOrBlank()) {
                withContext(Dispatchers.Main) {
                    pinError.value = "Device is not enrolled. Pair this screen first."
                }
                return@launch
            }

            val result = apiClient.verifyPin(serverUrl, deviceId, secret, pin)
            val failure = result.exceptionOrNull()

            when {
                failure is DeviceUnpairedException -> handleUnpaired()

                failure is PinVerificationException -> {
                    if (failure.locked) {
                        pinVerifier.recordFailure()
                    }
                    withContext(Dispatchers.Main) {
                        pinError.value = failure.message
                    }
                }

                failure != null -> {
                    // Network/server failure is not a wrong PIN; do not burn attempts.
                    withContext(Dispatchers.Main) {
                        pinError.value = "Could not verify PIN. Check the connection and retry."
                    }
                }

                result.getOrDefault(false) -> {
                    pinVerifier.recordSuccess()
                    withContext(Dispatchers.Main) {
                        showPinDialog.value = false
                        pinError.value = null
                        kioskManager.exitKiosk(this@PlayerActivity)
                        isKioskActiveState.value = kioskManager.isKioskActive()
                    }
                }

                else -> {
                    pinVerifier.recordFailure()
                    withContext(Dispatchers.Main) {
                        pinError.value = "Invalid PIN"
                    }
                }
            }
        }
    }

    private fun handleRecoverySubmit(code: String) {
        val recoveryKey = keyStoreManager.getRecoveryKey()
        if (recoveryKey.isNullOrBlank()) {
            pinError.value = "No recovery key available"
            return
        }

        if (recoveryVerifier.verifyAndAdvance(recoveryKey, code)) {
            unlockTechnicianPanel("Emergency recovery code accepted — kiosk unlocked.")
            localDb.enqueueEvent("emergency_recovery_used")
        } else {
            pinError.value = "Invalid Emergency Code"
        }
    }

    @Composable
    private fun BoxScope.CornerTapTarget(
        alignment: Alignment,
        enableExitGesture: Boolean = false
    ) {
        Box(
            modifier = Modifier
                .align(alignment)
                .size(72.dp)
                .background(Color.Transparent)
                .pointerInput(enableExitGesture) {
                    detectTapGestures(
                        onTap = {
                            if (enableExitGesture) onAdminCornerTapped()
                        }
                    )
                }
        )
    }

    private fun isUsbModeActive(): Boolean =
        usbSettingsState.value.playbackSource == com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB &&
            usbManager.hasUsbPlaylist()

    private fun observeUsbEvents() {
        lifecycleScope.launch {
            com.adscreen.player.core.usb.UsbMediaEventBus.events.collect { event ->
                when (event) {
                    is com.adscreen.player.core.usb.UsbMediaEvent.Mounted -> scanUsbForImport("mounted:${event.path}")
                    is com.adscreen.player.core.usb.UsbMediaEvent.Unmounted -> {
                        usbHasPlaylistState.value = usbManager.hasUsbPlaylist()
                    }
                }
            }
        }
    }

    private fun registerUsbRootsObserver() {
        if (usbRootsContentObserver != null) return
        try {
            val uri = android.provider.DocumentsContract.buildRootsUri("com.android.externalstorage.documents")
            val observer = object : android.database.ContentObserver(android.os.Handler(android.os.Looper.getMainLooper())) {
                override fun onChange(selfChange: Boolean) {
                    lifecycleScope.launch(Dispatchers.IO) { scanUsbForImport("content-observer") }
                }
            }
            contentResolver.registerContentObserver(uri, true, observer)
            usbRootsContentObserver = observer
        } catch (e: Exception) {
            Log.w(TAG, "USB roots observer not registered", e)
        }
    }

    private fun unregisterUsbRootsObserver() {
        try {
            usbRootsContentObserver?.let { contentResolver.unregisterContentObserver(it) }
        } catch (_: Exception) {
        } finally {
            usbRootsContentObserver = null
        }
    }

    private fun ensureUsbStorageAccess(requestIfMissing: Boolean) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                val hasAccess = android.os.Environment.isExternalStorageManager()
                if (!hasAccess && requestIfMissing) {
                    try {
                        val intent = android.content.Intent(
                            android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            android.net.Uri.parse("package:$packageName")
                        )
                        startActivity(intent)
                    } catch (_: Exception) {
                        try {
                            startActivity(android.content.Intent(android.provider.Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                        } catch (e: Exception) {
                            Log.w(TAG, "Unable to open all-files access settings", e)
                        }
                    }
                }
            } else {
                val granted = androidx.core.content.ContextCompat.checkSelfPermission(
                    this,
                    android.Manifest.permission.READ_EXTERNAL_STORAGE
                ) == android.content.pm.PackageManager.PERMISSION_GRANTED
                if (!granted && requestIfMissing) {
                    usbStoragePermissionLauncher.launch(android.Manifest.permission.READ_EXTERNAL_STORAGE)
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "USB storage access check failed", e)
        }
    }

    private suspend fun scanUsbForImport(reason: String) {
        try {
            Log.i(TAG, "USB scan triggered: $reason")
            val imported = usbManager.scanAndImportFromMountedVolumes { progress ->
                usbCopyProgressState.value = progress
            }
            usbHasPlaylistState.value = usbManager.hasUsbPlaylist()
            if (imported) {
                withContext(Dispatchers.Main) {
                    usbSettingsState.value = usbManager.setPlaybackSource(
                        com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB
                    )
                    applyUsbModeToPlayer()
                }
            } else if (isUsbModeActive()) {
                withContext(Dispatchers.Main) { applyUsbModeToPlayer() }
            }
        } catch (e: Exception) {
            Log.w(TAG, "USB scan failed ($reason)", e)
            usbCopyProgressState.value = com.adscreen.player.core.usb.UsbPlaylistManager.CopyProgress(
                error = e.message ?: "USB scan failed"
            )
        }
    }

    private fun applyUsbModeToPlayer() {
        val settings = usbManager.getSettings()
        usbSettingsState.value = settings
        usbHasPlaylistState.value = usbManager.hasUsbPlaylist()
        applyUsbOrientation(settings.orientation)
        if (settings.playbackSource == com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB &&
            usbManager.hasUsbPlaylist()
        ) {
            val items = usbManager.getUsbPlaylist()
            activePlaylist.clear()
            activePlaylist.addAll(items)
            currentItemIndex.intValue = 0
            currentItemStartOffsetMs.value = 0L
            isPausedState.value = false
            tickerState.value = if (settings.tickerEnabled && settings.tickerText.isNotBlank()) {
                TickerConfig(enabled = true, text = settings.tickerText)
            } else {
                TickerConfig()
            }
            manifestStatus.value = "USB Pendrive Mode — ${items.size} local ad(s)"
            lastSyncDiagnostic.value = "Playback source: USB Pendrive Mode"
        }
    }

    private fun applyCloudModeToPlayer() {
        val settings = usbManager.setPlaybackSource(
            com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.CLOUD
        )
        usbSettingsState.value = settings
        tickerState.value = loadCachedTicker()
        manifestStatus.value = "Cloud Mode — syncing..."
        lastSyncDiagnostic.value = "Playback source: Cloud Mode"
        lifecycleScope.launch(Dispatchers.IO) {
            if (isEnrolledState.value) syncManifest(force = true)
        }
    }

    private fun applyUsbOrientation(mode: com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode) {
        requestedOrientation = when (mode) {
            com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode.LANDSCAPE ->
                android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode.PORTRAIT ->
                android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }
    }

    private fun onUsbSourceSelected(source: com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource) {
        if (source == com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB) {
            if (usbManager.hasUsbPlaylist()) {
                usbManager.setPlaybackSource(source)
                applyUsbModeToPlayer()
            } else {
                usbCopyProgressState.value = com.adscreen.player.core.usb.UsbPlaylistManager.CopyProgress(
                    error = "No USB playlist found. Insert pendrive or select folder."
                )
            }
        } else {
            applyCloudModeToPlayer()
        }
    }

    private fun updateUsbSettings(transform: (com.adscreen.player.core.usb.UsbPlaylistManager.UsbSettings) -> com.adscreen.player.core.usb.UsbPlaylistManager.UsbSettings) {
        usbSettingsState.value = usbManager.updateSettings(transform)
        if (isUsbModeActive()) applyUsbModeToPlayer()
    }

    override fun onDestroy() {
        try {
            unregisterUsbRootsObserver()
            if (::wifiAutoConnector.isInitialized) {
                wifiAutoConnector.stopWatchdog()
            }
            if (::telemetryTracker.isInitialized) {
                telemetryTracker.stop()
            }
            downloadRetryJob?.cancel()
            idleRetryJob?.cancel()
            heartbeatJob?.cancel()
            silentRetryJob?.cancel()
            snapshotJob?.cancel()
            syncDriftJob?.cancel()
            diagnosticHideJob?.cancel()
            wifiLock?.let { lock ->
                if (lock.isHeld) lock.release()
            }
            wifiLock = null
            releaseWaitingWakeLock()
            if (::sharedExoPlayer.isInitialized) {
                sharedExoPlayer.release()
            }
            if (::connectivityMonitor.isInitialized) {
                connectivityMonitor.stop()
            }
        } catch (_: Exception) {
        } finally {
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
    sharedExoPlayer: ExoPlayer,
    isPaused: Boolean,
    muted: Boolean = true,
    startOffsetMs: Long = 0L,
    onRenderingStateChanged: (Boolean) -> Unit,
    onItemFinished: () -> Unit
) {
    val context = LocalContext.current
    val offsetMs = startOffsetMs.coerceAtLeast(0L)
    val remainingSlotMs = max(1000L, item.durationMs.toLong() - offsetMs)
    val coroutineScope = rememberCoroutineScope()
    val impressionSession = remember(item.id, offsetMs) { telemetryTracker.beginImpression(item) }
    val impressionCompleted = remember(impressionSession) { AtomicBoolean(false) }
    val freezeRecovered = remember(item.id, offsetMs) { AtomicBoolean(false) }

    fun finishImpression(
        actualDurationMs: Long = remainingSlotMs,
        advance: Boolean = true
    ) {
        if (!impressionCompleted.compareAndSet(false, true)) return
        onRenderingStateChanged(false)
        coroutineScope.launch(Dispatchers.IO) {
            telemetryTracker.completeImpression(
                session = impressionSession,
                item = item,
                durationMs = actualDurationMs,
                deviceOnlineDuringPlay = telemetryTracker.isDeviceOnline()
            )
        }
        if (advance) onItemFinished()
    }

    // A sync-driven jump changes the composable key. Finalize the impression on
    // disposal without advancing again; the tracker only records it when it was
    // displayed for >=1000ms.
    DisposableEffect(impressionSession) {
        onDispose {
            onRenderingStateChanged(false)
            finishImpression(advance = false)
        }
    }

    when (item.type) {
        "video" -> {
            val cachedFile = item.localPath?.let { java.io.File(it).takeIf { f -> f.exists() } }
                ?: cacheManager.getLocalFile(item.sha256, item.mediaId)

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

                // ONE ExoPlayer is shared by the whole playlist. Swapping its
                // MediaItem avoids allocating a new decoder on every ad, which
                // is the main OOM trigger on 1-2 GB Android 7-9 boards.
                val exoPlayer = sharedExoPlayer

                LaunchedEffect(item.id, cachedFile.absolutePath, muted) {
                    exoPlayer.stop()
                    // Re-apply remote mute whenever a new item is prepared.
                    exoPlayer.volume = if (muted) 0f else 1f
                    // Loop the clip inside its duration_ms slot so short videos
                    // fill the full ad time even when the network is down.
                    exoPlayer.repeatMode = Player.REPEAT_MODE_ONE
                    exoPlayer.setMediaItem(MediaItem.fromUri(videoUri))
                    exoPlayer.prepare()
                }

                DisposableEffect(item.id) {
                    onDispose {
                        // Stop frees the decoder but keeps the instance reusable.
                        exoPlayer.stop()
                    }
                }

                LaunchedEffect(exoPlayer, isPaused, offsetMs) {
                    exoPlayer.playWhenReady = !isPaused
                    // Join the shared timeline: seek into the clip when aligned,
                    // but leave small drift alone to avoid stutter.
                    if (offsetMs > 0L && abs(exoPlayer.currentPosition - offsetMs) > SYNC_DRIFT_TOLERANCE_MS) {
                        exoPlayer.seekTo(offsetMs)
                        // Some OEM audio paths restore stream volume on seek.
                        exoPlayer.volume = if (muted) 0f else 1f
                    }
                }

                DisposableEffect(exoPlayer, item.id, muted) {
                    val listener = object : Player.Listener {
                        // A remote mute toggle must win even if another component
                        // changes the audio stream between policy refreshes.
                        private fun enforceMute() {
                            exoPlayer.volume = if (muted) 0f else 1f
                        }

                        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                            enforceMute()
                            // Natural completion of the current slot.
                            if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO) {
                                finishImpression()
                            }
                        }

                        override fun onPositionDiscontinuity(
                            oldPosition: Player.PositionInfo,
                            newPosition: Player.PositionInfo,
                            reason: Int
                        ) {
                            enforceMute()
                            // REPEAT_MODE_ONE wraps at the end of a short clip;
                            // the position moves backwards without a new item.
                            if (reason == Player.DISCONTINUITY_REASON_AUTO_TRANSITION &&
                                newPosition.positionMs < oldPosition.positionMs
                            ) {
                                finishImpression()
                            }
                        }

                        override fun onPlaybackStateChanged(playbackState: Int) {
                            enforceMute()
                        }

                        override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
                            Log.w(TAG, "ExoPlayer error for ${item.mediaId}, skipping: ${error.errorCodeName}", error)
                            try {
                                exoPlayer.stop()
                            } catch (_: Exception) {
                            }
                            finishImpression()
                        }
                    }
                    exoPlayer.addListener(listener)
                    onDispose {
                        exoPlayer.removeListener(listener)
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
                        onRenderingStateChanged(rendering)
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

                // Cheap decoder-freeze watchdog. We sample every 10 seconds and
                // only act after STATE_READY + playWhenReady have produced less
                // than 500ms of position movement for 15 seconds. A stalled
                // decoder is skipped instead of hanging on a frozen frame.
                LaunchedEffect(item.id, cachedFile.absolutePath) {
                    var lastPositionMs = exoPlayer.currentPosition
                    var lastProgressAtMs = SystemClock.elapsedRealtime()
                    val observationStartedAtMs = lastProgressAtMs
                    while (isActive && !freezeRecovered.get()) {
                        delay(FREEZE_WATCHDOG_SAMPLE_MS)
                        if (exoPlayer.playbackState != Player.STATE_READY || !exoPlayer.playWhenReady) {
                            // Buffering or pause is legitimate; do not count it
                            // as a frozen decoder.
                            lastPositionMs = exoPlayer.currentPosition
                            lastProgressAtMs = SystemClock.elapsedRealtime()
                            continue
                        }

                        val positionMs = exoPlayer.currentPosition
                        val nowMs = SystemClock.elapsedRealtime()
                        val looped = positionMs < lastPositionMs
                        if (looped || positionMs >= lastPositionMs + FREEZE_PROGRESS_MS) {
                            lastPositionMs = positionMs
                            lastProgressAtMs = nowMs
                        } else if (nowMs - lastProgressAtMs >= FREEZE_STALL_MS) {
                            val playedMs = minOf(remainingSlotMs, nowMs - observationStartedAtMs)
                            if (freezeRecovered.compareAndSet(false, true)) {
                                Log.w(
                                    TAG,
                                    "Decoder freeze detected on ${item.mediaId}: " +
                                        "position stuck at ${positionMs}ms; skipping to next item"
                                )
                                exoPlayer.stop()
                                finishImpression(playedMs.coerceAtLeast(0L))
                            }
                            break
                        }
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
            val cachedFile = item.localPath?.let { java.io.File(it).takeIf { f -> f.exists() } }
                ?: cacheManager.getLocalFile(item.sha256, item.mediaId)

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
                        onRenderingStateChanged(!isPaused)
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

                val configuration = LocalConfiguration.current
                val density = LocalDensity.current
                val targetWidthPx = with(density) { configuration.screenWidthDp.dp.toPx() }
                    .toInt().coerceAtLeast(1)
                val targetHeightPx = with(density) { configuration.screenHeightDp.dp.toPx() }
                    .toInt().coerceAtLeast(1)

                // Decode once at the display's real bounds (inSampleSize) so a
                // 12 MP photo never becomes a 48 MB ARGB bitmap on Android 7-9.
                val sampledBitmap = remember(cachedFile.absolutePath, targetWidthPx, targetHeightPx) {
                    decodeSampledBitmap(cachedFile.absolutePath, targetWidthPx, targetHeightPx)
                }
                DisposableEffect(sampledBitmap) {
                    onDispose { sampledBitmap?.recycle() }
                }

                if (sampledBitmap != null) {
                    Image(
                        bitmap = sampledBitmap.asImageBitmap(),
                        contentDescription = item.title,
                        contentScale = if (item.fitMode == "cover") {
                            ContentScale.Crop
                        } else {
                            ContentScale.Fit
                        },
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(Color.Black)
                    )
                }
            }
        }

        "website", "instagram" -> {
            val targetUrl = item.url ?: "about:blank"

            LaunchedEffect(impressionSession, isPaused) {
                var last = SystemClock.elapsedRealtime()
                while (isActive) {
                    delay(200)
                    val now = SystemClock.elapsedRealtime()
                    onRenderingStateChanged(!isPaused)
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
fun ReadyWaitingScreen(
    status: String? = null,
    lastSync: String = "",
    versionLabel: String = "",
    deviceLabel: String = "",
    transfer: MediaTransferStatus? = null,
    playlistWarning: String? = null
) {
    val cardStatus = (transfer ?: MediaTransferStatus(
        active = false,
        fileIndex = 0,
        totalFiles = 0,
        fileName = "",
        percent = 0,
        downloadedBytes = 0L,
        totalBytes = 0L,
        statusMessage = "Waiting for media assignment"
    )).let { base ->
        if (playlistWarning.isNullOrBlank() || !base.warningMessage.isNullOrBlank()) base
        else base.copy(warningMessage = playlistWarning)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(horizontal = 32.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.weight(1f))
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
        val syncText = if (lastSync.isBlank()) "Sync: checking manifest..." else lastSync
        Box(
            modifier = Modifier
                .padding(top = 20.dp)
                .widthIn(max = 620.dp)
                .fillMaxWidth()
                .background(Color(0xFF111827))
                .border(1.dp, Color(0xFF38BDF8))
                .padding(horizontal = 16.dp, vertical = 14.dp)
        ) {
            Text(
                text = "Build: v${BuildConfig.VERSION_NAME} | $syncText",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFFF8FAFC),
                lineHeight = 20.sp
            )
        }
        if (!playlistWarning.isNullOrBlank()) {
            PlaylistCacheWarningBadge(
                message = playlistWarning,
                modifier = Modifier
                    .padding(top = 18.dp)
                    .widthIn(max = 620.dp)
                    .fillMaxWidth()
            )
        }
        if (!status.isNullOrBlank()) {
            Text(
                text = status,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFFFCA5A5),
                modifier = Modifier.padding(top = 8.dp)
            )
        }
        Spacer(modifier = Modifier.weight(1f))

        // Only show the high-contrast transfer card while bytes are moving or
        // a retry is needed. Once downloads finish, the screen stays clean.
        if (cardStatus.active || cardStatus.errorMessage != null) {
            TransferStatusCard(
                status = cardStatus,
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 620.dp)
            )
            Spacer(modifier = Modifier.height(12.dp))
        }
        Text(
            text = listOf(versionLabel, "Device $deviceLabel")
                .filter { it.isNotBlank() }
                .joinToString(" ? "),
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            color = Color(0xFF94A3B8)
        )
    }
}
@Composable
fun TransferStatusCard(
    status: MediaTransferStatus,
    modifier: Modifier = Modifier
) {
    val accent = when {
        status.errorMessage != null -> Color(0xFFFCA5A5)
        status.active -> Color(0xFFFDE047)
        else -> Color(0xFF4ADE80)
    }

    Surface(
        modifier = modifier,
        color = Color(0xF20B1020),
        shape = RoundedCornerShape(14.dp),
        tonalElevation = 8.dp,
        shadowElevation = 10.dp
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "TRANSFER STATUS",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    color = accent,
                    letterSpacing = 1.5.sp
                )
                Text(
                    text = when {
                        status.errorMessage != null -> "RETRYING"
                        status.active -> "SYNCING"
                        else -> "IDLE"
                    },
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = accent
                )
            }

            if (!status.warningMessage.isNullOrBlank()) {
                PlaylistCacheWarningBadge(
                    message = status.warningMessage,
                    compact = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Text(
                text = transferHeadline(status),
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            if (status.active || status.totalFiles > 0) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(9.dp)
                        .background(Color(0xFF1E293B), RoundedCornerShape(5.dp))
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(status.percent.coerceIn(0, 100) / 100f)
                            .fillMaxHeight()
                            .background(accent, RoundedCornerShape(5.dp))
                    )
                }
            }

            if (status.fileName.isNotBlank()) {
                Text(
                    text = status.fileName,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xFFCBD5E1),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            val detail = if (status.errorMessage != null) {
                status.statusMessage ?: "Retrying automatically."
            } else {
                status.statusMessage
            }
            if (!detail.isNullOrBlank()) {
                Text(
                    text = detail,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (status.errorMessage != null) Color(0xFFFCA5A5) else Color(0xFFCBD5E1)
                )
            }
        }
    }
}
private fun transferHeadline(status: MediaTransferStatus): String {
    if (status.errorMessage != null) return status.errorMessage
    return when {
        status.active && status.totalFiles > 0 -> {
            val bytes = if (status.totalBytes > 0L) {
                " • ${formatBytes(status.downloadedBytes)} / ${formatBytes(status.totalBytes)}"
            } else {
                ""
            }
            "Downloading Media (${status.fileIndex} of ${status.totalFiles}): " +
                "${status.percent.coerceIn(0, 100)}%$bytes"
        }
        status.totalFiles > 0 -> "Media ready • ${status.totalFiles} file(s) cached"
        else -> status.statusMessage ?: "Waiting for media"
    }
}

private fun formatBytes(bytes: Long): String {
    if (bytes <= 0L) return "0 B"
    val units = arrayOf("B", "KB", "MB", "GB")
    var value = bytes.toDouble()
    var index = 0
    while (value >= 1024.0 && index < units.lastIndex) {
        value /= 1024.0
        index += 1
    }
    return if (index == 0) {
        "$bytes B"
    } else {
        String.format(Locale.US, "%.1f %s", value, units[index])
    }
}

@Composable
fun PlaylistCacheWarningBadge(
    message: String,
    modifier: Modifier = Modifier,
    compact: Boolean = false
) {
    val paddingH = if (compact) 10.dp else 12.dp
    val paddingV = if (compact) 6.dp else 8.dp
    val fontSize = if (compact) 11.sp else 12.sp
    Surface(
        modifier = modifier,
        color = Color(0xFF422006),
        shape = RoundedCornerShape(10.dp),
        tonalElevation = 2.dp,
        shadowElevation = 2.dp
    ) {
        Text(
            text = message,
            modifier = Modifier.padding(horizontal = paddingH, vertical = paddingV),
            fontSize = fontSize,
            fontWeight = FontWeight.SemiBold,
            color = Color(0xFFFDE68A)
        )
    }
}

@Composable
fun TechnicianControlPanel(
    versionLabel: String,
    deviceLabel: String,
    message: String?,
    isBusy: Boolean,
    onExitToHome: () -> Unit,
    onForceResync: () -> Unit,
    onRemoveDeviceOwner: () -> Unit,
    onUninstall: () -> Unit,
    onClose: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF020617))
            .padding(24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(bottom = 72.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = "ADSCREEN TECHNICIAN",
                fontSize = 12.sp,
                fontWeight = FontWeight.Black,
                color = Color(0xFFF87171),
                letterSpacing = 3.sp
            )
            Text(
                text = "Technician Control Panel",
                fontSize = 28.sp,
                fontWeight = FontWeight.Black,
                color = Color.White
            )
            Text(
                text = "$versionLabel • Device ID $deviceLabel",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF93C5FD)
            )
            Text(
                text = "Master access granted. Kiosk lock, Device Owner restrictions and " +
                    "media controls are available below. USB storage stays readable.",
                fontSize = 12.sp,
                color = Color(0xFFCBD5E1)
            )

            if (!message.isNullOrBlank()) {
                Surface(
                    color = Color(0xFF0B3B2E),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text(
                        text = message,
                        modifier = Modifier.padding(12.dp),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF86EFAC)
                    )
                }
            }

            TechnicianActionButton(
                number = "1",
                title = "Stop App & Exit to Android Home",
                description = "Releases LockTask/kiosk flags, finishes every AdScreen task, and opens Android Home.",
                containerColor = Color(0xFFDC2626),
                enabled = !isBusy,
                onClick = onExitToHome
            )
            TechnicianActionButton(
                number = "2",
                title = "Force Re-Sync & Clear Media Cache",
                description = "Deletes cached media and partial downloads, then fetches the exact assigned playlist again.",
                containerColor = Color(0xFF2563EB),
                enabled = !isBusy,
                onClick = onForceResync
            )
            TechnicianActionButton(
                number = "3",
                title = "Remove Device Owner Lock",
                description = "Calls clearDeviceOwnerApp(packageName) when this app is the Device Owner.",
                containerColor = Color(0xFFD97706),
                enabled = !isBusy,
                onClick = onRemoveDeviceOwner
            )
            TechnicianActionButton(
                number = "4",
                title = "Uninstall / Delete AdScreen Player",
                description = "Opens the Android package uninstaller for com.adscreen.player.",
                containerColor = Color(0xFF7F1D1D),
                enabled = !isBusy,
                onClick = onUninstall
            )
        }

        if (isBusy) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(color = Color(0xFFFDE047))
            }
        }

        TextButton(
            onClick = onClose,
            enabled = !isBusy,
            modifier = Modifier.align(Alignment.BottomEnd)
        ) {
            Text(
                text = "Return to Player",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFFFDE047)
            )
        }
    }
}

@Composable
private fun TechnicianActionButton(
    number: String,
    title: String,
    description: String,
    containerColor: Color,
    enabled: Boolean,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 68.dp),
        shape = RoundedCornerShape(12.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = containerColor,
            contentColor = Color.White,
            disabledContainerColor = Color(0xFF1E293B),
            disabledContentColor = Color(0xFF64748B)
        )
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = number,
                fontSize = 20.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier.width(34.dp)
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Black
                )
                Text(
                    text = description,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xCCFFFFFF)
                )
            }
        }
    }
}

@Composable
fun TickerBar(config: TickerConfig, modifier: Modifier = Modifier) {
    val bg = remember(config.bgColor) { parseHexColorSafe(config.bgColor, Color(0xFF0F172A)) }
    val fg = remember(config.textColor) { parseHexColorSafe(config.textColor, Color.White) }
    // Dp/second values tuned for legibility on showroom displays.
    val velocityDp = when (config.speed) {
        "slow" -> 45.dp
        "fast" -> 140.dp
        else -> 85.dp
    }
    val velocityPxPerSecond = with(LocalDensity.current) { velocityDp.toPx() }
    val text = config.text.trim()

    val scrollPx = remember { mutableFloatStateOf(0f) }
    val textWidthPx = remember { mutableIntStateOf(0) }
    val viewportWidthPx = remember { mutableIntStateOf(0) }

    // basicMarquee() is driven by the global animator duration scale. Some
    // signage ROMs ship with that scale locked at 0, which freezes the ticker
    // forever. withFrameNanos uses real frame time and cannot be throttled by
    // "animation off" developer options.
    LaunchedEffect(text, textWidthPx.intValue, viewportWidthPx.intValue, velocityPxPerSecond) {
        val textWidth = textWidthPx.intValue.toFloat()
        val viewportWidth = viewportWidthPx.intValue.toFloat()
        if (textWidth <= 0f || viewportWidth <= 0f) return@LaunchedEffect
        val cycle = textWidth + viewportWidth
        var previousFrameNanos = 0L
        while (isActive) {
            withFrameNanos { frameNanos ->
                if (previousFrameNanos > 0L) {
                    val elapsedMs = (frameNanos - previousFrameNanos) / 1_000_000f
                    scrollPx.value = (scrollPx.value + velocityPxPerSecond * elapsedMs / 1000f) % cycle
                }
                previousFrameNanos = frameNanos
            }
        }
    }

    Box(
        modifier = modifier
            .background(bg)
            .padding(horizontal = 12.dp)
            .onSizeChanged { viewportWidthPx.intValue = it.width },
        contentAlignment = Alignment.CenterStart
    ) {
        Text(
            text = text,
            color = fg,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Visible,
            modifier = Modifier
                .onSizeChanged { textWidthPx.intValue = it.width }
                .graphicsLayer {
                    translationX = viewportWidthPx.intValue.toFloat() - scrollPx.value
                }
        )
    }
}

@Composable
fun UsbCopyProgressBanner(
    progress: com.adscreen.player.core.usb.UsbPlaylistManager.CopyProgress,
    modifier: Modifier = Modifier
) {
    val text = progress.bannerText ?: return
    val bg = when {
        progress.error != null -> Color(0xCC7F1D1D)
        progress.completed -> Color(0xCC14532D)
        else -> Color(0xCC1E3A8A)
    }
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(10.dp),
        color = bg,
        contentColor = Color.White,
        shadowElevation = 8.dp
    ) {
        Text(
            text = text,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold
        )
    }
}

@Composable
fun DiagnosticHud(
    snapshotText: String,
    usbSettings: com.adscreen.player.core.usb.UsbPlaylistManager.UsbSettings,
    usbHasPlaylist: Boolean,
    onSourceChange: (com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource) -> Unit,
    onSelectFolder: () -> Unit,
    onPhotoDurationChange: (Long) -> Unit,
    onOrientationChange: (com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode) -> Unit,
    onFitModeChange: (com.adscreen.player.core.usb.UsbPlaylistManager.FitMode) -> Unit,
    onTickerEnabledChange: (Boolean) -> Unit,
    onTickerTextChange: (String) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = Color(0xF2000000),
        contentColor = Color.White,
        shadowElevation = 10.dp
    ) {
        Column(
            modifier = Modifier
                .padding(14.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Diagnostic HUD", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                TextButton(onClick = onClose) { Text("Close", color = Color.White) }
            }
            Text(snapshotText, fontSize = 12.sp, lineHeight = 16.sp)
            Spacer(modifier = Modifier.height(4.dp))
            Text("Playback Source", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                HudChoiceButton(
                    label = "Cloud Mode",
                    selected = usbSettings.playbackSource == com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.CLOUD,
                    onClick = { onSourceChange(com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.CLOUD) }
                )
                HudChoiceButton(
                    label = "USB Pendrive Mode",
                    selected = usbSettings.playbackSource == com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB,
                    onClick = { onSourceChange(com.adscreen.player.core.usb.UsbPlaylistManager.PlaybackSource.USB) }
                )
            }
            Text(
                if (usbHasPlaylist) "USB playlist: ready" else "USB playlist: not found",
                fontSize = 11.sp,
                color = if (usbHasPlaylist) Color(0xFF86EFAC) else Color(0xFFFCA5A5)
            )
            androidx.compose.material3.OutlinedButton(onClick = onSelectFolder) {
                Text("Select USB Folder")
            }

            Text("Offline USB Settings", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Text("Photo Slide Duration", fontSize = 12.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                com.adscreen.player.core.usb.UsbPlaylistManager.PHOTO_DURATION_OPTIONS.forEach { ms ->
                    HudChoiceButton(
                        label = "${ms / 1000}s",
                        selected = usbSettings.photoDurationMs == ms,
                        onClick = { onPhotoDurationChange(ms) }
                    )
                }
            }
            Text("Orientation", fontSize = 12.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                HudChoiceButton("Portrait", usbSettings.orientation == com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode.PORTRAIT) {
                    onOrientationChange(com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode.PORTRAIT)
                }
                HudChoiceButton("Landscape", usbSettings.orientation == com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode.LANDSCAPE) {
                    onOrientationChange(com.adscreen.player.core.usb.UsbPlaylistManager.OrientationMode.LANDSCAPE)
                }
            }
            Text("Fit Mode", fontSize = 12.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                HudChoiceButton("Fit", usbSettings.fitMode == com.adscreen.player.core.usb.UsbPlaylistManager.FitMode.FIT) {
                    onFitModeChange(com.adscreen.player.core.usb.UsbPlaylistManager.FitMode.FIT)
                }
                HudChoiceButton("Fill", usbSettings.fitMode == com.adscreen.player.core.usb.UsbPlaylistManager.FitMode.FILL) {
                    onFitModeChange(com.adscreen.player.core.usb.UsbPlaylistManager.FitMode.FILL)
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Ticker Message", fontSize = 12.sp)
                androidx.compose.material3.Switch(
                    checked = usbSettings.tickerEnabled,
                    onCheckedChange = onTickerEnabledChange
                )
            }
            androidx.compose.material3.OutlinedTextField(
                value = usbSettings.tickerText,
                onValueChange = onTickerTextChange,
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                label = { Text("Ticker text") }
            )
        }
    }
}

@Composable
private fun HudChoiceButton(label: String, selected: Boolean, onClick: () -> Unit) {
    androidx.compose.material3.Button(
        onClick = onClick,
        colors = androidx.compose.material3.ButtonDefaults.buttonColors(
            containerColor = if (selected) Color(0xFF2563EB) else Color(0xFF374151),
            contentColor = Color.White
        ),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp, vertical = 6.dp)
    ) {
        Text(label, fontSize = 11.sp)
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

