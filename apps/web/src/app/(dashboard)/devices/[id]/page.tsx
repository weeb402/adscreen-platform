import { redirect } from "next/navigation";

export default function LegacyDeviceDetailRedirect() {
  redirect("/client");
}
