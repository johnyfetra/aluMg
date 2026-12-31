import { z } from "zod";
import { clientIp, fail, json, limited, parseBody } from "@/lib/api";
import { appAccount, createAppSession } from "@/lib/app-account";
import { appLogin } from "@/lib/app-import";

const schema = z.object({ identifier: z.string().trim().min(3).max(160), password: z.string().min(1).max(200) });

// Application Android locale (menuisier ou client) : connexion unique, qui rend un jeton (gardé par l'app) et le compte. Mêmes freins que la connexion du site.
export async function POST(req: Request) {
  const p = await parseBody(req, schema, 2_000);
  if ("res" in p) return p.res;
  const id = p.data.identifier.toLowerCase();
  const blocked = await limited({ key: `login:ip:${clientIp(req)}`, limit: 30, windowSec: 600 }, { key: `login:id:${id}`, limit: 8, windowSec: 600 });
  if (blocked) return blocked;
  const user = await appLogin(id, p.data.password, ["menuisier", "client"]);
  if (typeof user === "string") return fail(user === "invalid_credentials" ? 401 : 403, user);
  return json({ token: await createAppSession(user.id), account: await appAccount(user.id) }, 200, { "Cache-Control": "no-store" });
}
