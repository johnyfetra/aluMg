import { describe, expect, it } from "vitest";
import { importDraft } from "./import-draft";
import { DEFAULT_SETTINGS } from "./model";

process.env.PGLITE_DIR ??= "memory://";

describe("devis depuis une demande importée", () => {
  it("relevé : ouvrages chiffrés au tarif, points à vérifier ; texte libre : analyseur ; illisible : null", () => {
    const d = importDraft("Longueur (m) Hauteur (m)\nF1 1,65 m 1,20 m Fenêtre cuisine\nP1 1,03 m 2,04 m Porte", DEFAULT_SETTINGS)!;
    expect(d.lines.map((l) => [l.category, l.width, l.height])).toEqual([["fenetre", 1650, 1200], ["porte", 1030, 2040]]);
    expect(d.lines.every((l) => l.unit > 0)).toBe(true);
    expect(d.lines[1]).toMatchObject({ opening: "ouvrant", leaves: 1 }); // porte sans précision : battante
    expect(d.request).toMatchObject({ fromImport: true });
    expect(d.request.intake?.checks.length).toBeGreaterThan(0);
    expect(importDraft("je voudrais une porte ouvrante de 90 sur 210", DEFAULT_SETTINGS)?.lines[0]).toMatchObject({ category: "porte", width: 900, height: 2100 });
    expect(importDraft("Bonjour, merci pour votre accueil", DEFAULT_SETTINGS)).toBeNull();
  });
});

describe("enregistrement et apprentissage", async () => {
  const repo = await import("./repo");
  const { aliasesOf } = await import("./import-learning");
  const base = { number: "", date: "", status: "draft" as const, client: { name: "Rasoa", phone: "", address: "", email: "" }, project: "", delay: "", notes: "", services: [], warranty: 12, discount: 0, progress: 0, rev: 0, terms: { tva: 0, deposit: 50, validityDays: 30 } };
  it("garde le texte lu et les points à vérifier, jamais un rattachement à une demande du fil", async () => {
    const m = (await repo.createUser("imp@ex.mg", "Alu Import", "h", "menuisier", "034 81 818 18", { verified: true }))!;
    const d = importDraft("fenêtre coulissante 120 x 100", await repo.getSettings(m))!;
    const saved = await repo.createQuote(m, { ...base, id: "00000000-0000-4000-8000-0000000000f1", lines: d.lines, request: { ...d.request, postId: "00000000-0000-4000-8000-0000000000aa", fromFeed: true } });
    expect(saved.request).toEqual({ message: "fenêtre coulissante 120 x 100", siteAddress: "", wantedDate: "", fromImport: true, intake: d.request.intake });
    expect((await repo.createQuote(m, { ...base, id: "00000000-0000-4000-8000-0000000000f2", lines: d.lines, request: { message: "x", siteAddress: "", wantedDate: "" } })).request).toBeNull();
  });
  it("un repère validé par le menuisier est appris pour son compte seulement", async () => {
    const a = (await repo.createUser("learna@ex.mg", "Alu A", "h", "menuisier", "034 82 828 21", { verified: true }))!;
    const b = (await repo.createUser("learnb@ex.mg", "Alu B", "h", "menuisier", "034 82 828 22", { verified: true }))!;
    const s = await repo.getSettings(a);
    const d = importDraft("B1 1,20 m 2,10 m", s)!;
    expect(d.lines[0].category).toBe("fenetre"); // inconnu au départ : type par défaut
    await repo.createQuote(a, { ...base, id: "00000000-0000-4000-8000-0000000000e1", lines: [{ ...d.lines[0], category: "porte", opening: "ouvrant", leaves: 1 }], request: d.request });
    const learned = await aliasesOf(a);
    expect(learned).toEqual({ b: "porte" });
    expect(importDraft("B4 0,90 m 2,05 m", s, learned)!.lines[0].category).toBe("porte");
    expect(await aliasesOf(b)).toEqual({});
  });
});
