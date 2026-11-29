/**
 * Device enrollment statuses.
 *
 * `active` is the original pairing status. `online` is the live status written
 * whenever a paired screen successfully fetches its manifest or heartbeat.
 * Both mean the credential is enrolled and the screen is allowed to play.
 */
export const ENROLLED_DEVICE_STATUSES = ["active", "online"] as const;

export function isEnrolledDeviceStatus(status?: string | null): boolean {
  return ENROLLED_DEVICE_STATUSES.includes(
    status as (typeof ENROLLED_DEVICE_STATUSES)[number]
  );
}
