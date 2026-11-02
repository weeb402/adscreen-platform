import { getAllCommands } from "@/app/commands/actions";
import CommandCenterClient from "./CommandCenterClient";

export const dynamic = "force-dynamic";

export default async function CommandsPage() {
  const commands = await getAllCommands();
  return <CommandCenterClient initialCommands={commands} />;
}
