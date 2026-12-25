import { z } from "zod";
import { fail, isResponse, json, limited, parseBody, requireRole } from "@/lib/api";
import { quoteSchema } from "@/lib/model";
import { deleteQuote, getQuote, updateQuote } from "@/lib/repo";

type Ctx = RouteContext<"/api/quotes/[id]">;
const uuid = z.uuid();

export async function GET(_: Request, { params }: Ctx) {
  const user = await requireRole("menuisier");
  if (isResponse(user)) return user;
  const { id } = await params;
  const q = uuid.safeParse(id).success ? await getQuote(user.id, id) : null;
  return q ? json(q) : fail(404, "not_found");
}

export async function PUT(req: Request, { params }: Ctx) {
  const user = await requireRole("menuisier");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `quotes:w:${user.id}`, limit: 120, windowSec: 600 }); // frein par compte : un script ne remplit pas la base
  if (blocked) return blocked;
  const { id } = await params;
  const p = await parseBody(req, quoteSchema);
  if ("res" in p) return p.res;
  const saved = uuid.safeParse(id).success ? await updateQuote(user.id, id, p.data) : null;
  if (saved === "locked") return fail(409, "locked");
  if (saved === "incomplete") return fail(409, "incomplete");
  return saved ? json(saved) : fail(404, "not_found");
}

export async function DELETE(_: Request, { params }: Ctx) {
  const user = await requireRole("menuisier");
  if (isResponse(user)) return user;
  const { id } = await params;
  const done = uuid.safeParse(id).success ? await deleteQuote(user.id, id) : false;
  if (done === "locked") return fail(409, "locked");
  return done ? json({ ok: true }) : fail(404, "not_found");
}
