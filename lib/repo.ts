import { and, desc, eq, sql } from "drizzle-orm";
import { canon } from "./twins";
import { getDb, schema } from "./db";
import { learnFrom } from "./import-learning";
import { clientAccountById } from "./contacts";
import { notify } from "./notifications";
import { normalizePhone } from "./phone";
import { type Market, type Quote, type QuoteRequest, type Role, type Settings, editMode, withDefaults } from "./model";
import { isUniqueViolation, phoneOwner } from "./phones";

// Accès aux données, toujours borné à un utilisateur (userId) : un compte ne lit ni n'écrit les données d'un autre.

export async function getSettings(userId: string): Promise<Settings> {
  const db = await getDb();
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.userId, userId));
  return withDefaults(row?.data);
}

export async function saveSettings(userId: string, data: Settings) {
  const db = await getDb();
  await db.insert(schema.settings).values({ userId, data }).onConflictDoUpdate({ target: schema.settings.userId, set: { data } });
}

export async function listQuotes(userId: string): Promise<Quote[]> {
  const db = await getDb();
  const rows = await db.select({ data: schema.quotes.data, postId: schema.quotes.postId }).from(schema.quotes).where(eq(schema.quotes.userId, userId)).orderBy(desc(schema.quotes.createdAt));
  return rows.map(withPost);
}

// devis répondant à une demande du fil, créé avant que la demande soit gardée dans le devis : relié par la colonne
const withPost = (r: { data: Quote; postId: string | null }): Quote => (r.postId && r.data.request && !r.data.request.postId ? { ...r.data, request: { ...r.data.request, postId: r.postId } } : r.data);

export async function getQuote(userId: string, id: string) {
  const db = await getDb();
  const [row] = await db.select({ data: schema.quotes.data, postId: schema.quotes.postId }).from(schema.quotes).where(and(eq(schema.quotes.id, id), eq(schema.quotes.userId, userId)));
  return row ? withPost(row) : null;
}

// Numéro DV-AAAA-NNNN attribué de façon atomique (compteur en base) : jamais choisi par le client.
async function nextNumber(userId: string) {
  const db = await getDb();
  await db.insert(schema.settings).values({ userId }).onConflictDoNothing();
  const [{ counter }] = await db
    .update(schema.settings)
    .set({ counter: sql`${schema.settings.counter} + 1` })
    .where(eq(schema.settings.userId, userId))
    .returning({ counter: sql<number>`${schema.settings.counter} - 1` });
  return `DV-${new Date().getFullYear()}-${String(counter).padStart(4, "0")}`;
}

// Crée un devis. clientId / request ne viennent jamais du corps de la requête : seul createRequest (côté client) les renseigne.
// Un compte client choisi dans l'annuaire n'est gardé que s'il désigne bien un client actif (sinon le lien est retiré en silence).
const withValidAccount = async (q: Quote): Promise<Quote> => (q.client.accountId && !(await clientAccountById(q.client.accountId)) ? { ...q, client: { ...q.client, accountId: undefined } } : q);

export async function createQuote(userId: string, q: Quote, opts: { clientId?: string | null; request?: QuoteRequest | null; postId?: string } = {}): Promise<Quote> {
  q = await withValidAccount(q);
  const db = await getDb();
  const clientId = opts.clientId ?? null;
  const saved: Quote = {
    ...q,
    number: await nextNumber(userId),
    date: new Date().toISOString(),
    clientId,
    // devis depuis une photo : seuls le texte lu et les points à vérifier sont gardés (jamais un rattachement à une demande)
    request: opts.request ?? (q.request?.fromImport ? { message: q.request.message, siteAddress: q.request.siteAddress, wantedDate: "", fromImport: true, intake: q.request.intake } : null),
    progress: 0,
    lostReason: undefined, // posés par le serveur seulement
    changeTopic: undefined,
    lineReviews: undefined,
    taken: undefined,
    // « requested » n'existe que pour une demande de client
    status: !clientId && q.status === "requested" ? "draft" : q.status,
  };
  await db.insert(schema.quotes).values({ id: saved.id, userId, number: saved.number, status: saved.status, clientId, progress: 0, data: saved, postId: opts.postId ?? null });
  if (saved.request?.fromImport) await learnFrom(userId, saved.request.message, saved.lines).catch((e) => console.error("[alumg] exemple d'import non gardé", e));
  return saved;
}

