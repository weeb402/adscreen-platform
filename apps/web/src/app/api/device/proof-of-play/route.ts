/**
 * Backwards-compatible ingestion path. The durable Android telemetry queue
 * posts here; the implementation is shared with the canonical v1 route so
 * tenant ownership, idempotency and playback_logs writes never drift.
 */
export { POST } from "@/app/api/v1/device/proof-of-play/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
