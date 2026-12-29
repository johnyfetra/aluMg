import { z } from "zod";
import { fail, isResponse, requireRole } from "@/lib/api";
import { getPostAttachment } from "@/lib/feed";

export async function GET(req: Request, { params }: RouteContext<"/api/feed/files/[id]">) {
  const user = await requireRole("client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const { id } = await params;
  const f = z.uuid().safeParse(id).success ? await getPostAttachment(user, id) : null;
  if (!f) return fail(404, "not_found");
  const inline = !new URL(req.url).searchParams.has("download");
  return new Response(new Uint8Array(f.bytes), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; sandbox",
      "Cache-Control": "private, max-age=3600",
      "Content-Length": String(f.bytes.length),
    },
  });
}
