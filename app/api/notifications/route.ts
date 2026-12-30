import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { isResponse, json, parseBody } from "@/lib/api";
import { listNotifications, markNotificationsRead, remindStaleRequests } from "@/lib/notifications";

// Site (session) et application (jeton) : mêmes notifications.
export async function GET(req: Request) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  if (user.role === "menuisier") await remindStaleRequests();
  return json(await listNotifications(user.id));
}

// Sans id : tout marquer comme lu.
export async function POST(req: Request) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const p = await parseBody(req, z.object({ id: z.uuid().optional() }));
  if ("res" in p) return p.res;
  await markNotificationsRead(user.id, p.data.id);
  return json({ ok: true });
}
