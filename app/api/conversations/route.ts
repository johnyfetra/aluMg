import { requireViewer } from "@/lib/app-account";
import { fail, isResponse, json, limited, parseBody } from "@/lib/api";
import { listConversations, startConversation, startSchema } from "@/lib/chat";

export async function GET(req: Request) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  return isResponse(user) ? user : json(await listConversations(user.id));
}

// Ouvre (ou retrouve) la conversation avec un menuisier publié (client), avec un client qui a demandé un devis (menuisier) ou, pour l'administration, avec n'importe quel client ou menuisier.
export async function POST(req: Request) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `conv:${user.id}`, limit: 20, windowSec: 600 }); // frein par compte : un script ne remplit pas la base
  if (blocked) return blocked;
  const p = await parseBody(req, startSchema);
  if ("res" in p) return p.res;
  const r = await startConversation(user, p.data);
  return r.ok ? json({ id: r.id }) : fail(r.error === "not_found" ? 404 : 403, r.error);
}
