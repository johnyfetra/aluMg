import { describe, expect, it } from "vitest";
import { cutList } from "./calc";
import { costLine } from "./costing";
import { DEFAULT_SETTINGS, type Line, lineSchema } from "./model";
import { extrasCost, procure } from "./procure";
import { allPieces } from "./calc";
import { profileSystemSchema, rulesOf, SYSTEM_TEMPLATES, systemParts } from "./systems";

const base: Line = lineSchema.parse({
  id: "l1", category: "fenetre", opening: "coulissant", leaves: 2, shutter: "roulant", control: "manuel", guard: "barreaudage", range: "asiatique", finish: "blanc",
  infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [], width: 1500, height: 1200, qty: 1, unit: 0,
});

describe("gammes du menuisier : débit exact par formules", () => {
  it("le modèle coulissant redonne exactement le débit générique (aucune régression)", () => {
    const sys = SYSTEM_TEMPLATES.coulissant("g1", "K56");
    const own = cutList({ ...base, sys: rulesOf(sys) });
    const gen = cutList(base);
    expect(own.pieces.map((p) => [p.len, p.qty])).toEqual(gen.pieces.map((p) => [p.len, p.qty]));
    expect(own.glass).toEqual(gen.glass);
  });

  it("formule de l'atelier : bâti L - 45 coupé à 45°, demi-millimètre, variables en chaîne, élément impossible signalé", () => {
    const r = {
      id: "mgi", name: "MGI 50", acc: [],
      vars: [{ name: "LV", f: "(L - 45 + (N - 1) * 32,5) / N" }, { name: "HV", f: "H - 45 - 37" }],
      cuts: [
        { ref: "MG5001", element: "Bâti", len: "L - 45", qty: "2", angle: "45" as const },
        { ref: "MG5002", element: "Ouvrant", len: "LV", qty: "2 * N", angle: "90" as const },
        { ref: "MG5003", element: "Renfort", len: "H - 2000", qty: "1", angle: "90" as const },
      ],
      fills: [{ kind: "glass" as const, label: "Vitrage", w: "LV - 61", h: "HV - 61", qty: "N" }],
    };
    const s = systemParts(r, { width: 1500, height: 1200, leaves: 2 });
    expect(s.pieces).toEqual([
      { ref: "MG5001", element: "Bâti", angle: "45", len: 1455, qty: 2 },
      { ref: "MG5002", element: "Ouvrant", angle: "90", len: 744, qty: 4 }, // (1500 - 45 + 32,5) / 2 = 743,75 → au demi-millimètre le plus proche
    ]);
    expect(s.glass).toEqual([{ w: 683, h: 1057, qty: 2 }]);
    expect(systemParts({ ...r, cuts: [{ ...r.cuts[0], len: "L / 3" }] }, { width: 1001, height: 1200, leaves: 1 }).pieces[0].len).toBe(333.5); // 333,67
    expect(s.errors).toEqual(["Renfort : longueur -800 mm"]);
    const p = cutList({ ...base, sys: r }).pieces[0];
    expect([p.profile, p.element]).toEqual(["@mgi:MG5001", "@Bâti · 45°"]);
  });

  it("refuse une gamme fausse : formule invalide, variable inconnue ou en double, profilé absent", () => {
    const ok = SYSTEM_TEMPLATES.ouvrant("g2", "T55");
    expect(profileSystemSchema.safeParse(ok).success).toBe(true);
    const bad = (patch: object) => profileSystemSchema.safeParse({ ...ok, ...patch }).success;
    expect(bad({ cuts: [{ ...ok.cuts[0], len: "L -" }] })).toBe(false);
    expect(bad({ cuts: [{ ...ok.cuts[0], len: "LX - 4" }] })).toBe(false);
    expect(bad({ vars: [{ name: "L", f: "1" }] })).toBe(false);
    expect(bad({ vars: [{ name: "max", f: "1" }] })).toBe(false);
    expect(bad({ cuts: [{ ...ok.cuts[0], ref: "Inconnu" }] })).toBe(false);
  });

  it("barres et prix de la gamme : plan de coupe sur ses propres barres, sans majoration de gamme européenne, quincaillerie au prix du catalogue", () => {
    const sys = { ...SYSTEM_TEMPLATES.coulissant("g3", "K56"), profiles: [{ ref: "Dormant", offers: [{ length: 5800, price: 70000 }] }, { ref: "Ouvrant", offers: [{ length: 5800, price: 65000 }] }], acc: [{ name: "Galet K56", unit: "piece" as const, qty: "2 * N", price: 3000 }] };
    const market = { ...DEFAULT_SETTINGS.market, systems: [{ ...sys, acc: [{ ...sys.acc[0], price: 3500 }] }] };
    const line = { ...base, range: "europeen" as const, sys: rulesOf(sys) };
    const plan = procure(allPieces([line]), market);
    const dormant = plan.groups.find((g) => g.profile === "@g3:Dormant")!;
    expect(dormant.bars.every((b) => b.length === 5800 && b.price === 70000)).toBe(true);
    expect(dormant.noOffer).toBe(false);
    const e = extrasCost([line], market);
    expect(e.acc).toEqual([{ key: "@Galet K56", unit: "piece", qty: 4, price: 3500, cost: 14000 }]);
    const c = costLine(line, { ...DEFAULT_SETTINGS, market, pricing: "cost" });
    expect(c.incomplete).toBe(false);
    expect(c.material).toBeGreaterThan(0);
  });
});

