import { describe, expect, it } from "vitest";
import { unitPrice } from "./calc";
import { extrasCost } from "./procure";
import { LEGACY_TARIFFS } from "./model";
import { calibration, costLine, marginBasis, productionDays, laborMinutes, laborTotal, marginOf, quoteMargin, salePrice, servicesCost } from "./costing";
import { type Line, type Settings, lineSchema, withDefaults } from "./model";

const S = withDefaults({});
const win = (p: Partial<Line> = {}): Line =>
  lineSchema.parse({ id: "x", category: "fenetre", opening: "coulissant", leaves: 2, shutter: "roulant", control: "manuel", guard: "barreaudage", range: "asiatique", finish: "blanc", infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [], width: 1200, height: 1200, qty: 1, unit: 0, ...p });
const withS = (p: Partial<Settings>): Settings => ({ ...S, ...p });

describe("bénéfice au m² (mode par défaut)", () => {
  it("prix − matériel : ni main-d'œuvre ni frais généraux ; inchangé au prix de revient", () => {
    const c = costLine(win(), marginBasis(S));
    expect(S.pricing).toBe("m2");
    expect(c.labor).toBe(0);
    expect(c.full).toBe(c.material);
    const adv = withS({ pricing: "cost" });
    expect(marginBasis(adv)).toBe(adv);
  });
});

describe("prix au m² propre à l'ouvrage", () => {
  it("prime sur les tarifs, les majorations et le prix de revient, et suit la surface", () => {
    const l = win({ rate: 280000, range: "europeen", glassType: "reflechissant" }); // 1,44 m², majorations ignorées
    expect(salePrice(l, S)).toBe(Math.round(1.44 * 280000));
    expect(salePrice(l, withS({ pricing: "cost" }))).toBe(Math.round(1.44 * 280000));
    expect(salePrice({ ...l, width: 2400 }, S)).toBe(Math.round(2.88 * 280000));
    expect(salePrice(win({ rate: 280000, width: 500, height: 500 }), S)).toBe(280000); // surface minimale de 1 m²
    expect(salePrice(win(), S)).toBe(unitPrice(win(), S.tariffs, S.surcharges, S.minArea, S.tariffUnits));
  });
});

describe("prix par série de profilé", () => {
  it("la série de l'ouvrage prend son prix, majorations comprises ; sinon le tarif du type", () => {
    const base = win({ width: 1000, height: 1000 }); // 1 m², gamme asiatique, verre clair : sans majoration
    expect(salePrice({ ...base, series: "K56" }, S)).toBe(280000);
    expect(salePrice({ ...base, series: " k 56 " }, S)).toBe(280000); // casse et espaces ignorés
    expect(salePrice({ ...base, series: "B65" }, S)).toBe(235000);
    expect(salePrice({ ...base, series: "T55" }, S)).toBe(S.tariffs["fenetre.coulissant"]); // série sans prix réglé
    expect(salePrice({ ...base, series: "K56", range: "europeen" }, S)).toBe(Math.round(280000 * 1.35));
    expect(salePrice({ ...base, series: "K56", opening: "ouvrant" }, S)).toBe(S.tariffs["fenetre.ouvrant"]); // K56 n'a pas de prix d'ouvrant
    expect(salePrice({ ...base, series: "K56", rate: 300000 }, S)).toBe(300000); // le prix de l'ouvrage reste prioritaire
  });
});

describe("matière d'un ouvrage seul", () => {
  it("ne paie pas la chute réutilisable des barres entières", () => {
    const small = win({ width: 1000, height: 1000 }); // 4 m de dormant pris dans une barre de 6 m : 2 m restent en stock
    const bar = (k: string) => S.market.offers[k][0].price; // barre de 6 m, gamme asiatique
    const e = extrasCost([small], S.market);
    const whole = bar("pf.dormant") + bar("pf.sash") + e.accCost + e.glassCost; // une barre entière de dormant et une de vantail
    expect(costLine(small, marginBasis(S)).material).toBeLessThan(whole);
    expect(costLine(small, marginBasis(S)).material).toBeGreaterThan(whole - bar("pf.dormant") / 2);
  });
});

