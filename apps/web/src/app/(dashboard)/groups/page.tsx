import { getDeviceGroups } from "@/app/devices/actions";
import GroupClientView from "./GroupClientView";

export const dynamic = "force-dynamic";

export default async function GroupsPage() {
  const groups = await getDeviceGroups();
  return <GroupClientView initialGroups={groups} />;
}
