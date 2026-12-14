export const CATALOGUE_EASE = [0.22, 1, 0.36, 1] as const;
export const CATALOGUE_EASE_CSS = "cubic-bezier(0.22, 1, 0.36, 1)";
export const CATALOGUE_DURATION = 0.7;
export const CATALOGUE_HOVER_DURATION = 0.2;
export const CATALOGUE_STAGGER = 0.075;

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
