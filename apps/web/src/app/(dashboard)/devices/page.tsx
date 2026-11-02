import { getDevices } from "@/app/devices/actions";
import DeviceListClient from "./DeviceListClient";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  const devices = await getDevices();
  return <DeviceListClient initialDevices={devices} />;
}