describe("délai de fabrication", () => {
  it("augmente avec la quantité et vaut 0 sans ouvrage", () => {
    expect(productionDays([], S)).toBe(0);
    const one = productionDays([win()], S);
    expect(one).toBeGreaterThanOrEqual(1);
    expect(productionDays([win({ qty: 20 })], S)).toBeGreaterThan(one);
  });
});

describe("marge du devis entier", () => {
  const terms = { tva: 20, deposit: 30, validityDays: 30 };
  it("compte le coût des prestations, la remise et donne les deux bases", () => {
    const lines = [{ ...win(), unit: 1_000_000 }];
    const q = { lines, terms, discount: 10, services: [{ id: "s", kind: "pose" as const, label: "Pose", qty: 1, price: 200_000, cost: 120_000 }] };
    const m = quoteMargin(q, S, 400_000);
    expect(m.ht).toBe(1_080_000); // (1 000 000 + 200 000) − 10 %
    expect(m.servicesCost).toBe(120_000);
    expect(m.cost).toBe(400_000 + m.labor + m.overhead + 120_000);
    expect(m.margin).toBe(m.ht - m.cost);
    expect(m.pct).toBe(Math.round((m.margin / m.cost) * 100));
    expect(m.ofSale).toBe(Math.round((m.margin / m.ht) * 100));
    expect(m.servicesUnknown).toBe(false);
  });
  it("signale une prestation facturée sans coût saisi", () => {
    expect(servicesCost([{ qty: 2, price: 50_000 }]).unknown).toBe(true);
    expect(servicesCost([{ qty: 2, price: 50_000, cost: 0 }]).unknown).toBe(false);
    expect(servicesCost([{ qty: 0, price: 0 }]).unknown).toBe(false);
  });
  it("le panneau plein entre dans le prix de revient d'un ouvrage", () => {
    const pleine = win({ category: "porte", opening: "ouvrant", leaves: 1, infill: "pleine", width: 900, height: 2100 });
    const cheap = costLine(pleine, withS({ market: { ...S.market, panel: 0 } }));
    expect(costLine(pleine, S).material).toBeGreaterThan(cheap.material);
  });
});

describe("étalonnage des réglages", () => {
  it("signale les valeurs d'exemple, puis les prix non datés ou anciens", () => {
    expect(calibration(S)).toEqual(["market", "tariffs"]);
    expect(calibration(withS({ pricing: "cost" }))).toEqual(["market", "labor"]);
    expect(calibration(withS({ tariffs: LEGACY_TARIFFS }))).toEqual(["market", "tariffs"]); // un compte qui garde les anciens tarifs d'exemple n'a toujours pas réglé les siens
    expect(calibration(withS({ tariffs: { ...S.tariffs, "fenetre.coulissant": 230000 } }))).toEqual(["market"]);
    const own = withS({ market: { ...S.market, offers: { ...S.market.offers, "pf.dormant": [{ length: 6000, price: 99000 }] } } });
    expect(calibration(own)).toContain("stale"); // personnalisé mais jamais daté
    const now = Date.parse("2026-10-29");
    expect(calibration({ ...own, market: { ...own.market, priceDate: "2026-10-01" } }, now)).not.toContain("stale");
    expect(calibration({ ...own, market: { ...own.market, priceDate: "2026-05-01" } }, now)).toContain("stale");
  });
});

