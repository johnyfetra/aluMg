import { and, desc, eq, gt, inArray, lt, ne, or, sql } from "drizzle-orm";
import { BRAND } from "./chat";
import { getDb, schema } from "./db";
import { draftFromPost } from "./feed-draft";
import { ADMIN_POST_MIME, type Acquaintance, type Audience, type Author, type CommentInput, POST_FILES, POST_MIME, type PostDetail, type PostInput, type PostQuote, type PostView, type QuoteStatus, type Reaction } from "./feed-model";
import { type Candidate, isLocal, rank } from "./feed-rank";
import { analyze } from "./intake";
import { imageSrc } from "./logo";
import { notifyJoiners } from "./notifications";
import { normalize } from "./calc";
import { salePrice } from "./costing";
import { workType, type Quote } from "./model";
import { getOwnProfile } from "./profiles";
import { createQuote, getSettings } from "./repo";
import { matchesMime } from "./sniff";
import { totals } from "./totals";

// Réservé aux comptes connectés (routes) ; jamais de téléphone ni d'e-mail dans ce qui est renvoyé.
type Viewer = { id: string; role: "client" | "menuisier" | "admin" };

const bytesOf = (b64: string) => Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
const cleanName = (n: string) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 120) || "fichier";
const PAGE = 20;
const WON: QuoteStatus[] = ["accepted", "in_progress", "completed"]; // un de ces devis : la demande est pourvue
const RANK_WINDOW_DAYS = 60;
const RANK_POOL = 300;
// Publics qui voient une publication selon le rôle ; l'administration voit tout.
const SEEN_BY: Record<Viewer["role"], Audience[]> = { client: ["all", "client"], menuisier: ["all", "menuisier"], admin: ["all", "client", "menuisier"] };
const visible = (viewer: Viewer) => inArray(schema.posts.audience, SEEN_BY[viewer.role]);

async function authors(ids: string[]): Promise<Map<string, Author & { verified: boolean }>> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Map();
  const db = await getDb();
  const rows = await db
    .select({ id: schema.users.id, name: schema.users.name, avatar: schema.users.avatar, role: schema.users.role, pname: schema.menuisierProfiles.displayName, logo: schema.menuisierProfiles.logo, slug: schema.menuisierProfiles.slug, city: schema.menuisierProfiles.city, verified: schema.menuisierProfiles.verified })
    .from(schema.users)
    .leftJoin(schema.menuisierProfiles, eq(schema.menuisierProfiles.userId, schema.users.id))
    .where(inArray(schema.users.id, uniq));
  return new Map<string, Author & { verified: boolean }>(rows.map((r) => {
    const joiner = r.role === "menuisier";
    // l'administration parle sous le profil de la plateforme (comme dans la messagerie), jamais sous le compte de l'administrateur
    if (r.role === "admin") return [r.id, { id: r.id, name: BRAND.name, avatar: BRAND.logo, role: r.role, slug: "", city: "", verified: true }];
    return [r.id, { id: r.id, name: (joiner && r.pname) || r.name, avatar: joiner && r.logo ? imageSrc(r.slug ?? "", "logo", r.logo) : r.avatar, role: r.role, slug: joiner ? (r.slug ?? "") : "", city: r.city ?? "", verified: !!r.verified }];
  }));
}
const ghost = (id: string) => ({ id, name: "—", avatar: "", role: "client" as const, slug: "", city: "", verified: false });

type PostRow = typeof schema.posts.$inferSelect;

async function linkedQuotes(ids: string[]) {
  if (!ids.length) return [];
  const db = await getDb();
  return db.select({ id: schema.quotes.id, postId: schema.quotes.postId, userId: schema.quotes.userId, clientId: schema.quotes.clientId, status: schema.quotes.status, number: schema.quotes.number, createdAt: schema.quotes.createdAt, data: schema.quotes.data }).from(schema.quotes).where(inArray(schema.quotes.postId, ids));
}

