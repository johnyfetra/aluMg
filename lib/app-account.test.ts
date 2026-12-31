import { describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";
const repo = await import("./repo");
const { getDb, schema } = await import("./db");
const { eq } = await import("drizzle-orm");
const { appAccount, appUser, createAppSession, requireViewer, APP_FREE_QUOTES } = await import("./app-account");

const req = (token?: string) => new Request("https://alumg.test/api/app/me", { headers: token ? { authorization: `Bearer ${token}` } : {} });

describe("compte de l'application locale", () => {
  it("le jeton désigne le menuisier ; absent, faux, ou compte suspendu : refusé", async () => {
    const u = (await repo.createUser("app@ex.mg", "Rija", "h", "menuisier", "034 11 111 11", { verified: true }))!;
    const token = await createAppSession(u);
    expect(await appUser(req(token))).toMatchObject({ id: u });
    expect(await appUser(req())).toBeNull();
    expect(await appUser(req("x".repeat(43)))).toBeNull();
    await (await getDb()).update(schema.users).set({ suspendedAt: new Date() }).where(eq(schema.users.id, u));
    expect(await appUser(req(token))).toBeNull();
  });
  it("routes du fil et de la messagerie : le jeton d'un compte non vérifié est refusé, comme sur le site", async () => {
    const ok = (await repo.createUser("v@ex.mg", "Vérifié", "h", "menuisier", "034 44 444 41", { verified: true }))!;
    const ko = (await repo.createUser("nv@ex.mg", "Non vérifié", "h", "menuisier", "034 44 444 42"))!;
    expect(await requireViewer(req(await createAppSession(ok)), "menuisier")).toEqual({ id: ok, role: "menuisier" });
    expect(((await requireViewer(req(await createAppSession(ko)), "menuisier")) as Response).status).toBe(403);
    expect(((await requireViewer(req(await createAppSession(ok)), "client")) as Response).status).toBe(403);
    expect(((await requireViewer(req("y".repeat(43)), "menuisier")) as Response).status).toBe(401);
  });
  it("le jeton d'un client ouvre son espace dans l'application, jamais celui d'un administrateur", async () => {
    const c = (await repo.createUser("cl@ex.mg", "Client", "h", "client", "034 22 222 22", { verified: true }))!;
    expect(await appUser(req(await createAppSession(c)))).toMatchObject({ id: c, role: "client" });
    expect((await appAccount(c)).role).toBe("client");
    expect(await requireViewer(req(await createAppSession(c)), "client")).toEqual({ id: c, role: "client" });
    expect(((await requireViewer(req(await createAppSession(c)), "menuisier")) as Response).status).toBe(403);
    const a = (await repo.createUser("ad@ex.mg", "Admin", "h", "admin", "034 22 222 23", { verified: true }))!;
    expect(await appUser(req(await createAppSession(a)))).toBeNull();
  });
  it("compte : entête reprise du compte, formule gratuite tant que l'abonnement n'est pas en cours", async () => {
    const u = (await repo.createUser("pay@ex.mg", "Alu Sud", "h", "menuisier", "034 33 333 33", { verified: true }))!;
    const now = new Date("2026-11-28T10:00:00Z");
    const a = await appAccount(u, now);
    expect(a).toMatchObject({ name: "Alu Sud", paidUntil: null, freeQuotes: APP_FREE_QUOTES, company: { company: "Alu Sud", email: "pay@ex.mg" } });
    const db = await getDb();
    await db.update(schema.users).set({ paidUntil: new Date("2026-12-28T10:00:00Z") }).where(eq(schema.users.id, u));
    expect((await appAccount(u, now)).paidUntil).toBe("2026-12-28T10:00:00.000Z");
    await db.update(schema.users).set({ paidUntil: new Date("2026-11-01T10:00:00Z") }).where(eq(schema.users.id, u));
    expect((await appAccount(u, now)).paidUntil).toBeNull(); // échu
  });
});
