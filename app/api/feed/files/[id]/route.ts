import { z } from "zod";
import { feedViewer } from "@/lib/app-account";
import { fail, isResponse } from "@/lib/api";
import { getPostAttachment } from "@/lib/feed";

export async function GET(req: Request, { params }: RouteContext<"/api/feed/files/[id]">) {
  const user = await feedViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const { id } = await params;
  const f = z.uuid().safeParse(id).success ? await getPostAttachment(user, id) : null;
  if (!f) return fail(404, "not_found");
  const inline = !new URL(req.url).searchParams.has("download");
  const headers: Record<string, string> = {
    "Content-Type": f.mime,
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; sandbox",
    "Cache-Control": "private, max-age=3600",
    "Accept-Ranges": "bytes",
  };
  // lecture par morceaux (Range) : Safari ne lit une vidéo que si le serveur sait en rendre une partie
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  const size = f.bytes.length;
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(f.bytes.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(new Uint8Array(f.bytes), { headers: { ...headers, "Content-Length": String(size) } });
}
