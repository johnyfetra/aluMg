import { isResponse, json, parseBody, requireAdmin } from "@/lib/api";
import { licenceConfig, licenceConfigSchema, setLicence } from "@/lib/app-trial";

// Licence de l'application AluMg Devis (tableau de bord de l'administration) : interrupteur, durée de l'essai et début de son décompte.
export async function GET() {
  const user = await requireAdmin();
  if (isResponse(user)) return user;
  return json(await licenceConfig(), 200, { "Cache-Control": "no-store" });
}

export async function PATCH(req: Request) {
  const user = await requireAdmin();
  if (isResponse(user)) return user;
  const p = await parseBody(req, licenceConfigSchema.partial());
  if ("res" in p) return p.res;
  return json(await setLicence({ id: user.id, name: user.name }, p.data));
}
