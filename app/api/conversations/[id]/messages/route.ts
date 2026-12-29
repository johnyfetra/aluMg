import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse, json, limited, parseBody } from "@/lib/api";
import { messageSchema, readMessages, sendMessage } from "@/lib/chat";

type Ctx = RouteContext<"/api/conversations/[id]/messages">;

// Messages de la conversation (les ouvrir les marque comme lus). ?after=<date ISO> : seulement les nouveaux.
export async function GET(req: Request, { params }: Ctx) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const { id } = await params;
  const msgs = z.uuid().safeParse(id).success ? await readMessages(user.id, id, new URL(req.url).searchParams.get("after") ?? undefined) : null;
  return msgs ? json(msgs) : fail(404, "not_found");
}

export async function POST(req: Request, { params }: Ctx) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `msg:${user.id}`, limit: 40, windowSec: 60 }); // frein par compte : un script ne remplit pas la base
  if (blocked) return blocked;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(404, "not_found");
  const p = await parseBody(req, messageSchema);
  if ("res" in p) return p.res;
  const r = await sendMessage(user.id, id, p.data);
  if (r.ok) return json(r.message, 201);
  return r.error === "not_found" ? fail(404, "not_found") : r.error === "too_big" ? fail(413, "too_big") : r.error === "blocked" ? fail(403, "blocked") : fail(400, r.error);
}
