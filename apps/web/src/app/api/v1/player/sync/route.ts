// Synchronized player manifest endpoint.
//
// The device-facing resolver lives in ../items/route so the Android player,
// web preview and this sync alias all receive identical per-screen items plus
// server_now_ms, sync_group_id and playlist_started_at_ms.
export { GET } from "../items/route";
