import { requireViewer } from "@/lib/app-account";
import { BODY_LIMIT_FILES, fail, isResponse, json, limited, parseBody, requireRole } from "@/lib/api";
import { createPost, FEED_STATUS, listFeed } from "@/lib/feed";
import { postInputSchema } from "@/lib/feed-model";

// ?before=<date ISO>, ?mine=1, ?forYou=1&offset=<rang> (menuisier, par pertinence), ?requests=1 (demandes de clients seulement).
export async function GET(req: Request) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const q = new URL(req.url).searchParams;
  return json(await listFeed(user, { before: q.get("before") ?? undefined, mine: q.has("mine"), forYou: q.has("forYou"), offset: Number(q.get("offset")) || 0, requests: q.has("requests") }));
}

export async function POST(req: Request) {
  // client depuis l'application (jeton) ou le site ; l'administration, seulement par le site
  const user = req.headers.has("authorization") ? await requireViewer(req, "client") : await requireRole("client", "admin");
  if (isResponse(user)) return user;
  if (user.role === "admin" && !("mfa" in user && user.mfa)) return fail(403, "mfa_required"); // comme toute action de l'administration
  const blocked = await limited({ key: `post:${user.id}`, limit: 10, windowSec: 3600 });
  if (blocked) return blocked;
  const p = await parseBody(req, postInputSchema, BODY_LIMIT_FILES);
  if ("res" in p) return p.res;
  const r = await createPost(user, p.data);
  return r.ok ? json({ id: r.id }, 201) : fail(FEED_STATUS[r.error], r.error);
}
