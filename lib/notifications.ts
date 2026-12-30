import { and, count, desc, eq, gt, inArray, isNotNull, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import { verificationRequired } from "./verify";

// Notifications du devis (voir schema.notifications). `notify` accepte la transaction en cours pour rester atomique avec l'événement.
type Db = Pick<Awaited<ReturnType<typeof getDb>>, "insert">;
export type NotifyInput = { userId: string; quoteId: string; kind: string; message?: string; lineId?: string | null };

export async function notify(db: Db, n: NotifyInput) {
  await db.insert(schema.notifications).values({ userId: n.userId, quoteId: n.quoteId, kind: n.kind, message: (n.message ?? "").slice(0, 300), lineId: n.lineId ?? null });
}

// Demande de devis du fil : tous les menuisiers actifs sont prévenus (une seule requête, quel que soit leur nombre).
const U = schema.users;
const joiners = () => and(eq(U.role, "menuisier"), isNull(U.suspendedAt), verificationRequired() ? or(isNotNull(U.phoneVerifiedAt), isNotNull(U.emailVerifiedAt)) : undefined);

export async function notifyJoiners(db: Db, postId: string, kind: "feed_request" | "feed_reminder", message: string) {
  const d = db as Awaited<ReturnType<typeof getDb>>;
  const N = schema.notifications;
  await d.execute(sql`insert into ${N} (${sql.identifier(N.userId.name)}, ${sql.identifier(N.postId.name)}, ${sql.identifier(N.kind.name)}, ${sql.identifier(N.message.name)})
    select ${U.id}, ${postId}::uuid, ${kind}, ${message.slice(0, 300)} from ${U} where ${joiners()}`);
}

// Relance : une demande de client encore ouverte, sans aucun devis envoyé 24 h après, est rappelée une fois à tous les menuisiers.
// Faite à la lecture des notifications d'un menuisier (pas de tâche planifiée à maintenir), au plus toutes les 5 minutes par instance ;
// `reminded_at` posé dans la même requête que la sélection : deux instances ne relancent jamais deux fois la même demande.
export const REMIND_AFTER = 24 * 3600_000;
const REMIND_WITHIN = 7 * 24 * 3600_000; // au-delà, la demande est trop ancienne pour être relancée
let lastSweep = 0;

export async function remindStaleRequests(now = Date.now()) {
  if (now - lastSweep < 5 * 60_000) return 0;
  lastSweep = now;
  const db = await getDb();
  const P = schema.posts, Q = schema.quotes;
  const answered = db.select({ id: Q.postId }).from(Q).where(and(isNotNull(Q.postId), notInArray(Q.status, ["draft", "requested"])));
  const clients = db.select({ id: U.id }).from(U).where(eq(U.role, "client"));
  const due = await db
    .update(P)
    .set({ remindedAt: new Date(now) })
    .where(and(eq(P.status, "open"), isNull(P.remindedAt), lt(P.createdAt, new Date(now - REMIND_AFTER)), gt(P.createdAt, new Date(now - REMIND_WITHIN)), inArray(P.authorId, clients), notInArray(P.id, answered)))
    .returning({ id: P.id, body: P.body });
  for (const p of due) await notifyJoiners(db, p.id, "feed_reminder", p.body);
  return due.length;
}

export const resetReminderClock = () => void (lastSweep = 0); // tests

export type NotificationView = { id: string; quoteId: string | null; postId: string | null; number: string; project: string; lineId: string | null; kind: string; message: string; read: boolean; at: string };

export async function listNotifications(userId: string): Promise<{ items: NotificationView[]; unread: number }> {
  const db = await getDb();
  const rows = await db
    .select({ n: schema.notifications, number: schema.quotes.number, data: schema.quotes.data })
    .from(schema.notifications)
    .leftJoin(schema.quotes, eq(schema.quotes.id, schema.notifications.quoteId))
    .where(eq(schema.notifications.userId, userId))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(40);
  const items = rows.map(({ n, number, data }) => ({ id: n.id, quoteId: n.quoteId, postId: n.postId, number: number ?? "", project: data?.project ?? "", lineId: n.lineId, kind: n.kind, message: n.message, read: !!n.readAt, at: n.createdAt.toISOString() }));
  return { items, unread: await unreadNotifications(userId) }; // compté en base : juste même au-delà des 40 dernières
}

export async function unreadNotifications(userId: string): Promise<number> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.notifications).where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt)));
  return n;
}

// Sans id : tout marquer lu. Toujours borné à l'utilisateur.
export async function markNotificationsRead(userId: string, id?: string) {
  const db = await getDb();
  const own = and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt));
  await db.update(schema.notifications).set({ readAt: new Date() }).where(id ? and(own, eq(schema.notifications.id, id)) : own);
}