async function views(viewer: Viewer, rows: PostRow[]): Promise<PostView[]> {
  if (!rows.length) return [];
  const db = await getDb();
  const ids = rows.map((r) => r.id);
  const [reacts, comments, quotes, files] = await Promise.all([
    db.select({ postId: schema.postReactions.postId, kind: schema.postReactions.kind, userId: schema.postReactions.userId }).from(schema.postReactions).where(inArray(schema.postReactions.postId, ids)),
    db.select({ postId: schema.postComments.postId, n: sql<number>`count(*)::int` }).from(schema.postComments).where(inArray(schema.postComments.postId, ids)).groupBy(schema.postComments.postId),
    linkedQuotes(ids),
    db.select({ id: schema.postAttachments.id, postId: schema.postAttachments.postId, name: schema.postAttachments.name, mime: schema.postAttachments.mime, size: schema.postAttachments.size }).from(schema.postAttachments).where(inArray(schema.postAttachments.postId, ids)),
  ]);
  // une réponse compte une fois envoyée à l'auteur de la demande (un brouillon n'est vu que de son menuisier)
  const author = new Map(rows.map((r) => [r.id, r.authorId]));
  const answer = (q: (typeof quotes)[number]) => q.clientId !== null && q.clientId === author.get(q.postId!);
  const won = quotes.filter((q) => answer(q) && WON.includes(q.status as QuoteStatus));
  const who = await authors([...rows.map((r) => r.authorId), ...won.map((q) => q.userId)]);
  return rows.map((r) => {
    const rs = reacts.filter((x) => x.postId === r.id);
    const qs = quotes.filter((q) => q.postId === r.id);
    const winner = won.find((q) => q.postId === r.id);
    return {
      id: r.id, author: who.get(r.authorId) ?? ghost(r.authorId), body: r.body, items: r.items, city: r.city, at: r.createdAt.toISOString(),
      status: r.status === "closed" ? "closed" : winner ? "chosen" : "open", audience: r.audience,
      chosenBy: r.status !== "closed" && winner ? (who.get(winner.userId)?.name ?? null) : null,
      attachments: files.filter((f) => f.postId === r.id).map(({ id, name, mime, size }) => ({ id, name, mime, size })),
      reactions: rs.reduce<Record<string, number>>((m, x) => ({ ...m, [x.kind]: (m[x.kind] ?? 0) + 1 }), {}),
      mine: rs.find((x) => x.userId === viewer.id)?.kind ?? null,
      comments: comments.find((c) => c.postId === r.id)?.n ?? 0,
      quotes: new Set(qs.filter(answer).map((q) => q.userId)).size,
      myQuote: ((q) => (q ? { id: q.id, status: q.status as QuoteStatus } : null))(qs.find((q) => q.userId === viewer.id)),
      own: r.authorId === viewer.id,
    };
  });
}

function candidate(v: PostView, me: string): Candidate & { view: PostView } {
  const guided = v.items.flatMap((i) => (i.work ? [i.work] : []));
  const read = guided.length ? [] : analyze(v.body).items.map((i) => workType({ category: i.spec.category, opening: i.spec.opening ?? "coulissant", shutter: i.spec.shutter ?? "roulant" }));
  const works = [...guided, ...read];
  const sized = v.items.length ? v.items.reduce((s, i) => s + (i.measure === "onsite" || !i.width || !i.height ? 0 : i.measure === "approx" ? 0.5 : 1), 0) / v.items.length : analyze(v.body).items.some((i) => !i.assumptions.includes("size")) ? 1 : 0;
  return { view: v, at: new Date(v.at), place: `${v.city} ${v.body}`, works, sized, photos: v.attachments.filter((a) => a.mime.startsWith("image/")).length, answers: v.quotes, engagement: v.comments + Object.values(v.reactions).reduce((a, b) => a + b, 0), answered: !!v.myQuote || v.author.id === me };
}

// requests : seulement les demandes de devis des clients (sans les publications de l'équipe)
type FeedQuery = { before?: string; mine?: boolean; forYou?: boolean; offset?: number; requests?: boolean };
export type FeedPage = { items: PostView[]; next: string | null };

