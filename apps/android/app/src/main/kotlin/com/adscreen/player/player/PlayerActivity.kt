package com.adscreen.player.player

import android.annotation.SuppressLint
import android.os.Bundle
import android.os.Environment
import android.os.StatFs
import android.view.MotionEvent
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.annotation.OptIn
import androidx.compose.animation.Crossfade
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
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.adscreen.player.BuildConfig
import com.adscreen.player.core.crypto.EmergencyRecoveryVerifier
import com.adscreen.player.core.crypto.KeyStoreManager
import com.adscreen.player.core.crypto.PinVerifier
import com.adscreen.player.data.api.DeviceApiClient
import com.adscreen.player.data.cache.AssetCacheManager
import com.adscreen.player.data.db.LocalDatabase
import com.adscreen.player.data.model.EventsBatchRequest
import com.adscreen.player.data.model.HeartbeatRequest
import com.adscreen.player.data.model.ManifestItem
import com.adscreen.player.data.model.ManifestResponse
import com.adscreen.player.kiosk.KioskManager
import com.adscreen.player.ui.pairing.PairingScreen
import com.adscreen.player.ui.pin.PinExitDialog
import kotlinx.coroutines.*
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import java.io.File

class PlayerActivity : ComponentActivity() {

    private lateinit var keyStoreManager: KeyStoreManager
    private lateinit var pinVerifier: PinVerifier
    private lateinit var recoveryVerifier: EmergencyRecoveryVerifier
    private lateinit var localDb: LocalDatabase
    private lateinit var cacheManager: AssetCacheManager
    private lateinit var apiClient: DeviceApiClient
    private lateinit var kioskManager: KioskManager

    private val json = Json { ignoreUnknownKeys = true }

    // State
    private val isEnrolledState = mutableStateOf(false)
    private val isPairingLoading = mutableStateOf(false)
    private val pairingError = mutableStateOf<String?>(null)

    // Playback state
    private val activePlaylist = mutableStateListOf<ManifestItem>()
    private val currentItemIndex = mutableIntStateOf(0)
    private val isKioskActiveState = mutableStateOf(false)

    // PIN modal
    private val showPinDialog = mutableStateOf(false)
    private val pinError = mutableStateOf<String?>(null)

    // Hidden gesture: 5 corner taps in 3 seconds
    private val cornerTapTimes = mutableListOf<Long>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        keyStoreManager = KeyStoreManager(applicationContext)
        pinVerifier = PinVerifier(applicationContext)
        recoveryVerifier = EmergencyRecoveryVerifier(applicationContext)
        localDb = LocalDatabase(applicationContext)
        val okHttpClient = OkHttpClient.Builder().build()
        cacheManager = AssetCacheManager(applicationContext, okHttpClient)
        apiClient = DeviceApiClient(okHttpClient)
        kioskManager = KioskManager(applicationContext)

        kioskManager.recordAppStart()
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
                        val currentItem = playlist.getOrNull(currentIndex)

