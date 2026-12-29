import { z } from "zod";
import { fail, isResponse, json, limited, requireRole } from "@/lib/api";
import { acquaintance, befriend, unfriend } from "@/lib/feed";

type Ctx = RouteContext<"/api/acquaintances/[userId]">;
const read = async ({ params }: Ctx) => {
  const { userId } = await params;
  return z.uuid().safeParse(userId).success ? userId : null;
};

export async function GET(_req: Request, ctx: Ctx) {
  const user = await requireRole("client", "menuisier");
  if (isResponse(user)) return user;
  const other = await read(ctx);
  return other ? json({ state: await acquaintance(user.id, other) }) : fail(404, "not_found");
}

export async function POST(_req: Request, ctx: Ctx) {
  const user = await requireRole("client", "menuisier");
  if (isResponse(user)) return user;
  const blocked = await limited({ key: `befriend:${user.id}`, limit: 50, windowSec: 3600 });
  if (blocked) return blocked;
  const other = await read(ctx);
  const state = other ? await befriend(user.id, other) : null;
  return state ? json({ state }) : fail(404, "not_found");
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await requireRole("client", "menuisier");
  if (isResponse(user)) return user;
  const other = await read(ctx);
  if (!other) return fail(404, "not_found");
  await unfriend(user.id, other);
  return json({ state: "none" });
}