// Ce que devient une modification du menuisier selon le statut : voir `editMode` (lib/model.ts). Un devis terminé reste figé.
// Comparaison indépendante de l'ordre des clés (le JSONB de la base les réordonne).
const content = (q: Quote) => JSON.stringify(canon([{ ...q.client, email: q.client.email ?? "" }, q.project, q.delay, q.notes, q.lines, q.discount ?? 0, q.services ?? [], q.warranty ?? 0]));

// Condition « le devis est toujours dans l'état que j'ai lu » (statut + révision) : évite qu'une écriture concurrente (décision du client,
// révision du menuisier) en écrase une autre sans bruit.
export const unchanged = (status: string, rev: number) => and(eq(schema.quotes.status, status), sql`coalesce((${schema.quotes.data}->>'rev')::int, 0) = ${rev}`);
export class StaleQuote extends Error {}

// Un avis du client porte sur un ouvrage tel qu'il l'a vu : si l'ouvrage change (ou disparaît), son avis est effacé ; les autres restent.
const keepReviews = (before: Quote, after: Quote) => {
  const kept = Object.entries(before.lineReviews ?? {}).filter(([id]) => {
    const a = before.lines.find((l) => l.id === id);
    const b = after.lines.find((l) => l.id === id);
    return !!a && !!b && JSON.stringify(canon(a)) === JSON.stringify(canon(b));
  });
  return kept.length ? Object.fromEntries(kept) : undefined;
};

export async function updateQuote(userId: string, id: string, q: Quote): Promise<Quote | null | "locked" | "incomplete"> {
  q = await withValidAccount(q);
  const existing = await getQuote(userId, id);
  if (!existing) return null;
  const mode = editMode(existing.status, !!existing.clientId);
  if (mode === "locked") return "locked";
  const changed = content(existing) !== content(q);
  // Numéro, date, conditions, client, demande et avancement ne changent jamais par cette voie.
  // Devis lié à un client : le statut ne bouge que par les actions, sauf deux cas : une demande modifiée passe en préparation,
  // et un devis accepté dont le contenu change redevient « envoyé » (le client doit valider la nouvelle version).
  let status = q.status;
  if (existing.clientId) status = existing.status === "requested" ? "draft" : existing.status === "accepted" && changed ? "sent" : existing.status;
  else if (status === "requested") status = "draft";
  const seen = !["requested", "draft"].includes(existing.status); // le client a déjà vu ce devis
  if (existing.clientId && seen && q.lines.some((l) => !(l.unit > 0))) return "incomplete"; // le client ne doit pas pouvoir accepter une ligne à 0
  // Toute modification d'un devis déjà montré est une révision : une décision prise sur l'ancienne version devient périmée.
  const revised = !!existing.clientId && seen && changed;
  const saved: Quote = { ...q, id, number: existing.number, date: existing.date, terms: existing.terms, clientId: existing.clientId ?? null, request: existing.request ?? null, progress: existing.progress ?? 0, lostReason: existing.lostReason, changeTopic: existing.changeTopic, taken: existing.taken, lineReviews: keepReviews(existing, q), rev: (existing.rev ?? 0) + (revised ? 1 : 0), status };
  const db = await getDb();
  try {
    await db.transaction(async (tx) => {
      const done = await tx.update(schema.quotes).set({ status: saved.status, data: saved }).where(and(eq(schema.quotes.id, id), eq(schema.quotes.userId, userId), unchanged(existing.status, existing.rev ?? 0))).returning({ id: schema.quotes.id });
      if (!done.length) throw new StaleQuote(); // le client a répondu (ou une autre révision est passée) entre la lecture et l'écriture
      // le client n'est prévenu que de ce qu'il voit : devis envoyé, accepté ou en chantier (en négociation ou refusé, il verra la nouvelle version à l'envoi)
      if (revised && existing.clientId) {
        await tx.insert(schema.quoteEvents).values({ quoteId: id, actorId: userId, kind: "revised", message: "", data: { rev: saved.rev, from: existing.status } });
        if (["sent", "accepted", "in_progress"].includes(existing.status)) await notify(tx, { userId: existing.clientId, quoteId: id, kind: "revised" });
      }
    });
  } catch (e) {
    if (e instanceof StaleQuote) return "locked";
    throw e;
  }
  return saved;
}

