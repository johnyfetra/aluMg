import { z } from "zod";
import { fail, isResponse, json, limited, parseBody, requireRole } from "@/lib/api";
import { confirmMfa, mfaState } from "@/lib/mfa";
import { BACKUP_RE } from "@/lib/totp";

// Double authentification des administrateurs : état (clé et QR code à ajouter dans l'application la première fois), puis validation
// d'un code de l'application ou d'un code de secours.
export async function GET() {
  const user = await requireRole("admin");
  if (isResponse(user)) return user;
  return json({ ...(await mfaState(user.id, user.email || user.phone)), done: user.mfa }, 200, { "Cache-Control": "no-store" });
}

export async function POST(req: Request) {
  const user = await requireRole("admin");
  if (isResponse(user)) return user;
  const p = await parseBody(req, z.object({ code: z.string().trim().refine((c) => /^\d{6}$/.test(c) || BACKUP_RE.test(c)) }), 1_000);
  if ("res" in p) return p.res;
  // 5 essais par quart d'heure : un code à 6 chiffres ne se devine pas
  const blocked = await limited({ key: `mfa:${user.id}`, limit: 5, windowSec: 900 });
  if (blocked) return blocked;
  const r = await confirmMfa({ id: user.id, name: user.name }, p.data.code);
  return r ? json({ ok: true, ...r }, 200, { "Cache-Control": "no-store" }) : fail(400, "bad_code");
}
