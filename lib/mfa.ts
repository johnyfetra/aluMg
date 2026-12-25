import { eq } from "drizzle-orm";
import { type Actor, audit } from "./admin";
import { markSessionMfa } from "./auth";
import { getDb, schema } from "./db";
import { newSecret, otpauthUri, verifyCode } from "./totp";

// Double authentification des administrateurs. Premier passage : une clé est proposée (en attente) et devient active
// au premier code juste ; ensuite chaque nouvelle session demande un code de l'application d'authentification.
// Téléphone perdu : `npm run admin:create -- --email …` (accès au serveur) remet le mot de passe et la double authentification à zéro.
const u = schema.users;

export async function mfaState(userId: string, account: string) {
  const db = await getDb();
  const [row] = await db.select({ secret: u.totpSecret, pending: u.totpPending }).from(u).where(eq(u.id, userId));
  if (row?.secret) return { enrolled: true as const };
  const pending = row?.pending ?? newSecret();
  if (!row?.pending) await db.update(u).set({ totpPending: pending }).where(eq(u.id, userId));
  return { enrolled: false as const, secret: pending, uri: otpauthUri(pending, account) };
}

export async function confirmMfa(actor: Actor, code: string, now = Date.now()) {
  const db = await getDb();
  const [row] = await db.select({ secret: u.totpSecret, pending: u.totpPending, last: u.totpLastStep }).from(u).where(eq(u.id, actor.id));
  const key = row?.secret ?? row?.pending;
  if (!key) return false;
  const step = verifyCode(key, code, now, row?.secret ? row.last : null);
  if (step === null) return false;
  await db.transaction(async (tx) => {
    await tx.update(u).set({ totpSecret: key, totpPending: null, totpLastStep: step }).where(eq(u.id, actor.id));
    if (!row?.secret) await audit(tx, actor, "mfa_on", { id: actor.id, label: actor.name });
  });
  await markSessionMfa();
  return true;
}
