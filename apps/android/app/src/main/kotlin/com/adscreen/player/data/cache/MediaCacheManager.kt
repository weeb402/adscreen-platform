package com.adscreen.player.data.cache

import android.content.Context
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import okhttp3.ConnectionSpec
import okhttp3.OkHttpClient
import java.io.File
import java.util.concurrent.TimeUnit

/**
 * Process-wide ExoPlayer disk cache. Videos streamed from storage are cached in
 * cacheDir/media_cache (500 MB LRU), which makes repeat playback resilient to a
 * temporary network drop. SimpleCache allows only one instance per directory,
 * so this object is the owner of the singleton.
 *
 * v1.3.4+: this object also owns the shared OkHttp client used for resumable
 * manifest media downloads so large MP4 transfers get a 60-second read timeout
 * while metadata calls keep the same connection pool.
 */
object MediaCacheManager {
    private const val CACHE_SIZE_BYTES = 500L * 1024 * 1024

    fun createHttpClient(): OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(180, TimeUnit.SECONDS)
        .writeTimeout(180, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .followRedirects(true)
        .followSslRedirects(true)
        // COMPATIBLE_TLS keeps Android 7.0/7.1 showroom boards on TLS 1.2 while
        // sharing the same client config across API, media download, and OTA paths.
        .connectionSpecs(
            listOf(
                ConnectionSpec.MODERN_TLS,
                ConnectionSpec.COMPATIBLE_TLS,
                ConnectionSpec.CLEARTEXT
            )
        )
        .build()

    @Volatile
    private var simpleCache: SimpleCache? = null

    @Volatile
    private var dataSourceFactory: CacheDataSource.Factory? = null

    fun getDataSourceFactory(context: Context): CacheDataSource.Factory =
        synchronized(this) {
            dataSourceFactory ?: run {
                val cacheDir = File(context.cacheDir, "media_cache").apply {
                    if (!exists()) mkdirs()
                }
                val cache = SimpleCache(
                    cacheDir,
                    LeastRecentlyUsedCacheEvictor(CACHE_SIZE_BYTES),
                    StandaloneDatabaseProvider(context.applicationContext)
                )
                val factory = CacheDataSource.Factory()
                    .setCache(cache)
                    .setUpstreamDataSourceFactory(
                        DefaultHttpDataSource.Factory()
                            .setAllowCrossProtocolRedirects(true)
                    )
                    .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)
                simpleCache = cache
                dataSourceFactory = factory
                factory
            }
        }

    fun clear() {
        synchronized(this) {
            simpleCache?.let { cache ->
                cache.keys.toList().forEach { key ->
                    cache.removeResource(key)
                }
            }
        }
    }

    fun release() {
        synchronized(this) {
            simpleCache?.release()
            simpleCache = null
            dataSourceFactory = null
        }
    }
}
