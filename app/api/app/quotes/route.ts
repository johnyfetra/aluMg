import { fail, json, limited, parseBody } from "@/lib/api";
import { appUser } from "@/lib/app-account";
import { syncQuote, syncSchema } from "@/lib/app-sync";

// Application AluMg Devis : synchronise un devis avec le compte et rend son lien public à envoyer au client (voir lib/app-sync.ts).
// Corps jusqu'à 4 Mo (logo et signature de l'entête ; limite des fonctions Vercel : 4,5 Mo).
export async function POST(req: Request) {
  const user = await appUser(req);
  if (!user) return fail(401, "unauthorized");
  if (user.role !== "menuisier") return fail(403, "forbidden");
  const blocked = await limited({ key: `app-sync:${user.id}`, limit: 60, windowSec: 600 });
  if (blocked) return blocked;
  const p = await parseBody(req, syncSchema, 4_000_000);
  if ("res" in p) return p.res;
  const r = await syncQuote(user.id, p.data.quote, p.data.settings);
  if (r === "invalid") return fail(400, "invalid_body");
  if (r === "locked" || r === "incomplete") return fail(409, r);
  return json(r, 200, { "Cache-Control": "no-store" });
}
