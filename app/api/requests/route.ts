import { fail, isResponse, json, limited, parseBody, requireRole } from "@/lib/api";
import { createRequest, requestSchema } from "@/lib/workflow";

// Un client demande un devis à un menuisier de l'annuaire.
export async function POST(req: Request) {
  const user = await requireRole("client");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `req:${user.id}`, limit: 10, windowSec: 3600 }); // frein par compte : un script ne remplit pas la base
  if (blocked) return blocked;
  const p = await parseBody(req, requestSchema);
  if ("res" in p) return p.res;
  const r = await createRequest(user.id, p.data);
  if (r === "no_menuisier") return fail(404, "no_menuisier");
  if (r === "no_client") return fail(401, "unauthorized");
  if (r === "intake_empty") return fail(422, "intake_empty"); // rien de compréhensible dans la description : le client doit préciser
  return json(r, 201);
}
