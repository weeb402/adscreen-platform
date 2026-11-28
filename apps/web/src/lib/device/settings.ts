/**
 * Canonical device display settings.
 *
 * `is_muted` is the legacy column (default true). New deployments use the
 * canonical `muted` column (default false). Reading both keeps mixed-schema
 * deployments consistent while the migration rolls out.
 */
export function resolveDeviceMuted(row: {
  muted?: boolean | null;
  is_muted?: boolean | null;
} | null): boolean {
  if (typeof row?.muted === "boolean") return row.muted;
  if (typeof row?.is_muted === "boolean") return row.is_muted;
  return false;
}
