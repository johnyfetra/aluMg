import { requireViewer } from "@/lib/app-account";
import { isResponse, json } from "@/lib/api";
import { aliasesOf } from "@/lib/import-learning";

// Vocabulaire appris de ce menuisier pour lire ses demandes importées (site et application, qui le garde pour le hors ligne).
export async function GET(req: Request) {
  const user = await requireViewer(req, "menuisier");
  if (isResponse(user)) return user;
  return json({ aliases: await aliasesOf(user.id) }, 200, { "Cache-Control": "private, no-store" });
}
