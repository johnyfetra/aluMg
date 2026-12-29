import { z } from "zod";
import { requireViewer } from "@/lib/app-account";
import { fail, isResponse } from "@/lib/api";
import { isAudioMime, isImageMime } from "@/lib/attach";
import { getAttachment } from "@/lib/chat";
import { fileResponse } from "@/lib/file-response";

// Pièce jointe d'un message : réservée aux deux participants. Photos et vocaux s'affichent dans la page (les vocaux se lisent et se parcourent
// grâce aux requêtes par plages d'octets), le reste se télécharge.
export async function GET(req: Request, { params }: RouteContext<"/api/attachments/[id]">) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  const { id } = await params;
  const f = z.uuid().safeParse(id).success ? await getAttachment(user.id, id) : null;
  if (!f) return fail(404, "not_found");
  const inline = (isImageMime(f.mime) || isAudioMime(f.mime)) && !new URL(req.url).searchParams.has("download");
  return fileResponse(req, f, inline);
}