describe("chiffrage au prix de revient", () => {
  it("minutes de main-d'œuvre = fixe + coupes + vantaux + verre", () => {
    const labor = { rate: 6000, fixedMin: 30, cutMin: 2, leafMin: 40, glazingMin: 10 };
    const m = laborMinutes(win(), labor, 1.2);
    expect(m).toBeGreaterThan(30 + 40 * 2 + 10 * 1.2); // + les coupes
    expect(laborMinutes(win(), { ...labor, cutMin: 0, fixedMin: 0, leafMin: 0, glazingMin: 0 }, 5)).toBe(0);
  });
  it("matière, main-d'œuvre, déboursé sec, prix de revient et prix de vente s'enchaînent", () => {
    const c = costLine(win(), S);
    expect(c.material).toBeGreaterThan(0);
    expect(c.labor).toBeGreaterThan(0);
    expect(c.direct).toBe(c.material + c.labor);
    expect(c.full).toBe(Math.round(c.direct * 1.15));
    expect(c.price).toBeGreaterThanOrEqual(Math.round(c.full * 1.3));
    expect(c.price % 1000).toBe(0);
    expect(c.price - c.full * 1.3).toBeLessThan(1000);
  });
  it("taux horaire nul : pas de main-d'œuvre ; marge et frais nuls : prix de vente = déboursé arrondi au millier", () => {
    expect(costLine(win(), withS({ labor: { ...S.labor, rate: 0 } })).labor).toBe(0);
    const c = costLine(win(), withS({ overheadPct: 0, marginPct: 0 }));
    expect(c.price).toBe(Math.ceil(c.direct / 1000) * 1000);
  });
  it("les exemplaires partagent leurs barres : coût unitaire d'un lot ≤ coût d'un seul", () => {
    expect(costLine(win({ qty: 10 }), S).material).toBeLessThanOrEqual(costLine(win({ qty: 1 }), S).material);
  });
  it("profilé sans offre du marché : coût signalé incomplet", () => {
    expect(costLine(win(), S).incomplete).toBe(false);
    expect(costLine(win(), withS({ market: { ...S.market, offers: {} } })).incomplete).toBe(true);
  });
  it("le mode choisi décide du prix : au m² (inchangé) ou au prix de revient", () => {
    const l = win();
    expect(salePrice(l, S)).toBe(unitPrice(l, S.tariffs, S.surcharges, S.minArea));
    expect(salePrice(l, withS({ pricing: "cost" }))).toBe(costLine(l, withS({ pricing: "cost" })).price);
  });
  it("marge sur prix de revient, négative à perte, 0 sans coût", () => {
    expect(marginOf(130, 100)).toBe(30);
    expect(marginOf(80, 100)).toBe(-20);
    expect(marginOf(100, 0)).toBe(0);
  });
  it("main-d'œuvre totale d'un devis : somme × quantités", () => {
    const one = laborTotal([win()], S);
    expect(Math.abs(laborTotal([win({ qty: 3 })], S) - one * 3)).toBeLessThanOrEqual(50); // la surface de verre est arrondie au 1/100 de m²
  });
  it("anciens réglages sans ces champs : valeurs par défaut, taux partiel complété", () => {
    const old = withDefaults({ company: "Ancien" } as Partial<Settings>);
    expect([old.pricing, old.overheadPct, old.labor.rate]).toEqual(["m2", 15, 5000]);
    expect(withDefaults({ labor: { rate: 7000 } } as Partial<Settings>).labor).toMatchObject({ rate: 7000, fixedMin: 30 });
  });
  it("anciennes valeurs par défaut jamais changées : couleur de l'application, plus de « 70 % » contraire à l'acompte", () => {
    const old = withDefaults({ accent: "#243b32", conditions: "Mode de paiement : 70 % à l'avance, 30 % à la livraison et pose." } as Partial<Settings>);
    expect([old.accent, old.conditions]).toEqual(["#1a74c7", ""]);
    expect(withDefaults({ accent: "#d71d55", conditions: "Pose comprise." } as Partial<Settings>)).toMatchObject({ accent: "#d71d55", conditions: "Pose comprise." });
  });
});
