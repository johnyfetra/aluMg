import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb, schema } from "./db";

// Retour du site vers l'application AluMg Devis (PKCE, comme OAuth) : l'app garde un secret (verifier) et ouvre l'inscription du site
// avec son empreinte (challenge). Une fois le compte créé et vérifié, le site crée un code à usage unique et rouvre l'app par le lien
// mg.alumg.devis://connexion?code=… ; l'app échange code + secret contre son jeton. Le code seul ne sert à rien.
const HANDOFF_MINUTES = 10;
export const APP_SCHEME = "mg.alumg.devis";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
// base64url(SHA-256(verifier)), comme le « S256 » d'OAuth
export const challengeOf = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

export async function createHandoff(userId: string, challenge: string) {
  const code = randomBytes(24).toString("base64url");
  const db = await getDb();
  const h = schema.appHandoffs;
  await db.delete(h).where(lt(h.expiresAt, new Date())); // purge des codes périmés
  await db.insert(h).values({ codeHash: sha(code), userId, challenge, expiresAt: new Date(Date.now() + HANDOFF_MINUTES * 60_000) });
  return code;
}

// Rend l'identifiant du compte, ou null (code inconnu, périmé, déjà utilisé, ou secret faux). Le code est consommé dans tous les cas.
export async function redeemHandoff(code: string, verifier: string) {
  const db = await getDb();
  const h = schema.appHandoffs;
  const [row] = await db.delete(h).where(and(eq(h.codeHash, sha(code)), gt(h.expiresAt, new Date()))).returning();
  if (!row) return null;
  const a = Buffer.from(challengeOf(verifier));
  const b = Buffer.from(row.challenge);
  return a.length === b.length && timingSafeEqual(a, b) ? row.userId : null;
}
