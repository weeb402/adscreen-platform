package com.adscreen.player.data.cache

import android.content.Context
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import java.io.File

/**
 * Process-wide ExoPlayer disk cache. Videos streamed from storage are cached in
 * cacheDir/media_cache (2 GB LRU), which makes repeat playback resilient to a
 * temporary network drop. SimpleCache allows only one instance per directory,
 * so this object is the owner of the singleton.
 */
object MediaCacheManager {
    private const val CACHE_SIZE_BYTES = 2L * 1024 * 1024 * 1024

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
