import { requireViewer } from "@/lib/app-account";
import { isResponse, json } from "@/lib/api";
import { unreadCount } from "@/lib/chat";
import { unreadNotifications } from "@/lib/notifications";

// Nombre total à afficher sur l'icône de l'application Android : messages non lus + notifications de devis non lues.
export async function GET(req: Request) {
  const user = await requireViewer(req, "client", "menuisier", "admin");
  if (isResponse(user)) return user;
  return json({ count: (await unreadCount(user.id)) + (user.role === "admin" ? 0 : await unreadNotifications(user.id)) });
}