// Catalogue des fournisseurs propre à un devis (prix, longueurs, couleurs disponibles). Absent : le devis suit le catalogue général du menuisier.
// Accessible quel que soit le statut du devis : ce sont des prix d'achat internes, jamais montrés au client.
export async function getQuoteCatalog(userId: string, quoteId: string): Promise<Market | null> {
  const db = await getDb();
  const [row] = await db.select({ data: schema.quoteCatalogs.data }).from(schema.quoteCatalogs).where(and(eq(schema.quoteCatalogs.quoteId, quoteId), eq(schema.quoteCatalogs.userId, userId)));
  return row ? withDefaults({ market: row.data }).market : null;
}

export async function saveQuoteCatalog(userId: string, quoteId: string, market: Market): Promise<boolean> {
  if (!(await getQuote(userId, quoteId))) return false;
  const db = await getDb();
  await db.insert(schema.quoteCatalogs).values({ quoteId, userId, data: market }).onConflictDoUpdate({ target: schema.quoteCatalogs.quoteId, set: { data: market, updatedAt: new Date() } });
  return true;
}

export async function deleteQuoteCatalog(userId: string, quoteId: string) {
  const db = await getDb();
  await db.delete(schema.quoteCatalogs).where(and(eq(schema.quoteCatalogs.quoteId, quoteId), eq(schema.quoteCatalogs.userId, userId)));
}

// « locked » : un devis déjà entre les mains d'un client (envoyé, négocié, accepté, terminé) ne se supprime pas : il a un historique et peut avoir une évaluation.
export async function deleteQuote(userId: string, id: string): Promise<boolean | "locked"> {
  const existing = await getQuote(userId, id);
  if (!existing) return false;
  if (existing.clientId && !["requested", "draft", "rejected"].includes(existing.status)) return "locked";
  const db = await getDb();
  const r = await db.delete(schema.quotes).where(and(eq(schema.quotes.id, id), eq(schema.quotes.userId, userId))).returning({ id: schema.quotes.id });
  return r.length > 0;
}

// email facultatif (chaîne vide = aucun) ; le téléphone est normalisé (+261…) et unique. `verified` : compte déjà vérifié (démo, admin).
export async function createUser(email: string, name: string, passwordHash: string, role: Role = "client", phone = "", opts: { verified?: boolean; facebook?: string } = {}) {
  const db = await getDb();
  const norm = normalizePhone(phone);
  if (norm && (await phoneOwner(norm))) return null; // déjà le numéro d'un compte (principal ou supplémentaire)
  let u: { id: string } | undefined;
  try {
    [u] = await db
      .insert(schema.users)
      .values({ email: email.trim().toLowerCase() || null, name, passwordHash, role, phone: phone.trim(), phoneNorm: norm, facebook: opts.facebook ?? "", ...(opts.verified ? { phoneVerifiedAt: new Date() } : {}) })
      .onConflictDoNothing()
      .returning({ id: schema.users.id });
  } catch (e) {
    if (isUniqueViolation(e)) return null; // course : le numéro vient d'être ajouté à un autre compte
    throw e;
  }
  if (u && role === "menuisier") await db.insert(schema.settings).values({ userId: u.id, data: withDefaults({ company: name }) }).onConflictDoNothing(); // le nom saisi à l'inscription devient l'entête des devis
  return u?.id ?? null; // null : e-mail ou téléphone déjà utilisé
}

export async function setPasswordHash(userId: string, passwordHash: string) {
  const db = await getDb();
  await db.update(schema.users).set({ passwordHash }).where(eq(schema.users.id, userId));
}

export async function findUserById(id: string) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  return u ?? null;
}

export async function findUserByPhone(phone: string) {
  const norm = normalizePhone(phone);
  if (!norm) return null;
  const owner = await phoneOwner(norm);
  if (!owner) return null;
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, owner));
  return u ?? null;
}

// Identifiant de connexion : une adresse e-mail (contient @) ou un numéro de téléphone.
export const findUserByIdentifier = (id: string) => (id.includes("@") ? findUserByEmail(id.trim()) : findUserByPhone(id));

export async function findUserByEmail(email: string) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email.toLowerCase()));
  return u ?? null;
}
