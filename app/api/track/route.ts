import { clientIp, json, limited } from "@/lib/api";
import { recordVisit } from "@/lib/visits";

// Page vue sur le site public (navigator.sendBeacon) : aucune donnée en retour, aucun cookie posé.
export async function POST(req: Request) {
  // un visiteur fait quelques pages par minute : au-delà, c'est un robot qui écrirait en base à chaque appel
  if (await limited({ key: `track:${clientIp(req)}`, limit: 60, windowSec: 600 })) return json({ ok: true }, 202);
  await recordVisit(clientIp(req), (req.headers.get("user-agent") ?? "").slice(0, 300));
  return json({ ok: true }, 202);
}
