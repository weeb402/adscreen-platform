/**
 * Legacy player impression path. All players now use the canonical v1 device
 * proof-of-play route; re-export keeps older clients on the exact same write
 * path and response contract.
 */
export { POST } from "@/app/api/v1/device/proof-of-play/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