export async function listFeed(viewer: Viewer, q: FeedQuery = {}): Promise<FeedPage> {
  const db = await getDb();
  const requests = q.requests ? inArray(schema.posts.authorId, db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.role, "client"))) : undefined;
  if (q.forYou && viewer.role === "menuisier") {
    const since = new Date(Date.now() - RANK_WINDOW_DAYS * 864e5);
    const rows = await db.select().from(schema.posts).where(and(eq(schema.posts.status, "open"), gt(schema.posts.createdAt, since), ne(schema.posts.authorId, viewer.id), visible(viewer), requests)).orderBy(desc(schema.posts.createdAt)).limit(RANK_POOL);
    const profile = await getOwnProfile(viewer.id, "");
    const open = (await views(viewer, rows)).filter((v) => v.status === "open");
    const ranked = rank(open.map((v) => candidate(v, viewer.id)), { city: profile.city, zones: profile.zones, specialties: profile.specialties });
    const from = Math.max(0, q.offset ?? 0);
    return { items: ranked.slice(from, from + PAGE).map((c) => c.view), next: from + PAGE < ranked.length ? String(from + PAGE) : null };
  }
  const before = q.before ? new Date(q.before) : null;
  const where = and(
    before && !Number.isNaN(before.getTime()) ? lt(schema.posts.createdAt, before) : undefined,
    q.mine ? eq(schema.posts.authorId, viewer.id) : and(eq(schema.posts.status, "open"), or(visible(viewer), eq(schema.posts.authorId, viewer.id))),
    requests,
  );
  const rows = await db.select().from(schema.posts).where(where).orderBy(desc(schema.posts.createdAt)).limit(PAGE + 1);
  const page = rows.slice(0, PAGE);
  return { items: await views(viewer, page), next: rows.length > PAGE ? page[page.length - 1].createdAt.toISOString() : null };
}

function perksOf(q: Quote, since: number | null, done: number, sent: { at: Date; message: string } | undefined, postedAt: Date): NonNullable<PostQuote["perks"]> {
  return {
    warranty: q.warranty ?? 0,
    pose: (q.services ?? []).some((s) => s.kind === "pose"),
    series: [...new Set(q.lines.map((l) => l.series?.trim()).filter((s): s is string => !!s))],
    since, done,
    answeredH: sent ? Math.max(0, Math.round((sent.at.getTime() - postedAt.getTime()) / 3_600_000)) : null,
    note: sent?.message ?? "",
  };
}

