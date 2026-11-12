import { redirect } from "next/navigation";

export default function LegacyNewDeviceRedirect() {
  redirect("/client");
}
