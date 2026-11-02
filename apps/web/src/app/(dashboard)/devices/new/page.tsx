import { getDeviceGroups } from "@/app/devices/actions";
import NewDeviceClient from "./NewDeviceClient";

export const dynamic = "force-dynamic";

export default async function NewDevicePage() {
  const groups = await getDeviceGroups();
  return <NewDeviceClient groups={groups} />;
}