export async function getPost(viewer: Viewer, id: string): Promise<PostDetail | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.posts).where(eq(schema.posts.id, id));
  if (!row || (row.authorId !== viewer.id && (row.status === "closed" || !SEEN_BY[viewer.role].includes(row.audience)))) return null;
  const [[view], quotes, comments] = await Promise.all([
    views(viewer, [row]),
    linkedQuotes([id]),
    db.select().from(schema.postComments).where(eq(schema.postComments.postId, id)).orderBy(schema.postComments.createdAt).limit(200),
  ]);
  const joiners = [...new Set(quotes.map((q) => q.userId))];
  const [who, ratings, places] = await Promise.all([
    authors([...joiners, ...comments.map((c) => c.authorId)]),
    joiners.length ? db.select({ id: schema.reviews.menuisierId, avg: sql<number>`avg(${schema.reviews.rating})::float`, n: sql<number>`count(*)::int` }).from(schema.reviews).where(inArray(schema.reviews.menuisierId, joiners)).groupBy(schema.reviews.menuisierId) : [],
    joiners.length ? db.select({ id: schema.menuisierProfiles.userId, city: schema.menuisierProfiles.city, zones: schema.menuisierProfiles.zones, since: schema.menuisierProfiles.sinceYear }).from(schema.menuisierProfiles).where(inArray(schema.menuisierProfiles.userId, joiners)) : [],
  ]);
  const [sends, done] = await Promise.all([
    quotes.length ? db.select({ quoteId: schema.quoteEvents.quoteId, at: schema.quoteEvents.createdAt, message: schema.quoteEvents.message }).from(schema.quoteEvents).where(and(inArray(schema.quoteEvents.quoteId, quotes.map((q) => q.id)), eq(schema.quoteEvents.kind, "sent"))).orderBy(schema.quoteEvents.createdAt) : [],
    joiners.length ? db.select({ id: schema.quotes.userId, n: sql<number>`count(*)::int` }).from(schema.quotes).where(and(inArray(schema.quotes.userId, joiners), eq(schema.quotes.status, "completed"))).groupBy(schema.quotes.userId) : [],
  ]);
  const own = row.authorId === viewer.id;
  // le client voit les devis qui lui ont été envoyés ; un menuisier voit le sien (même en brouillon) et, des autres, seulement qui a répondu
  const quoteList: PostQuote[] = quotes
    .filter((q) => q.userId === viewer.id || (q.clientId === row.authorId && (q.status !== "rejected" || own)))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((q) => {
      const mine = q.userId === viewer.id;
      const shown = mine || own;
      const r = ratings.find((x) => x.id === q.userId);
      const p = places.find((x) => x.id === q.userId);
      return {
        id: q.id, number: shown ? q.number : "", status: q.status as QuoteStatus, menuisier: who.get(q.userId) ?? ghost(q.userId), ttc: shown ? totals(q.data).ttc : null, delay: shown ? q.data.delay : "", at: q.createdAt.toISOString(), mine,
        rating: { avg: r ? Math.round(r.avg * 10) / 10 : 0, count: r?.n ?? 0 }, local: !!p && isLocal(`${row.city} ${row.body}`, { city: p.city, zones: p.zones, specialties: [] }),
        perks: shown ? perksOf(q.data, p?.since ?? null, done.find((d) => d.id === q.userId)?.n ?? 0, sends.find((e) => e.quoteId === q.id), row.createdAt) : null,
      };
    });
  return { ...view, quoteList, commentList: comments.map((c) => ({ id: c.id, author: who.get(c.authorId) ?? ghost(c.authorId), body: c.body, at: c.createdAt.toISOString() })) };
}

type PostResult = { ok: true; id: string } | { ok: false; error: "forbidden" | "bad_file" | "too_big" | "not_found" | "closed" | "own_post" };

export async function createPost(viewer: Viewer, input: PostInput): Promise<PostResult> {
  if (viewer.role === "menuisier") return { ok: false, error: "forbidden" };
  const mimes = viewer.role === "admin" ? ADMIN_POST_MIME : POST_MIME;
  const files = input.files.map((f) => {
    const size = bytesOf(f.data);
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    return { ok: !!mimes[f.mime]?.includes(ext) && size > 0 && size <= POST_FILES.maxFile && matchesMime(f.mime, f.data), name: cleanName(f.name), mime: f.mime, size, data: f.data };
  });
  if (files.some((f) => f.size > POST_FILES.maxFile) || files.reduce((s, f) => s + f.size, 0) > POST_FILES.maxTotal) return { ok: false, error: "too_big" };
  if (files.some((f) => !f.ok)) return { ok: false, error: "bad_file" };
  const db = await getDb();
  const items = input.items.filter((i) => Object.keys(i).length > 0);
  const [post] = await db.insert(schema.posts).values({ authorId: viewer.id, body: input.body, items, city: input.city, audience: viewer.role === "admin" ? (input.audience ?? "all") : "all" }).returning({ id: schema.posts.id });
  if (files.length) await db.insert(schema.postAttachments).values(files.map(({ name, mime, size, data }) => ({ postId: post.id, name, mime, size, data })));
  if (viewer.role === "client") await notifyJoiners(db, post.id, "feed_request", input.body);
  return { ok: true, id: post.id };
}

export async function closePost(viewer: Viewer, id: string): Promise<boolean> {
  const db = await getDb();
  const r = await db.update(schema.posts).set({ status: "closed" }).where(and(eq(schema.posts.id, id), eq(schema.posts.authorId, viewer.id))).returning({ id: schema.posts.id });
  return r.length > 0;
}

