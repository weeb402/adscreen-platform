import { redirect } from "next/navigation";

export default function LegacyCommandsRedirect() {
  redirect("/client");
}
