/**
 * Clamped linear interpolation for synchronous scroll-scrubbed MotionValues.
 * Using callback transforms avoids Chromium/Motion ScrollTimeline sticky opacity desync.
 */
export function lerpRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  const t = Math.min(1, Math.max(0, (value - inMin) / (inMax - inMin)));
  return outMin + (outMax - outMin) * t;
}
