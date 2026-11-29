/**
 * Canonical proof-of-play ingestion path for the v1.5.0 Android player.
 *
 * The durable device queue posts to this route; the implementation is shared
 * with `/api/v1/player/impressions` so both paths use identical validation,
 * tenant ownership checks and event_id deduplication.
 */
export { POST } from "@/app/api/v1/player/impressions/route";

export const dynamic = "force-dynamic";
