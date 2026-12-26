import { and, eq, sql } from "drizzle-orm";
import { type Actor, audit } from "./admin";
import { markSessionMfa } from "./auth";
import { getDb, schema } from "./db";
import QRCode from "qrcode";
import { BACKUP_RE, backupHash, newBackupCodes, newSecret, otpauthUri, verifyCode } from "./totp";

// Double authentification des administrateurs. Premier passage : une clé est proposée (en attente) et devient active
// au premier code juste ; ensuite chaque nouvelle session demande un code de l'application d'authentification.
// Téléphone perdu : un des 10 codes de secours remis à l'activation (chacun ne sert qu'une fois), sinon
// `npm run admin:create -- --email …` (accès au serveur) remet le mot de passe et la double authentification à zéro.
const u = schema.users;

export async function mfaState(userId: string, account: string) {
  const db = await getDb();
  const [row] = await db.select({ secret: u.totpSecret, pending: u.totpPending }).from(u).where(eq(u.id, userId));
  if (row?.secret) return { enrolled: true as const };
  const pending = row?.pending ?? newSecret();
  if (!row?.pending) await db.update(u).set({ totpPending: pending }).where(eq(u.id, userId));
  const uri = otpauthUri(pending, account);
  return { enrolled: false as const, secret: pending, uri, qr: await QRCode.toString(uri, { type: "svg", margin: 2 }) };
}

// Code juste : `{ backup }` porte les codes de secours, donnés une seule fois, à l'activation. Code faux : null.
export async function confirmMfa(actor: Actor, code: string, now = Date.now()): Promise<{ backup?: string[] } | null> {
  const db = await getDb();
  if (BACKUP_RE.test(code)) {
    // code de secours : retiré de la liste dans la même requête, il ne se rejoue pas
    const h = backupHash(code);
    const used = await db.update(u).set({ totpBackup: sql`array_remove(${u.totpBackup}, ${h})` }).where(and(eq(u.id, actor.id), sql`${h} = any(${u.totpBackup})`)).returning({ id: u.id });
    if (!used.length) return null;
    await audit(db, actor, "mfa_backup", { id: actor.id, label: actor.name });
    await markSessionMfa();
    return {};
  }
  const [row] = await db.select({ secret: u.totpSecret, pending: u.totpPending, last: u.totpLastStep }).from(u).where(eq(u.id, actor.id));
  const key = row?.secret ?? row?.pending;
  if (!key) return null;
  const step = verifyCode(key, code, now, row?.secret ? row.last : null);
  if (step === null) return null;
  const backup = row?.secret ? undefined : newBackupCodes();
  await db.transaction(async (tx) => {
    await tx.update(u).set({ totpSecret: key, totpPending: null, totpLastStep: step, ...(backup && { totpBackup: backup.map(backupHash) }) }).where(eq(u.id, actor.id));
    if (backup) await audit(tx, actor, "mfa_on", { id: actor.id, label: actor.name });
  });
  await markSessionMfa();
  return { backup };
}
