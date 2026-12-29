import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse, json, limited, parseBody } from "@/lib/api";
import { react } from "@/lib/feed";
import { reactionInputSchema } from "@/lib/feed-model";

export async function PUT(req: Request, { params }: RouteContext<"/api/feed/[id]/reaction">) {
  const user = await requireViewer(req, "client", "menuisier");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `react:${user.id}`, limit: 120, windowSec: 60 });
  if (blocked) return blocked;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(404, "not_found");
  const p = await parseBody(req, reactionInputSchema);
  if ("res" in p) return p.res;
  return (await react(user, id, p.data.kind)) ? json({ ok: true }) : fail(404, "not_found");
}
