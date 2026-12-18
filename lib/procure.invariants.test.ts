import { describe, expect, it } from "vitest";
import { KERF, allPieces, cutList, normalize } from "./calc";
import { DEFAULT_MARKET, type Line, OPENINGS_BY_CATEGORY, WORK_TYPES, lineSchema, standardSizes, workPatch } from "./model";
import { priced, procure } from "./procure";

// Garde-fous du débit et de l'achat de barres sur tous les ouvrages courants : un calcul faux fait désinstaller l'application
// (avis d'applis de menuiserie : « 31 barres au lieu de 13 »). Ces tests ne remplacent pas des cas mesurés en atelier.
const base = lineSchema.parse({ id: "x", category: "fenetre", opening: "coulissant", leaves: 2, shutter: "roulant", control: "manuel", range: "asiatique", finish: "blanc", infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [], width: 1200, height: 1000, qty: 1, unit: 1 });
const SIZES: [number, number][] = [[600, 600], [1200, 1000], [1500, 1200], [2400, 2200], [3600, 2100]];

// Tous les types d'ouvrage × leurs ouvertures × tailles courantes et standard × 1 à 4 vantaux.
function works(): Line[] {
  const out: Line[] = [];
  for (const w of WORK_TYPES) {
    const typed = normalize({ ...base, ...workPatch(w, base) });
    const openings = typed.category === "fenetre" && typed.opening !== "jalousie" ? OPENINGS_BY_CATEGORY.fenetre.filter((o) => o !== "jalousie") : typed.category === "porte" ? OPENINGS_BY_CATEGORY.porte : [typed.opening];
    for (const opening of openings) {
      const sizes = [...SIZES, ...standardSizes({ category: typed.category, opening }).map((z) => [z.w, z.h] as [number, number])];
      for (const [width, height] of sizes) for (const leaves of [1, 2, 3, 4]) out.push(normalize({ ...typed, opening, width, height, leaves }));
    }
  }
  return out;
}

describe("débit : chaque ouvrage donne des coupes et des vitrages plausibles", () => {
  it("aucune coupe nulle, négative ou plus longue que l'ouvrage ; vitrages positifs et plus petits que la baie", () => {
    for (const l of works()) {
      const { pieces, glass } = cutList(l);
      const label = `${l.category}/${l.opening} ${l.width}×${l.height} ${l.leaves} v.`;
      expect(pieces.length, label).toBeGreaterThan(0);
      for (const p of pieces) {
        expect(p.len, `${label} ${p.element}`).toBeGreaterThan(0);
        expect(p.len, `${label} ${p.element}`).toBeLessThanOrEqual(Math.max(l.width, l.height));
        expect(Number.isInteger(p.qty) && p.qty > 0, `${label} ${p.element}`).toBe(true);
      }
      for (const g of glass) {
        expect(g.w > 0 && g.h > 0, label).toBe(true);
        expect(g.w <= l.width && g.h <= l.height, label).toBe(true);
      }
    }
  });
});

// Rangement « à la main » : chaque longueur rangée à part, dans un seul type de barre (le moins cher). Le plan ne doit jamais coûter plus.
function byHand(lens: number[], offers: { length: number; price: number }[]) {
  const count = new Map<number, number>();
  for (const c of lens) count.set(c, (count.get(c) ?? 0) + 1);
  const costs = offers.map((o) => {
    let total = 0;
    for (const [len, n] of count) {
      const per = Math.floor(o.length / (len + KERF));
      if (per === 0) return Infinity;
      total += Math.ceil(n / per) * o.price;
    }
    return total;
  });
  return Math.min(...costs);
}

describe("achat de barres : jamais plus cher qu'à la main, jamais une coupe perdue", () => {
  it("chaque coupe est placée une fois, aucune barre ne déborde, et le plan coûte au plus le rangement à la main", () => {
    for (const l of works()) {
      for (const qty of [1, 3]) {
        const line = { ...l, qty };
        const pieces = allPieces([line]);
        const r = procure(pieces, DEFAULT_MARKET, KERF);
        const label = `${l.category}/${l.opening} ${l.width}×${l.height} ${l.leaves} v. ×${qty}`;
        for (const g of r.groups) {
          const lens = pieces.filter((p) => p.profile === g.profile).flatMap((p) => Array<number>(p.qty).fill(p.len));
          const placed = g.bars.flatMap((b) => b.cuts);
          // toutes les coupes posées, sauf celles qu'aucune barre du marché ne peut fournir (signalées)
          expect([...placed, ...g.tooLong].sort((a, b) => a - b), label).toEqual([...lens].sort((a, b) => a - b));
          for (const b of g.bars) {
            expect(b.left, label).toBeGreaterThanOrEqual(0);
            expect(b.cuts.reduce((s, c) => s + c + KERF, 0) + b.left, label).toBe(b.length);
          }
          const offers = priced(DEFAULT_MARKET.offers[g.profile] ?? [], DEFAULT_MARKET, g.range, g.finish);
          expect(g.bars.reduce((s, b) => s + b.price, 0), `${label} ${g.profile}`).toBeLessThanOrEqual(byHand(placed, offers));
        }
      }
    }
  });

  it("cas de référence : coulissant 2 vantaux 1200 × 1000, 3 ouvrages (calcul à la main)", () => {
    // ouvrant : 12 × 620 + 12 × 950. En barres de 6 m : 6 × 950, 6 × 950, 9 × 620, puis 3 × 620 sur une 4 m = 3 P + 0,72 P = 3,72 P.
    // En barres de 4 m : 4 × 950 (×3) et 6 × 620 (×2) = 5 × 0,72 P = 3,6 P : moins cher, donc retenu.
    const line = normalize({ ...base, width: 1200, height: 1000, leaves: 2, qty: 3 });
    const sash = procure(allPieces([line]), DEFAULT_MARKET, KERF).groups.find((g) => g.profile === "pf.sash")!;
    expect(sash.purchase).toEqual([{ length: 4000, price: expect.any(Number), count: 5 }]);
    expect(sash.bars.map((b) => b.cuts.length).sort()).toEqual([4, 4, 4, 6, 6]);
  });
});