async function postRow(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(schema.posts).where(eq(schema.posts.id, id));
  return row;
}

export async function quoteForPost(viewer: Viewer & { name: string }, postId: string): Promise<PostResult> {
  if (viewer.role !== "menuisier") return { ok: false, error: "forbidden" };
  const post = await postRow(postId);
  if (!post) return { ok: false, error: "not_found" };
  if (post.authorId === viewer.id) return { ok: false, error: "own_post" };
  const db = await getDb();
  const [client] = await db.select({ name: schema.users.name, role: schema.users.role }).from(schema.users).where(eq(schema.users.id, post.authorId));
  if (!client) return { ok: false, error: "not_found" };
  if (client.role !== "client") return { ok: false, error: "forbidden" }; // publication de l'équipe AluMg : rien à chiffrer
  const [existing] = await db.select({ id: schema.quotes.id }).from(schema.quotes).where(and(eq(schema.quotes.postId, postId), eq(schema.quotes.userId, viewer.id)));
  if (existing) return { ok: true, id: existing.id };
  const [view] = await views(viewer, [post]);
  if (view.status !== "open") return { ok: false, error: "closed" };
  await getOwnProfile(viewer.id, viewer.name);
  const settings = await getSettings(viewer.id);
  const draft = draftFromPost(post.items, post.body, post.city);
  const lines = draft.lines.map((l) => { const n = normalize(l); return { ...n, unit: salePrice(n, settings) }; });
  const quote: Quote = {
    // ni téléphone ni e-mail : répondre à une demande publique ne livre pas les coordonnées du client ; le compte est désigné (accountId)
    // et le devis ne lui est rattaché qu'à l'envoi (lib/workflow.ts) : un brouillon abandonné ne s'affiche jamais chez lui
    id: crypto.randomUUID(), number: "", date: "", status: "draft", client: { name: client.name, phone: "", address: draft.address, email: "", accountId: post.authorId },
    project: (post.body.split("\n")[0] || "Demande du fil AluMg").slice(0, 200), delay: "", notes: "", lines, discount: 0, progress: 0, rev: 0,
    terms: { tva: settings.tva, deposit: settings.deposit, validityDays: settings.validityDays },
  };
  const saved = await createQuote(viewer.id, quote, { request: { message: post.body.slice(0, 1500), siteAddress: draft.address, wantedDate: "", fromFeed: true, intake: draft.intake, postId }, postId });
  return { ok: true, id: saved.id };
}

// Demande à laquelle ce menuisier peut encore répondre depuis l'application (devis fait hors ligne, rattaché à la synchronisation) :
// ouverte, publiée par un client, sans devis de sa part. null sinon.
export async function answerablePost(userId: string, postId: string) {
  const post = await postRow(postId);
  if (!post || post.authorId === userId) return null;
  const db = await getDb();
  const [[author], [existing]] = await Promise.all([
    db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, post.authorId)),
    db.select({ id: schema.quotes.id }).from(schema.quotes).where(and(eq(schema.quotes.postId, postId), eq(schema.quotes.userId, userId))),
  ]);
  if (author?.role !== "client" || existing) return null;
  const [view] = await views({ id: userId, role: "menuisier" }, [post]);
  return view.status === "open" ? { authorId: post.authorId, body: post.body } : null;
}

export async function react(viewer: Viewer, postId: string, kind: Reaction | null): Promise<boolean> {
  const post = await postRow(postId);
  if (!post || post.status === "closed" || !SEEN_BY[viewer.role].includes(post.audience)) return false;
  const db = await getDb();
  if (!kind) await db.delete(schema.postReactions).where(and(eq(schema.postReactions.postId, postId), eq(schema.postReactions.userId, viewer.id)));
  else await db.insert(schema.postReactions).values({ postId, userId: viewer.id, kind }).onConflictDoUpdate({ target: [schema.postReactions.postId, schema.postReactions.userId], set: { kind } });
  return true;
}

