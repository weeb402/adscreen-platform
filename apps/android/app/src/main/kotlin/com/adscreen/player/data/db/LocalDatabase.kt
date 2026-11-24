package com.adscreen.player.data.db

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.adscreen.player.data.model.EventEntry
import com.adscreen.player.data.model.PlaybackLogEntry
import com.adscreen.player.core.util.nowIso8601
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

class LocalDatabase(context: Context) : SQLiteOpenHelper(context, DATABASE_NAME, null, DATABASE_VERSION) {

    private val json = Json { ignoreUnknownKeys = true }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE events_queue (
                idempotency_key TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                payload TEXT NOT NULL,
                occurred_at TEXT NOT NULL
            );
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE playback_queue (
                idempotency_key TEXT PRIMARY KEY,
                media_id TEXT NOT NULL,
                campaign_id TEXT,
                playlist_id TEXT,
                started_at TEXT NOT NULL,
                duration_ms INTEGER NOT NULL,
                completed INTEGER NOT NULL
            );
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE manifest_cache (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                etag TEXT NOT NULL,
                json_content TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS events_queue")
        db.execSQL("DROP TABLE IF EXISTS playback_queue")
        db.execSQL("DROP TABLE IF EXISTS manifest_cache")
        onCreate(db)
    }

    fun enqueueEvent(kind: String, payload: Map<String, String> = emptyMap()) {
        val key = "ev_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(8)}"
        val values = ContentValues().apply {
            put("idempotency_key", key)
            put("kind", kind)
            put("payload", json.encodeToString(payload))
            put("occurred_at", nowIso8601())
        }
        writableDatabase.insertWithOnConflict(
            "events_queue",
            null,
            values,
            SQLiteDatabase.CONFLICT_IGNORE
        )
    }

    fun enqueuePlaybackLog(
        mediaId: String,
        campaignId: String?,
        playlistId: String?,
        startedAt: String,
        durationMs: Int,
        completed: Boolean
    ) {
        val key = "play_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(8)}"
        val values = ContentValues().apply {
            put("idempotency_key", key)
            put("media_id", mediaId)
            put("campaign_id", campaignId)
            put("playlist_id", playlistId)
            put("started_at", startedAt)
            put("duration_ms", durationMs)
            put("completed", if (completed) 1 else 0)
        }
        writableDatabase.insertWithOnConflict(
            "playback_queue",
            null,
            values,
            SQLiteDatabase.CONFLICT_IGNORE
        )
    }

    fun getPendingEvents(limit: Int = 50): List<EventEntry> {
        val list = mutableListOf<EventEntry>()
        val cursor = readableDatabase.query(
            "events_queue",
            null,
            null,
            null,
            null,
            null,
            "occurred_at ASC",
            limit.toString()
        )
        cursor.use {
            while (it.moveToNext()) {
                val key = it.getString(it.getColumnIndexOrThrow("idempotency_key"))
                val kind = it.getString(it.getColumnIndexOrThrow("kind"))
                val payloadJson = it.getString(it.getColumnIndexOrThrow("payload"))
                val occurredAt = it.getString(it.getColumnIndexOrThrow("occurred_at"))

                val payloadMap = try {
                    json.decodeFromString<Map<String, String>>(payloadJson)
                } catch (e: Exception) {
                    emptyMap()
                }

                list.add(EventEntry(key, kind, payloadMap, occurredAt))
            }
        }
        return list
    }

    fun getPendingPlaybackLogs(limit: Int = 50): List<PlaybackLogEntry> {
        val list = mutableListOf<PlaybackLogEntry>()
        val cursor = readableDatabase.query(
            "playback_queue",
            null,
            null,
            null,
            null,
            null,
            "started_at ASC",
            limit.toString()
        )
        cursor.use {
            while (it.moveToNext()) {
                val key = it.getString(it.getColumnIndexOrThrow("idempotency_key"))
                val mediaId = it.getString(it.getColumnIndexOrThrow("media_id"))
                val campaignId = it.getString(it.getColumnIndexOrThrow("campaign_id"))
                val playlistId = it.getString(it.getColumnIndexOrThrow("playlist_id"))
                val startedAt = it.getString(it.getColumnIndexOrThrow("started_at"))
                val durationMs = it.getInt(it.getColumnIndexOrThrow("duration_ms"))
                val completed = it.getInt(it.getColumnIndexOrThrow("completed")) == 1

                list.add(PlaybackLogEntry(key, mediaId, campaignId, playlistId, startedAt, durationMs, completed))
            }
        }
        return list
    }

    fun removeEvents(keys: List<String>) {
        if (keys.isEmpty()) return
        val db = writableDatabase
        db.beginTransaction()
        try {
            for (key in keys) {
                db.delete("events_queue", "idempotency_key = ?", arrayOf(key))
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun removePlaybackLogs(keys: List<String>) {
        if (keys.isEmpty()) return
        val db = writableDatabase
        db.beginTransaction()
        try {
            for (key in keys) {
                db.delete("playback_queue", "idempotency_key = ?", arrayOf(key))
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun saveCachedManifest(etag: String, jsonContent: String) {
        val values = ContentValues().apply {
            put("id", 1)
            put("etag", etag)
            put("json_content", jsonContent)
            put("updated_at", System.currentTimeMillis().toString())
        }
        writableDatabase.insertWithOnConflict(
            "manifest_cache",
            null,
            values,
            SQLiteDatabase.CONFLICT_REPLACE
        )
    }

    fun getCachedManifest(): Pair<String, String>? {
        val cursor = readableDatabase.query(
            "manifest_cache",
            arrayOf("etag", "json_content"),
            "id = 1",
            null,
            null,
            null,
            null
        )
        cursor.use {
            if (it.moveToFirst()) {
                val etag = it.getString(0)
                val jsonContent = it.getString(1)
                return Pair(etag, jsonContent)
            }
        }
        return null
    }

    fun clearCachedManifest() {
        writableDatabase.delete("manifest_cache", null, null)
    }

    /**
     * Removes event and playback rows accumulated under a previous enrollment.
     * Pairing codes and manifest state are handled separately.
     */
    fun clearTelemetryQueues() {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete("events_queue", null, null)
            db.delete("playback_queue", null, null)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    companion object {
        private const val DATABASE_NAME = "adscreen_player.db"
        private const val DATABASE_VERSION = 1
    }
}
