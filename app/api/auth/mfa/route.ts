import { z } from "zod";
import { fail, isResponse, json, limited, parseBody, requireRole } from "@/lib/api";
import { confirmMfa, mfaState } from "@/lib/mfa";

// Double authentification des administrateurs : état (clé à ajouter dans l'application la première fois), puis validation d'un code.
export async function GET() {
  const user = await requireRole("admin");
  if (isResponse(user)) return user;
  return json({ ...(await mfaState(user.id, user.email || user.phone)), done: user.mfa }, 200, { "Cache-Control": "no-store" });
}

export async function POST(req: Request) {
  const user = await requireRole("admin");
  if (isResponse(user)) return user;
  const p = await parseBody(req, z.object({ code: z.string().trim().regex(/^\d{6}$/) }), 1_000);
  if ("res" in p) return p.res;
  // 5 essais par quart d'heure : un code à 6 chiffres ne se devine pas
  const blocked = await limited({ key: `mfa:${user.id}`, limit: 5, windowSec: 900 });
  if (blocked) return blocked;
  return (await confirmMfa({ id: user.id, name: user.name }, p.data.code)) ? json({ ok: true }) : fail(400, "bad_code");
}
