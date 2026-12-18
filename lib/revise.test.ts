import { describe, expect, it } from "vitest";
import { DEFAULT_MARKET, revise, reviseAll, reviseMarket } from "./model";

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
});