                        Box(modifier = Modifier.fillMaxSize()) {
                            if (currentItem != null) {
                                PlayerItemView(
                                    item = currentItem,
                                    cacheManager = cacheManager,
                                    onItemFinished = {
                                        advanceNextItem()
                                    }
                                )
                            } else {
                                FallbackReadyScreen()
                            }

                            // Hidden Corner Tap Target overlays (4 corners)
                            CornerTapTarget(Alignment.TopStart)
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
                        }
                    }
                }
            }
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
                activePlaylist.addAll(manifest.items)
            } catch (e: Exception) {
                // Ignore parse error on stale cache
            }
        }

        // 2. Fetch fresh manifest & sync
        syncManifest()

        // 3. Start background telemetry & heartbeat loop
        startHeartbeatLoop()

        // 4. Mark clean run after 10 seconds of stability
        lifecycleScope.launch {
            delay(10000)
            kioskManager.recordCleanRun()
        }
    }

    private fun syncManifest() {
        lifecycleScope.launch(Dispatchers.IO) {
            val serverUrl = keyStoreManager.getServerUrl()
            val deviceId = keyStoreManager.getDeviceId() ?: return@launch
            val secret = keyStoreManager.getDeviceSecret() ?: return@launch
            val lastEtag = localDb.getCachedManifest()?.first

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

                    // Download assets to cache
                    manifest.items.forEach { item ->
                        val url = item.url
                        if (!url.isNullOrBlank() && (item.type == "video" || item.type == "image")) {
                            cacheManager.downloadAsset(url, item.sha256, item.mediaId)
                        }
                    }

                    // Evict old cache items
                    val activeSha256s = manifest.items.mapNotNull { it.sha256 }.toSet()
                    cacheManager.evictLru(activeSha256s)

                    withContext(Dispatchers.Main) {
                        activePlaylist.clear()
                        activePlaylist.addAll(manifest.items)
                        currentItemIndex.intValue = 0
                    }
                }
                is DeviceApiClient.ManifestResult.NotModified -> {
                    // Cache is fresh, nothing to change
                }
                is DeviceApiClient.ManifestResult.Error -> {
                    // Offline fallback: continue playing from local cache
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
                    hbResult.onSuccess { resp ->
                        if (resp.commandsPending) {
                            processPendingCommands(serverUrl, deviceId, secret)
                        }
                    }

                    // 2. Flush pending events & playback logs
                    flushTelemetry(serverUrl, deviceId, secret)
                } catch (e: Exception) {
                    // Backoff on network error
                }
                delay(60000) // 60 seconds
            }
        }
    }

    private suspend fun processPendingCommands(serverUrl: String, deviceId: String, secret: String) {
        val cmdsResult = apiClient.fetchCommands(serverUrl, deviceId, secret)
        cmdsResult.onSuccess { commands ->
            for (cmd in commands) {
                var succeeded = true
                var msg: String? = null

                when (cmd.type) {
                    "sync_now" -> syncManifest()
                    "clear_cache" -> cacheManager.clearAll()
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
                        // Attempt reboot if DO
                    }
                    else -> {
                        succeeded = false
                        msg = "Unknown command type"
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
                startedAt = System.currentTimeMillis().toString(),
                durationMs = prevItem.durationMs,
                completed = true
            )
        }

        currentItemIndex.intValue = (currentItemIndex.intValue + 1) % activePlaylist.size
    }

    private fun onCornerTapped() {
        val now = System.currentTimeMillis()
        cornerTapTimes.add(now)
        // Keep only taps within last 3 seconds
        cornerTapTimes.removeAll { now - it > 3000 }

        if (cornerTapTimes.size >= 5) {
            cornerTapTimes.clear()
            showPinDialog.value = true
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
    private fun BoxScope.CornerTapTarget(alignment: Alignment) {
        Box(
            modifier = Modifier
                .align(alignment)
                .size(72.dp)
                .background(Color.Transparent)
        ) {
            Button(
                onClick = { onCornerTapped() },
                colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
                modifier = Modifier.fillMaxSize()
            ) {}
        }
    }
}

@OptIn(UnstableApi::class)
@Composable
fun PlayerItemView(
    item: ManifestItem,
    cacheManager: AssetCacheManager,
    onItemFinished: () -> Unit
) {
    val context = LocalContext.current

    when (item.type) {
        "video" -> {
            val cachedFile = cacheManager.getLocalFile(item.sha256)
            val videoUri = cachedFile?.let { android.net.Uri.fromFile(it) }
                ?: item.url?.let { android.net.Uri.parse(it) }

            val exoPlayer = remember(item.id, videoUri) {
                ExoPlayer.Builder(context).build().apply {
                    if (videoUri != null) {
                        setMediaItem(MediaItem.fromUri(videoUri))
                        prepare()
                        playWhenReady = true
                        addListener(object : Player.Listener {
                            override fun onPlaybackStateChanged(state: Int) {
                                if (state == Player.STATE_ENDED) {
                                    onItemFinished()
                                }
                            }
                        })
                    }
                }
            }

            DisposableEffect(exoPlayer) {
                onDispose {
                    exoPlayer.release()
                }
            }

            AndroidView(
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        player = exoPlayer
                        useController = false
                        layoutParams = FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT,
                            FrameLayout.LayoutParams.MATCH_PARENT
                        )
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        }

        "image" -> {
            val cachedFile = cacheManager.getLocalFile(item.sha256)
            val imageModel = cachedFile ?: item.url

            LaunchedEffect(item.id) {
                delay(item.durationMs.toLong().coerceAtLeast(1000L))
                onItemFinished()
            }

            AsyncImage(
                model = imageModel,
                contentDescription = item.title,
                contentScale = if (item.fitMode == "cover") ContentScale.Crop else ContentScale.Fit,
                modifier = Modifier.fillMaxSize()
            )
        }

        "website", "instagram" -> {
            val targetUrl = item.url ?: "about:blank"

            LaunchedEffect(item.id) {
                delay(item.durationMs.toLong().coerceAtLeast(1000L))
                onItemFinished()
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
            // Unknown type
            LaunchedEffect(item.id) {
                delay(3000)
                onItemFinished()
            }
            FallbackReadyScreen()
        }
    }
}

@Composable
fun FallbackReadyScreen() {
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
            fontSize = 32.sp,
            fontWeight = FontWeight.Bold,
            color = Color.White
        )
        Text(
            text = "Screen Ready for Content",
            fontSize = 16.sp,
            color = Color(0xFF818CF8),
            modifier = Modifier.padding(top = 8.dp)
        )
        Text(
            text = "Assign a playlist or campaign from your web management console.",
            fontSize = 12.sp,
            color = Color(0xFF64748B),
            modifier = Modifier.padding(top = 4.dp)
        )
    }
}
