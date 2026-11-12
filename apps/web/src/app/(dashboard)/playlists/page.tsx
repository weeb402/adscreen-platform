import { redirect } from "next/navigation";

export default function LegacyPlaylistsRedirect() {
  redirect("/client");
}
