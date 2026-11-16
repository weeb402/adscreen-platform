package com.adscreen.player

import com.adscreen.player.core.update.AppUpdateManager
import com.adscreen.player.data.cache.AssetCacheManager
import com.adscreen.player.data.model.LatestManifest
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdateTest {

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun testLatestManifestParsesPublishedCamelCaseContract() {
        val payload = """
            {
              "version": "1.2.0",
              "versionCode": 3,
              "android": {
                "fileName": "adscreen-player-latest.apk",
                "sizeBytes": 15000000,
                "sha256": "abc123",
                "minOs": "Android 7.0+",
                "downloadUrl": "https://example.supabase.co/storage/v1/object/public/releases/adscreen-player-latest.apk"
              },
              "releasedAt": "2026-11-16T00:00:00.000Z"
            }
        """.trimIndent()

        val manifest = json.decodeFromString<LatestManifest>(payload)

        assertEquals("1.2.0", manifest.version)
        assertEquals(3, manifest.versionCode)
        assertEquals("adscreen-player-latest.apk", manifest.android?.fileName)
        assertEquals(15000000L, manifest.android?.sizeBytes)
        assertEquals("abc123", manifest.android?.sha256)
        assertTrue(manifest.android?.downloadUrl?.startsWith("https://") == true)
    }

    @Test
    fun testVersionCodeComparisonOnlyAcceptsStrictlyNewerPositiveReleases() {
        assertTrue(AppUpdateManager.isNewerVersion(2, 3))
        assertFalse("Current build is up to date", AppUpdateManager.isNewerVersion(3, 3))
        assertFalse("Older release must be ignored", AppUpdateManager.isNewerVersion(3, 2))
        assertFalse("Malformed zero version must be ignored", AppUpdateManager.isNewerVersion(0, 0))
        assertFalse("Negative version must be ignored", AppUpdateManager.isNewerVersion(3, -1))
    }

    @Test
    fun testMissingVersionCodeNeverTriggersUpdate() {
        val payload = """{"version":"1.2.0","android":{"downloadUrl":"https://example.com/a.apk"}}"""
        val manifest = json.decodeFromString<LatestManifest>(payload)

        assertFalse(AppUpdateManager.isNewerVersion(3, manifest.versionCode))
    }

    @Test
    fun testCacheFileNameFallsBackToMediaIdWhenSha256IsMissing() {
        assertEquals(
            "asset_5e95719a-276b-4f76-8fe4-ae633f4bd099",
            AssetCacheManager.cacheFileName(
                null,
                "5e95719a-276b-4f76-8fe4-ae633f4bd099"
            )
        )
        assertEquals(
            "asset_5e95719a-276b-4f76-8fe4-ae633f4bd099",
            AssetCacheManager.cacheFileName(
                "",
                "5e95719a-276b-4f76-8fe4-ae633f4bd099"
            )
        )
        assertEquals("deadbeef", AssetCacheManager.cacheFileName("deadbeef", "ignored-id"))
        assertNull(AssetCacheManager.cacheFileName(null, null))
        assertNull(AssetCacheManager.cacheFileName("   ", "   "))
    }
}
