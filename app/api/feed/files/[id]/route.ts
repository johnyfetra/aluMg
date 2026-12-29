import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse } from "@/lib/api";
import { getPostAttachment } from "@/lib/feed";
import { fileResponse } from "@/lib/file-response";

export async function GET(req: Request, { params }: RouteContext<"/api/feed/files/[id]">) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const { id } = await params;
  const f = z.uuid().safeParse(id).success ? await getPostAttachment(user, id) : null;
  if (!f) return fail(404, "not_found");
  return fileResponse(req, f, !new URL(req.url).searchParams.has("download"));
}