describe("séries enregistrées", () => {
  it("le catalogue garde ses séries à la relecture des réglages", async () => {
    const { withDefaults } = await import("./model");
    const sys = SYSTEM_TEMPLATES.ouvrant("g9", "T55");
    expect(withDefaults({ market: { ...DEFAULT_SETTINGS.market, systems: [sys] } }).market.systems).toEqual([sys]);
  });
});

describe("révision des prix", () => {
  it("la hausse de l'aluminium touche aussi les barres et la quincaillerie des séries", async () => {
    const { reviseMarket } = await import("./model");
    const sys = { ...SYSTEM_TEMPLATES.ouvrant("g8", "T55"), acc: [{ name: "Paumelle", unit: "piece" as const, qty: "3", price: 4000 }] };
    const out = reviseMarket({ ...DEFAULT_SETTINGS.market, systems: [sys] }, 10, "2026-12-30").systems![0];
    expect(out.profiles[0].offers[0].price).toBe(66000);
    expect(out.acc[0].price).toBe(4400);
  });
});

describe("barres sans prix", () => {
  it("une barre à 0 Ar n'est jamais choisie : le plan prend la barre au vrai prix", () => {
    const market = { ...DEFAULT_SETTINGS.market, offers: { ...DEFAULT_SETTINGS.market.offers, "pf.dormant": [{ length: 6000, price: 85000 }, { length: 6000, price: 0 }, { length: 4000, price: 0 }] } };
    const g = procure(allPieces([base]), market).groups.find((x) => x.profile === "pf.dormant")!;
    expect(g.bars.every((b) => b.price === 85000)).toBe(true);
  });
});

describe("réglages propres à chaque compte", () => {
  it("les séries, barres et formules d'un menuisier ne se voient jamais chez un autre", async () => {
    process.env.PGLITE_DIR ??= "memory://";
    const repo = await import("./repo");
    const a = (await repo.createUser("sysa@ex.mg", "Alu A", "h", "menuisier", "034 71 717 11", { verified: true }))!;
    const b = (await repo.createUser("sysb@ex.mg", "Alu B", "h", "menuisier", "034 71 717 12", { verified: true }))!;
    const mine = await repo.getSettings(a);
    await repo.saveSettings(a, { ...mine, market: { ...mine.market, supplier: "FDC", systems: [SYSTEM_TEMPLATES.coulissant("sa", "K56 de A")] } });
    expect((await repo.getSettings(a)).market.systems?.map((s) => s.name)).toEqual(["K56 de A"]);
    const other = await repo.getSettings(b);
    expect(other.market.systems).toBeUndefined();
    expect(other.market.supplier).toBeUndefined();
  });
});
