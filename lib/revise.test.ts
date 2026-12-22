import { describe, expect, it } from "vitest";
import { DEFAULT_MARKET, DEFAULT_SETTINGS, isRefItem, itemUnitFor, marketSchema, revise, reviseAll, reviseMarket, saveItem, withDefaults } from "./model";

describe("révision des prix en un geste", () => {
  it("applique le pourcentage, arrondi à 100 Ar ; un prix vide reste vide", () => {
    expect(revise(220_000, 10)).toBe(242_000);
    expect(revise(185_550, 3)).toBe(191_100);
    expect(revise(50_000, -20)).toBe(40_000);
    expect(revise(0, 25)).toBe(0);
    expect(revise(120, -90)).toBe(100); // jamais un prix rendu nul par une baisse
  });
  it("révise un tableau de tarifs sans en perdre", () => {
    expect(reviseAll({ a: 100_000, b: 0 }, 25)).toEqual({ a: 125_000, b: 0 });
  });
  it("révise tout le catalogue fournisseur et date les prix du jour, sans toucher aux longueurs ni aux majorations", () => {
    const m = reviseMarket({ ...DEFAULT_MARKET, accessories: { "acc.roller": 4_000 }, glass: { clair: 70_000 }, panel: 90_000 }, 25, "2026-12-18");
    const [k, offers] = Object.entries(DEFAULT_MARKET.offers)[0];
    expect(m.offers[k].map((o) => o.length)).toEqual(offers.map((o) => o.length));
    expect(m.offers[k][0].price).toBe(revise(offers[0].price, 25));
    expect(m).toMatchObject({ accessories: { "acc.roller": 5_000 }, glass: { clair: 87_500 }, panel: 112_500, priceDate: "2026-12-18", rangeMarkup: DEFAULT_MARKET.rangeMarkup });
  });
  it("révise aussi les articles ajoutés par le menuisier", () => {
    const m = reviseMarket({ ...DEFAULT_MARKET, items: [{ id: "a", tab: "profiles", name: "Cornière 20", unit: "bar", price: 20_000 }] }, 25, "2026-12-18");
    expect(m.items).toEqual([{ id: "a", tab: "profiles", name: "Cornière 20", unit: "bar", price: 25_000 }]);
  });
  it("garde les articles du menuisier à l'enregistrement et à la relecture des réglages", () => {
    const items = [{ id: "a", tab: "accessories" as const, name: "Équerre", unit: "piece" as const, price: 3_000 }];
    expect(marketSchema.parse({ ...DEFAULT_MARKET, items }).items).toEqual(items);
    expect(withDefaults({ ...DEFAULT_SETTINGS, market: { ...DEFAULT_MARKET, items } }).market.items).toEqual(items);
    expect(marketSchema.safeParse({ ...DEFAULT_MARKET, items: [{ ...items[0], unit: "kg" }] }).success).toBe(false);
    const bar = { id: "b", tab: "profiles" as const, name: "Cornière", unit: "bar" as const, price: 22_000, length: 6000, supplier: "Alu Import Tana" };
    expect(marketSchema.parse({ ...DEFAULT_MARKET, items: [bar] }).items).toEqual([bar]); // la longueur de la barre et le fournisseur sont gardés
    expect(marketSchema.safeParse({ ...DEFAULT_MARKET, items: [{ ...bar, length: 50 }] }).success).toBe(false);
  });
});

describe("article de référence pour le calcul", () => {
  const corniere = { id: "c", tab: "profiles" as const, name: "Dormant K56", unit: "bar" as const, price: 90_000, length: 6000, supplier: "Alu Behoririka", of: "pf.dormant" };
  it("remplace la barre de même longueur du profilé, garde les autres et le remet en vente", () => {
    const m = saveItem({ ...DEFAULT_MARKET, off: { profiles: ["pf.dormant"] } }, corniere, true);
    expect(m.offers["pf.dormant"]).toEqual([{ length: 6000, price: 90_000 }, DEFAULT_MARKET.offers["pf.dormant"][1]]);
    expect(m.off?.profiles).toEqual([]);
    expect(isRefItem(m, corniere)).toBe(true);
    expect(isRefItem(m, { ...corniere, price: 91_000 })).toBe(false); // une autre offre du même article n'est pas la référence
  });
  it("ajoute la longueur absente, et fixe le prix d'un accessoire ou d'un verre", () => {
    expect(saveItem(DEFAULT_MARKET, { ...corniere, length: 5800 }, true).offers["pf.dormant"]).toContainEqual({ length: 5800, price: 90_000 });
    expect(saveItem(DEFAULT_MARKET, { id: "a", tab: "accessories", name: "Poignée", unit: "piece", price: 9_000, of: "acc.handle" }, true).accessories?.["acc.handle"]).toBe(9_000);
    expect(saveItem(DEFAULT_MARKET, { id: "g", tab: "glass", name: "Clair 5 mm", unit: "m2", price: 65_000, of: "clair" }, true).glass?.clair).toBe(65_000);
  });
  it("sans la case, ne touche pas au calcul ; une modification remplace l'article sans le dupliquer", () => {
    const m = saveItem(DEFAULT_MARKET, corniere, false);
    expect(m.offers).toEqual(DEFAULT_MARKET.offers);
    expect(saveItem(m, { ...corniere, price: 1 }, false).items).toEqual([{ ...corniere, price: 1 }]);
    expect(itemUnitFor("accessories", "acc.seal")).toBe("ml");
  });
});
