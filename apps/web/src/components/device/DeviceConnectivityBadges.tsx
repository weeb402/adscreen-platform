import { StandeeDevice } from "@/lib/types/saas";

type ConnectivityDevice = Pick<
  StandeeDevice,
  | "activated_at"
  | "wifi_connected"
  | "wifi_connected_at"
  | "has_internet"
  | "internet_verified_at"
>;

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString();
}

/**
 * Exact activation / Wi-Fi / internet telemetry reported by v1.5.0 standees.
 * Shared by /client cards and /admin rows so both portals read identically.
 */
export function DeviceConnectivityBadges({
  device,
  compact = false,
}: {
  device: ConnectivityDevice;
  compact?: boolean;
}) {
  const activated = formatTimestamp(device.activated_at);
  const wifiConnected = device.wifi_connected === true;
  const wifiAt = formatTimestamp(device.wifi_connected_at);
  const hasInternet = device.has_internet === true;
  const internetAt = formatTimestamp(device.internet_verified_at);

  const internetLabel = hasInternet
    ? "Verified Online"
    : wifiConnected
      ? "Wi-Fi Only (No Internet)"
      : "Offline";
  const internetTone = hasInternet
    ? "border-emerald-700/50 bg-emerald-950/40 text-emerald-300"
    : wifiConnected
      ? "border-amber-700/50 bg-amber-950/40 text-amber-300"
      : "border-neutral-700 bg-neutral-800/60 text-neutral-400";

  const rowClass = compact
    ? "text-[10px] text-neutral-400"
    : "text-[11px] text-neutral-400";

  return (
    <div className={`mt-2 flex flex-wrap gap-1.5 ${compact ? "gap-x-2 gap-y-1" : ""}`}>
      <span
        title={device.activated_at ? `Activated: ${device.activated_at}` : "Activation not reported yet"}
        className={`inline-flex items-center rounded-full border border-neutral-700 bg-neutral-950/70 px-2 py-0.5 font-semibold ${rowClass}`}
      >
        Activated: {activated || "Unknown"}
      </span>
      <span
        title={
          device.wifi_connected_at
            ? `Wi-Fi connected at: ${device.wifi_connected_at}`
            : "Wi-Fi connection time not reported yet"
        }
        className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${rowClass} ${
          wifiConnected
            ? "border-sky-700/50 bg-sky-950/40 text-sky-300"
            : "border-neutral-700 bg-neutral-800/60 text-neutral-400"
        }`}
      >
        Wi-Fi: {wifiConnected ? "Connected" : "Disconnected"}
        {wifiAt ? ` · ${wifiAt}` : ""}
      </span>
      <span
        title={
          device.internet_verified_at
            ? `Internet verified at: ${device.internet_verified_at}`
            : "No successful internet probe reported yet"
        }
        className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${rowClass} ${internetTone}`}
      >
        Internet: {internetLabel}
        {internetAt ? ` · ${internetAt}` : ""}
      </span>
    </div>
  );
}
