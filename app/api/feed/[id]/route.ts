import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse, json, requireRole } from "@/lib/api";
import { closePost, getPost } from "@/lib/feed";

type Ctx = RouteContext<"/api/feed/[id]">;

export async function GET(req: Request, { params }: Ctx) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const { id } = await params;
  const post = z.uuid().safeParse(id).success ? await getPost(user, id) : null;
  return post ? json(post) : fail(404, "not_found");
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await requireRole("client", "admin"); // chacun retire seulement ses propres publications (closePost)
  if (isResponse(user)) return user;
  const { id } = await params;
  return z.uuid().safeParse(id).success && (await closePost(user, id)) ? json({ ok: true }) : fail(404, "not_found");
}
