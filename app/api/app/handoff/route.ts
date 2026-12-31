import { z } from "zod";
import { fail, isResponse, json, parseBody, requireUser } from "@/lib/api";
import { createHandoff } from "@/lib/app-handoff";

const schema = z.object({ challenge: z.string().regex(/^[\w-]{43}$/) });

// Page /retour-app du site : le menuisier ou le client connecté (compte vérifié) reçoit un code à usage unique pour rouvrir l'application.
export async function POST(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (user.role === "admin") return fail(403, "not_menuisier");
  const p = await parseBody(req, schema, 1_000);
  if ("res" in p) return p.res;
  return json({ code: await createHandoff(user.id, p.data.challenge) }, 200, { "Cache-Control": "no-store" });
}
