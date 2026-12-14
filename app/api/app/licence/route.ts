import { clientIp, json, limited, parseBody } from "@/lib/api";
import { checkLicence, trialSchema } from "@/lib/app-trial";

// Application AluMg Devis : interrupteur de licence de l'équipe et, s'il est activé, début de l'essai de cet appareil. Appelé dès que l'app a du réseau.
export async function POST(req: Request) {
  const p = await parseBody(req, trialSchema, 1_000);
  if ("res" in p) return p.res;
  const blocked = await limited({ key: `app-licence:${clientIp(req)}`, limit: 60, windowSec: 3600 });
  if (blocked) return blocked;
  return json(await checkLicence(p.data.device), 200, { "Cache-Control": "no-store" });
}
