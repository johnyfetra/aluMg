import { z } from "zod";
import { fail, isResponse, json, limited, requireRole } from "@/lib/api";
import { FEED_STATUS, quoteForPost } from "@/lib/feed";

export async function POST(_req: Request, { params }: RouteContext<"/api/feed/[id]/quote">) {
  const user = await requireRole("menuisier");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `feedquote:${user.id}`, limit: 30, windowSec: 3600 });
  if (blocked) return blocked;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(404, "not_found");
  const r = await quoteForPost(user, id);
  return r.ok ? json({ id: r.id }) : fail(FEED_STATUS[r.error], r.error);
}
