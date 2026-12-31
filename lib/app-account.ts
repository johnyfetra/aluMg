import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { NextResponse } from "next/server";
import { fail, requireRole } from "./api";
import type { SessionUser } from "./auth";
import { getDb, schema } from "./db";
import { getSettings } from "./repo";
import { isVerified } from "./verify";

// Compte de l'application Android locale : le menuisier se connecte une fois dans l'app, qui garde un jeton et marche ensuite hors ligne.
// Le jeton est une session ordinaire (table sessions, haché en SHA-256) : réinitialiser le mot de passe ou suspendre le compte le révoque.
// Formule gratuite : APP_FREE_QUOTES devis par mois ; un abonnement payé (users.paid_until, voir lib/billing.ts) lève la limite.
export const APP_FREE_QUOTES = 10;
const APP_SESSION_DAYS = 365;
const sha = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createAppSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const db = await getDb();
  await db.insert(schema.sessions).values({ id: sha(token), userId, expiresAt: new Date(Date.now() + APP_SESSION_DAYS * 864e5) });
  await db.insert(schema.logins).values({ userId }); // la connexion depuis l'app compte dans les statistiques de l'administration
  return token;
}

// Menuisier ou client désigné par l'en-tête « Authorization: Bearer <jeton> » : session en cours, compte actif. null sinon.
export async function appUser(req: Request) {
  const token = /^Bearer (\S{20,200})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const db = await getDb();
  const u = schema.users;
  const [row] = await db
    .select({ id: u.id, role: u.role, phoneVerifiedAt: u.phoneVerifiedAt, emailVerifiedAt: u.emailVerifiedAt })
    .from(schema.sessions)
    .innerJoin(u, eq(u.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, sha(token)), gt(schema.sessions.expiresAt, new Date()), isNull(u.suspendedAt)));
  if (!row || row.role === "admin") return null; // l'administration exige le second facteur : jamais par le jeton de l'app
  await db.update(schema.sessions).set({ lastSeenAt: new Date() }).where(eq(schema.sessions.id, sha(token)));
  return { id: row.id, role: row.role, verified: isVerified(row) };
}

// Ce que l'app garde du compte : identité, entête de devis (pour préremplir ses réglages) et formule.
export async function appAccount(userId: string, now = new Date()) {
  const db = await getDb();
  const u = schema.users;
  const [[user], s] = await Promise.all([db.select({ name: u.name, email: u.email, phone: u.phone, role: u.role, paidUntil: u.paidUntil }).from(u).where(eq(u.id, userId)), getSettings(userId)]);
  return {
    id: userId, // l'app range les devis et réglages de chaque compte à part dans le téléphone
    name: user.name,
    role: user.role === "client" ? ("client" as const) : ("menuisier" as const), // l'app montre l'espace du client ou celui du menuisier
    email: user.email ?? "",
    phone: user.phone,
    company: { company: s.company || user.name, address: s.address, phone: s.phone || user.phone, email: s.email || (user.email ?? ""), nif: s.nif, stat: s.stat },
    paidUntil: user.paidUntil && user.paidUntil > now ? user.paidUntil.toISOString() : null,
    freeQuotes: APP_FREE_QUOTES,
    now: now.toISOString(),
  };
}
export type AppAccount = Awaited<ReturnType<typeof appAccount>>;

// Route appelée par l'application AluMg Devis (jeton) ou par le site (cookie de session) : mêmes droits, le jeton vaut pour un menuisier ou un client.
export async function requireViewer(req: Request, ...roles: SessionUser["role"][]): Promise<{ id: string; role: SessionUser["role"] } | NextResponse> {
  if (!req.headers.has("authorization")) return requireRole(...roles);
  const app = await appUser(req);
  if (!app) return fail(401, "unauthorized");
  if (!app.verified) return fail(403, "unverified"); // comme le site : fil et messagerie réservés aux comptes vérifiés
  return roles.includes(app.role) ? { id: app.id, role: app.role } : fail(403, "forbidden");
}
