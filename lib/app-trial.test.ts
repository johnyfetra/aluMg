import { describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";
const { checkTrial, deviceHash } = await import("./app-trial");

describe("essai de l'application locale", () => {
  it("le premier appel fixe le début ; une réinstallation (même appareil) le relit", async () => {
    const first = await checkTrial("android-id-1", new Date("2026-11-01T08:00:00Z"));
    const again = await checkTrial("android-id-1", new Date("2026-11-20T08:00:00Z"));
    expect(again.startedAt).toBe(first.startedAt);
    expect(again.now).toBe("2026-11-20T08:00:00.000Z");
    expect((await checkTrial("android-id-2", new Date("2026-11-20T08:00:00Z"))).startedAt).toBe("2026-11-20T08:00:00.000Z");
  });
  it("l'identifiant de l'appareil n'est pas gardé en clair", () => {
    expect(deviceHash("android-id-1")).not.toContain("android-id-1");
  });
});

const { checkLicence, licenceOn, setLicence, LICENCE_TRIAL_DAYS } = await import("./app-trial");
const { createUser } = await import("./repo");

describe("licence de l'application AluMg Devis", () => {
  it("éteinte par défaut : aucun essai n'est ouvert", async () => {
    expect(await licenceOn()).toBe(false);
    expect(await checkLicence("android-id-9")).toMatchObject({ enforced: false });
  });
  it("allumée : un mois d'essai, compté à part de l'ancien essai de 14 jours ; éteinte de nouveau, l'app redevient libre", async () => {
    const admin = (await createUser("licence-admin@alumg.local", "Admin", "x", "admin", ""))!;
    await setLicence({ id: admin, name: "Admin" }, { on: true });
    const r = await checkLicence("android-id-1", new Date("2026-12-14T08:00:00Z"));
    expect(r).toMatchObject({ enforced: true, days: LICENCE_TRIAL_DAYS, startedAt: "2026-12-14T08:00:00.000Z", expiresAt: "2027-01-13T08:00:00.000Z" });
    expect(LICENCE_TRIAL_DAYS).toBe(30);
    await setLicence({ id: admin, name: "Admin" }, { on: false });
    expect(await checkLicence("android-id-1")).toMatchObject({ enforced: false });
    expect(await checkLicence("android-id-1")).not.toHaveProperty("expiresAt"); // éteinte : aucune date d'expiration envoyée
  });
  it("durée et début réglables : une même date de départ pour tous, minuit à Madagascar", async () => {
    const admin = (await createUser("licence-admin2@alumg.local", "Admin", "x", "admin", ""))!;
    expect(await setLicence({ id: admin, name: "Admin" }, { on: true, days: 15, startsAt: "2027-01-01" })).toEqual({ on: true, days: 15, startsAt: "2027-01-01" });
    const r = await checkLicence("android-id-7", new Date("2026-12-20T08:00:00Z"));
    expect(r).toMatchObject({ enforced: true, days: 15, startedAt: "2026-12-31T21:00:00.000Z", expiresAt: "2027-01-15T21:00:00.000Z" });
    await setLicence({ id: admin, name: "Admin" }, { startsAt: null }); // retour au décompte depuis la première connexion du téléphone
    expect((await checkLicence("android-id-7")).startedAt).toBe("2026-12-20T08:00:00.000Z");
    await expect(setLicence({ id: admin, name: "Admin" }, { days: 0 })).rejects.toThrow();
    await setLicence({ id: admin, name: "Admin" }, { on: false, days: 30 });
  });
});
