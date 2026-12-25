import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor, audit } from "./admin";
import { getDb, schema } from "./db";

// Essai de 14 jours des versions 1.10 et antérieures de l'application Android locale (les suivantes se connectent au compte, voir lib/app-account.ts).
// Gardé tant que ces versions circulent : sans cette route, elles resteraient bloquées sur l'écran d'activation.
// Le premier appel d'un appareil fixe le début de l'essai, les suivants le relisent.
// La date vient du serveur : changer l'heure du téléphone ou réinstaller l'application ne relance rien.
export const TRIAL_DAYS = 14;
export const trialSchema = z.object({ device: z.string().trim().min(8).max(128) });
const SALT = process.env.VISIT_SALT ?? "alumg-visites";
export const deviceHash = (device: string) => createHash("sha256").update(`${SALT}|app|${device}`).digest("hex").slice(0, 40);

export async function checkTrial(device: string, now = new Date()) {
  const db = await getDb();
  const t = schema.appTrials;
  const [row] = await db
    .insert(t)
    .values({ device: deviceHash(device), startedAt: now, lastSeen: now })
    .onConflictDoUpdate({ target: t.device, set: { lastSeen: now, checks: sql`${t.checks} + 1` } })
    .returning({ startedAt: t.startedAt });
  return { startedAt: row.startedAt.toISOString(), now: now.toISOString(), days: TRIAL_DAYS };
}

// Licence de l'application AluMg Devis (1.12 et suivantes) : gratuite sans limite tant que l'équipe n'a pas activé l'interrupteur de l'administration.
// Activée : chaque appareil a `days` jours d'essai, comptés depuis `startsAt` (une même date pour tous, AAAA-MM-JJ, minuit à Madagascar) ou,
// sans date, depuis son premier contrôle en ligne ; ensuite l'abonnement du site (users.paid_until) est demandé.
// Le téléphone ne compte rien tant qu'il n'a pas reçu sa date de fin (`expiresAt`) : licence éteinte, aucune date d'expiration n'existe.
// Ligne d'essai distincte de celle des versions 1.10 (préfixe « licence| ») : un ancien essai déjà écoulé ne compte pas.
export const LICENCE_TRIAL_DAYS = 30; // un mois, durée proposée par défaut
const LICENCE_KEY = "app_licence";
const DAY = 864e5;
export const licenceConfigSchema = z.object({
  on: z.boolean(),
  days: z.number().int().min(1).max(365),
  startsAt: z.iso.date().nullable(), // null : à la première connexion de chaque téléphone
});
export type LicenceConfig = z.infer<typeof licenceConfigSchema>;
const DEFAULT_LICENCE: LicenceConfig = { on: false, days: LICENCE_TRIAL_DAYS, startsAt: null };

export async function licenceConfig(): Promise<LicenceConfig> {
  const db = await getDb();
  const [row] = await db.select({ value: schema.siteConfig.value }).from(schema.siteConfig).where(eq(schema.siteConfig.key, LICENCE_KEY));
  if (row?.value === true) return { ...DEFAULT_LICENCE, on: true }; // ancien réglage : simple interrupteur
  const parsed = licenceConfigSchema.safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_LICENCE;
}
export const licenceOn = async () => (await licenceConfig()).on;

export async function setLicence(actor: Actor, patch: Partial<LicenceConfig>) {
  const next = licenceConfigSchema.parse({ ...(await licenceConfig()), ...patch });
  const db = await getDb();
  const c = schema.siteConfig;
  await db.transaction(async (tx) => {
    await tx.insert(c).values({ key: LICENCE_KEY, value: next }).onConflictDoUpdate({ target: c.key, set: { value: next, updatedAt: new Date() } });
    await audit(tx, actor, next.on ? "licence_on" : "licence_off", { id: null, label: "AluMg Devis" }, { days: next.days, startsAt: next.startsAt });
  });
  return next;
}

// Début du décompte : la date fixée par l'équipe (minuit, heure de Madagascar), sinon le premier contrôle de l'appareil.
export const licenceStart = (cfg: Pick<LicenceConfig, "startsAt">, deviceStart: string) => (cfg.startsAt ? new Date(`${cfg.startsAt}T00:00:00+03:00`).toISOString() : deviceStart);

export async function checkLicence(device: string, now = new Date()) {
  const cfg = await licenceConfig();
  if (!cfg.on) return { enforced: false as const, now: now.toISOString() };
  const t = await checkTrial(`licence|${device}`, now);
  const startedAt = licenceStart(cfg, t.startedAt);
  return { enforced: true as const, startedAt, now: t.now, days: cfg.days, expiresAt: new Date(Date.parse(startedAt) + cfg.days * DAY).toISOString() };
}
