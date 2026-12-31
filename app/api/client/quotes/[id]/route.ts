import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse, json } from "@/lib/api";
import { getClientQuote } from "@/lib/workflow";

export async function GET(req: Request, { params }: RouteContext<"/api/client/quotes/[id]">) {
  const user = await requireViewer(req, "client");
  if (isResponse(user)) return user;
  const { id } = await params;
  const q = z.uuid().safeParse(id).success ? await getClientQuote(user.id, id) : null;
  return q ? json(q) : fail(404, "not_found");
}
