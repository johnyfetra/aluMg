import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse, json, limited, parseBody } from "@/lib/api";
import { dataImage } from "@/lib/image-schema";
import { itemsOf, readPhoto, transcript } from "@/lib/photo-quote";

// Photo (croquis, note, liste) → ouvrages et texte lu, pour préparer un devis (site ou application, menuisier).
// Le brouillon est construit chez le menuisier (lib/feed-draft.ts) : rien n'est enregistré ici.
const schema = z.object({ image: dataImage(4_000_000) });

export async function POST(req: Request) {
  const user = await requireViewer(req, "menuisier");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `photo:${user.id}`, limit: 30, windowSec: 3600 }); // chaque lecture coûte un appel au modèle
  if (blocked) return blocked;
  const p = await parseBody(req, schema, 4_200_000);
  if ("res" in p) return p.res;
  try {
    const r = await readPhoto(p.data.image);
    const items = itemsOf(r);
    const text = transcript(r);
    if (!items.length && !text) return fail(422, "unreadable");
    return json({ items, text }, 200, { "Cache-Control": "no-store" });
  } catch (e) {
    return fail((e as Error).message === "unreadable" ? 422 : 503, (e as Error).message === "unreadable" ? "unreadable" : "ai_unavailable");
  }
}
