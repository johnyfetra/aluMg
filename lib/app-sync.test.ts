import { describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";
const repo = await import("./repo");
const { syncQuote } = await import("./app-sync");
const { claimSharedQuote, getClientQuote } = await import("./workflow");

const quote = (id: string, unit = 264000) => ({
  id, number: "DV-2026-0042", date: "2026-11-26T10:00:00.000Z", status: "draft", client: { name: "Rakoto", phone: "", address: "", email: "" }, project: "", delay: "", notes: "",
  lines: [{ id: "l1", category: "fenetre", opening: "coulissant", leaves: 2, shutter: "roulant", control: "manuel", guard: "barreaudage", range: "asiatique", finish: "blanc", infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [], width: 1200, height: 1000, qty: 1, unit }],
  services: [], warranty: 12, discount: 0, progress: 0, rev: 0, terms: { tva: 0, deposit: 50, validityDays: 30 },
});

describe("partage d'un devis de l'application", () => {
  it("synchronise (même numéro, entête), rend le lien ; le premier client connecté le reçoit, les autres non", async () => {
    const m = (await repo.createUser("sync@ex.mg", "Alu Sync", "h", "menuisier", "034 51 515 15", { verified: true }))!;
    const c1 = (await repo.createUser("c1sync@ex.mg", "Hery", "h", "client", "033 51 515 15", { verified: true }))!;
    const c2 = (await repo.createUser("c2sync@ex.mg", "Noro", "h", "client", "033 52 525 25", { verified: true }))!;
    const id = "00000000-0000-4000-8000-0000000000b1";
    const r = await syncQuote(m, quote(id), { company: "Atelier Sync", logo: "" });
    expect(r).toMatchObject({ number: "DV-2026-0042" });
    if (typeof r === "string") throw new Error(r);
    expect((await repo.getSettings(m)).company).toBe("Atelier Sync");
    // seconde synchronisation : même lien, devis mis à jour
    expect(await syncQuote(m, { ...quote(id), project: "Villa" })).toMatchObject({ token: r.token });
    expect((await repo.getQuote(m, id))?.project).toBe("Villa");
    expect(await claimSharedQuote(m, r.token)).toBeNull(); // le menuisier lui-même
    expect(await claimSharedQuote(c1, r.token)).toBe(id);
    expect((await getClientQuote(c1, id))?.quote.status).toBe("sent");
    expect(await claimSharedQuote(c1, r.token)).toBe(id); // rouvert
    expect(await claimSharedQuote(c2, r.token)).toBeNull(); // déjà à un autre client
    expect(await syncQuote(m, { pas: "un devis" })).toBe("invalid");
  });
});
