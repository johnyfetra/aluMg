import { z } from "zod";
import { isResponse, json, parseBody, requireAdmin } from "@/lib/api";
import { licenceOn, setLicence } from "@/lib/app-trial";

// Interrupteur de licence de l'application AluMg Devis (tableau de bord de l'administration).
export async function GET() {
  const user = await requireAdmin();
  if (isResponse(user)) return user;
  return json({ on: await licenceOn() }, 200, { "Cache-Control": "no-store" });
}

export async function PATCH(req: Request) {
  const user = await requireAdmin();
  if (isResponse(user)) return user;
  const p = await parseBody(req, z.object({ on: z.boolean() }));
  if ("res" in p) return p.res;
  return json(await setLicence({ id: user.id, name: user.name }, p.data.on));
}
