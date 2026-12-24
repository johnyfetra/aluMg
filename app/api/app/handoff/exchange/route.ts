import { z } from "zod";
import { clientIp, fail, json, limited, parseBody } from "@/lib/api";
import { appAccount, createAppSession } from "@/lib/app-account";
import { redeemHandoff } from "@/lib/app-handoff";

const schema = z.object({ code: z.string().regex(/^[\w-]{32}$/), verifier: z.string().regex(/^[\w-]{43,128}$/) });

// Application AluMg Devis rouverte par le site : code à usage unique + secret de l'app contre le jeton et le compte (comme /api/app/login).
export async function POST(req: Request) {
  const p = await parseBody(req, schema, 1_000);
  if ("res" in p) return p.res;
  const blocked = await limited({ key: `handoff:ip:${clientIp(req)}`, limit: 30, windowSec: 600 });
  if (blocked) return blocked;
  const userId = await redeemHandoff(p.data.code, p.data.verifier);
  if (!userId) return fail(401, "invalid_code");
  return json({ token: await createAppSession(userId), account: await appAccount(userId) }, 200, { "Cache-Control": "no-store" });
}
