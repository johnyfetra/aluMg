import { isResponse, json, requireRole } from "@/lib/api";
import { listAcquaintances } from "@/lib/feed";

export async function GET() {
  const user = await requireRole("client", "menuisier");
  if (isResponse(user)) return user;
  return json(await listAcquaintances(user.id));
}
