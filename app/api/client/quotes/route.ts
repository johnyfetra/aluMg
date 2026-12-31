import { requireViewer } from "@/lib/app-account";
import { isResponse, json } from "@/lib/api";
import { listClientQuotes } from "@/lib/workflow";

export async function GET(req: Request) {
  const user = await requireViewer(req, "client");
  return isResponse(user) ? user : json(await listClientQuotes(user.id));
}
