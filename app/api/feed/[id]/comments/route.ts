import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse, json, limited, parseBody } from "@/lib/api";
import { addComment, FEED_STATUS } from "@/lib/feed";
import { commentInputSchema } from "@/lib/feed-model";

export async function POST(req: Request, { params }: RouteContext<"/api/feed/[id]/comments">) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  if (user.role === "admin" && !("mfa" in user && user.mfa)) return fail(403, "mfa_required"); // comme toute action de l'administration
  const blocked = await limited({ key: `comment:${user.id}`, limit: 30, windowSec: 60 });
  if (blocked) return blocked;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(404, "not_found");
  const p = await parseBody(req, commentInputSchema);
  if ("res" in p) return p.res;
  const r = await addComment(user, id, p.data);
  return r.ok ? json({ id: r.id }, 201) : fail(FEED_STATUS[r.error], r.error);
}
