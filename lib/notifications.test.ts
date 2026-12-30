import { beforeAll, describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";
const { getDb, schema } = await import("./db");
const repo = await import("./repo");
const { createPost } = await import("./feed");
const { listNotifications, remindStaleRequests, resetReminderClock, REMIND_AFTER } = await import("./notifications");
const { eq, sql } = await import("drizzle-orm");

let client: string, joinerA: string, joinerB: string, suspended: string;
const kinds = async (userId: string) => (await listNotifications(userId)).items.map((n) => n.kind);

beforeAll(async () => {
  client = (await repo.createUser("lova@client.mg", "Lova", "x", "client", "", { verified: true }))!;
  joinerA = (await repo.createUser("a@atelier.mg", "Atelier A", "x", "menuisier", "", { verified: true }))!;
  joinerB = (await repo.createUser("b@atelier.mg", "Atelier B", "x", "menuisier", "", { verified: true }))!;
  suspended = (await repo.createUser("c@atelier.mg", "Atelier C", "x", "menuisier", "", { verified: true }))!;
  await (await getDb()).update(schema.users).set({ suspendedAt: new Date() }).where(eq(schema.users.id, suspended));
});

describe("demandes de devis du fil", () => {
  it("prévient tous les menuisiers actifs d'une nouvelle demande, pas le client ni un compte suspendu", async () => {
    const r = await createPost({ id: client, role: "client" }, { body: "2 fenêtres coulissantes 120 x 100", items: [], city: "Ivandry", files: [] });
    expect(r.ok).toBe(true);
    const a = (await listNotifications(joinerA)).items[0];
    expect(a).toMatchObject({ kind: "feed_request", postId: r.ok ? r.id : "", quoteId: null, message: "2 fenêtres coulissantes 120 x 100", read: false });
    expect(await kinds(joinerB)).toEqual(["feed_request"]);
    expect(await kinds(suspended)).toEqual([]);
    expect(await kinds(client)).toEqual([]);
  });

  it("relance une fois une demande restée sans devis envoyé après 24 h", async () => {
    const db = await getDb();
    await db.update(schema.posts).set({ createdAt: sql`now() - interval '25 hours'` });
    resetReminderClock();
    expect(await remindStaleRequests()).toBe(1);
    expect(await kinds(joinerA)).toEqual(["feed_reminder", "feed_request"]);
    resetReminderClock();
    expect(await remindStaleRequests()).toBe(0); // déjà relancée
  });

  it("ne relance pas une demande qui a reçu un devis envoyé, ni une demande récente", async () => {
    const db = await getDb();
    const r = await createPost({ id: client, role: "client" }, { body: "Porte vitrée", items: [], city: "", files: [] });
    const s = await createPost({ id: client, role: "client" }, { body: "Volet roulant", items: [], city: "", files: [] });
    if (!r.ok || !s.ok) throw new Error("post");
    await db.update(schema.posts).set({ createdAt: new Date(Date.now() - REMIND_AFTER - 60_000) }).where(eq(schema.posts.id, r.id));
    await db.insert(schema.quotes).values({ id: crypto.randomUUID(), userId: joinerB, number: "DV-1", status: "sent", postId: r.id, data: {} as never });
    resetReminderClock();
    expect(await remindStaleRequests()).toBe(0);
  });
});