export async function addComment(viewer: Viewer, postId: string, input: CommentInput): Promise<PostResult> {
  const post = await postRow(postId);
  if (!post || post.status === "closed" || !SEEN_BY[viewer.role].includes(post.audience)) return { ok: false, error: "not_found" };
  const db = await getDb();
  const [c] = await db.insert(schema.postComments).values({ postId, authorId: viewer.id, body: input.body }).returning({ id: schema.postComments.id });
  return { ok: true, id: c.id };
}

// Pièce jointe d'une demande : visible de tout compte connecté tant que la demande est dans le fil (l'auteur la voit toujours).
export async function getPostAttachment(viewer: Viewer, id: string) {
  const db = await getDb();
  const [f] = await db
    .select({ name: schema.postAttachments.name, mime: schema.postAttachments.mime, data: schema.postAttachments.data, status: schema.posts.status, authorId: schema.posts.authorId, audience: schema.posts.audience })
    .from(schema.postAttachments)
    .innerJoin(schema.posts, eq(schema.posts.id, schema.postAttachments.postId))
    .where(eq(schema.postAttachments.id, id));
  if (!f || (f.authorId !== viewer.id && (f.status === "closed" || !SEEN_BY[viewer.role].includes(f.audience)))) return null;
  return { name: f.name, mime: f.mime, bytes: Buffer.from(f.data, "base64") };
}

export async function acquaintance(me: string, other: string): Promise<Acquaintance> {
  if (me === other) return "none";
  const db = await getDb();
  const rows = await db.select().from(schema.acquaintances).where(or(and(eq(schema.acquaintances.fromId, me), eq(schema.acquaintances.toId, other)), and(eq(schema.acquaintances.fromId, other), eq(schema.acquaintances.toId, me))));
  const r = rows[0];
  if (!r) return "none";
  if (r.status === "accepted") return "known";
  return r.fromId === me ? "sent" : "received";
}

// Demander à faire connaissance ; si l'autre l'avait déjà demandé, c'est accepté d'un coup.
export async function befriend(me: string, other: string): Promise<Acquaintance | null> {
  if (me === other) return null;
  const db = await getDb();
  const [u] = await db.select({ id: schema.users.id, role: schema.users.role }).from(schema.users).where(eq(schema.users.id, other));
  if (!u || u.role === "admin") return null;
  const state = await acquaintance(me, other);
  if (state === "received") {
    await db.update(schema.acquaintances).set({ status: "accepted" }).where(and(eq(schema.acquaintances.fromId, other), eq(schema.acquaintances.toId, me)));
    return "known";
  }
  if (state === "none") await db.insert(schema.acquaintances).values({ fromId: me, toId: other }).onConflictDoNothing();
  return state === "none" ? "sent" : state;
}

export async function unfriend(me: string, other: string) {
  const db = await getDb();
  await db.delete(schema.acquaintances).where(or(and(eq(schema.acquaintances.fromId, me), eq(schema.acquaintances.toId, other)), and(eq(schema.acquaintances.fromId, other), eq(schema.acquaintances.toId, me))));
}

export async function listAcquaintances(me: string): Promise<{ known: Author[]; received: Author[]; sent: Author[] }> {
  const db = await getDb();
  const rows = await db.select().from(schema.acquaintances).where(or(eq(schema.acquaintances.fromId, me), eq(schema.acquaintances.toId, me)));
  const otherOf = (r: (typeof rows)[number]) => (r.fromId === me ? r.toId : r.fromId);
  const who = await authors(rows.map(otherOf));
  const pick = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).map((r) => who.get(otherOf(r))).filter((a): a is Author & { verified: boolean } => !!a);
  return { known: pick((r) => r.status === "accepted"), received: pick((r) => r.status === "pending" && r.toId === me), sent: pick((r) => r.status === "pending" && r.fromId === me) };
}

export const FEED_STATUS: Record<Exclude<PostResult, { ok: true }>["error"], number> = { forbidden: 403, own_post: 403, bad_file: 400, too_big: 413, not_found: 404, closed: 409 };
