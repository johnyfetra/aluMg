import { fail, json } from "@/lib/api";
import { appAccount, appUser } from "@/lib/app-account";

// Application Android locale : compte et formule à jour, relus dès que l'app a du réseau. 401 : jeton révoqué, l'app redemande la connexion.
export async function GET(req: Request) {
  const user = await appUser(req);
  if (!user) return fail(401, "unauthorized");
  return json(await appAccount(user.id), 200, { "Cache-Control": "no-store" });
}
