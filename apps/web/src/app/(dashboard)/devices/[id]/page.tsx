import { notFound } from "next/navigation";
import { getDeviceDetail } from "@/app/devices/actions";
import DeviceDetailClient from "./DeviceDetailClient";

export const dynamic = "force-dynamic";

export default async function DeviceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getDeviceDetail(id);

  if (!detail.device) {
    notFound();
  }

  return (
    <DeviceDetailClient
      device={detail.device}
      commands={detail.commands}
      events={detail.events}
    />
  );
}
