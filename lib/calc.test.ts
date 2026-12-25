import { describe, expect, it } from "vitest";
import { accessoriesFor, billed, cutList, cwPriceParts, cwRef, normalize, setSize, surchargeKeys, unitPrice } from "./calc";
import { drawingSvg } from "./drawing";
import { CATEGORIES, DEFAULT_SETTINGS, GUARDS, INFILLS, type Line, OPENINGS_BY_CATEGORY, SHUTTERS, glassChoices, leafMarks, leafMotion, leavesSpec, lineSchema } from "./model";

const base: Line = {
  id: "00000000-0000-4000-8000-000000000000",
  category: "fenetre", opening: "coulissant", leaves: 2, shutter: "roulant", control: "manuel", guard: "barreaudage", range: "asiatique",
  finish: "blanc", infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [],
  width: 1200, height: 1000, qty: 1, unit: 0,
};
const { tariffs, surcharges, minArea } = DEFAULT_SETTINGS;
const price = (l: Partial<Line>) => unitPrice({ ...base, ...l }, tariffs, surcharges, minArea);

describe("unité du tarif (m² ou mètre linéaire)", () => {
  it("au ml : largeur × tarif, sans surface minimale ; au m² par défaut", () => {
    const l = { ...base, category: "garde-corps" as const, guard: "barreaudage" as const, width: 2500, height: 300 };
    expect(unitPrice(l, tariffs, surcharges, minArea, { "garde-corps.barreaudage": "ml" })).toBe(2.5 * tariffs["garde-corps.barreaudage"]);
    expect(billed(l, { minArea })).toEqual({ qty: minArea, unit: "m²" }); // 0,75 m² ramené à la surface minimale
    expect(billed(l, { minArea, tariffUnits: { "fenetre.coulissant": "ml" } }).unit).toBe("m²"); // l'unité est propre à chaque type
  });
});

describe("options des volets (coffre, lames, moustiquaire)", () => {
  const volet = (p: Partial<Line> = {}): Line => lineSchema.parse({ id: "v", category: "volet", opening: "fixe", leaves: 1, shutter: "roulant", control: "manuel", guard: "barreaudage", range: "asiatique", finish: "blanc", infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [], width: 1200, height: 1400, qty: 1, unit: 0, ...p });
  const profiles = (l: Line) => cutList(l).pieces.map((x) => x.profile);
  it("tunnel : pas de coffre dans le débit ; axe toujours coupé", () => {
    expect(profiles(volet())).toContain("pf.box");
    expect(profiles(volet({ box: "tunnel" }))).not.toContain("pf.box");
    expect(profiles(volet({ box: "tunnel" }))).toContain("pf.shaft");
  });
  it("lame plus large : moins de lames", () => {
    const slats = (l: Line) => cutList(l).pieces.find((x) => x.profile === "pf.slat")!.qty;
    expect(slats(volet({ slat: "55" }))).toBeLessThan(slats(volet({ slat: "39" })));
    expect(slats(volet())).toBe(Math.ceil(1400 / 37)); // défaut inchangé
  });
  it("majorations : coffre encastré, tunnel, lame 55, moustiquaire ; moustiquaire = accessoire", () => {
    expect(surchargeKeys(volet({ box: "encastre", slat: "55", net: true }))).toEqual(expect.arrayContaining(["volet.box.encastre", "volet.slat.55", "volet.net"]));
    expect(surchargeKeys(volet())).toEqual([]);
    expect(accessoriesFor(volet({ net: true })).some((a) => a.key === "acc.net")).toBe(true);
    expect(price({ category: "volet", opening: "fixe", box: "tunnel", width: 1200, height: 1400 })).toBeLessThan(price({ category: "volet", opening: "fixe", width: 1200, height: 1400 }));
  });
  it("normalisation : lame valide selon le type, pas de tunnel pour un rideau, options retirées hors volet", () => {
    expect(normalize(volet({ shutter: "rideau", slat: "55" })).slat).toBe("pleine");
    expect(normalize(volet({ slat: "grille" })).slat).toBe("39");
    expect(normalize(volet({ shutter: "rideau", box: "tunnel" })).box).toBe("apparent");
    const w = normalize(volet({ category: "fenetre", opening: "coulissant", leaves: 2, box: "encastre", slat: "55", net: true }));
    expect([w.box, w.slat, w.net]).toEqual([undefined, undefined, undefined]);
  });
});

describe("double sens (va-et-vient)", () => {
  const door: Line = { ...(lineSchema.parse({ id: "d", category: "porte", opening: "ouvrant", leaves: 2, leafCfg: ["B", "B"], shutter: "roulant", control: "manuel", guard: "barreaudage", range: "asiatique", finish: "blanc", infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [], width: 1600, height: 2100, qty: 1, unit: 0 })) };
  it("conservé sur une porte battante", () => expect(normalize(door).leafCfg).toEqual(["B", "B"]));
  it("retiré dès que l'ouvrage n'est plus une porte battante", () => {
    expect(normalize({ ...door, category: "fenetre" }).leafCfg).toBeUndefined();
    expect(normalize({ ...door, opening: "coulissant" }).leafCfg).toBeUndefined();
  });
});

describe("cutList", () => {
  it("coulissant 2 vantaux 1200x1000", () => {
    const { pieces, glass } = cutList(base);
    expect(pieces).toContainEqual({ profile: "pf.sash", element: "el.sashH", len: 620, qty: 4 });
    expect(pieces).toContainEqual({ profile: "pf.sash", element: "el.sashV", len: 950, qty: 4 });
    expect(glass).toEqual([{ w: 550, h: 880, qty: 2 }]);
  });
  it("3 et 4 vantaux : plus de pièces, vantaux plus étroits", () => {
    const l3 = cutList({ ...base, leaves: 3, width: 2400 });
    expect(l3.pieces).toContainEqual({ profile: "pf.sash", element: "el.sashH", len: 827, qty: 6 });
    expect(l3.glass[0].qty).toBe(3);
    expect(cutList({ ...base, leaves: 4, width: 3000 }).pieces).toContainEqual({ profile: "pf.sash", element: "el.sashV", len: 950, qty: 8 });
  });
  it("ouvrant 2 vantaux : battement central seulement si le menuisier le choisit", () => {
    expect(cutList({ ...base, opening: "ouvrant", leaves: 2 }).pieces.some((p) => p.element === "el.battement")).toBe(false);
    const { pieces } = cutList({ ...base, opening: "ouvrant", leaves: 2, battement: true });
    expect(pieces).toContainEqual({ profile: "pf.battement", element: "el.battement", len: 970, qty: 1 });
  });
  it("porte pleine : panneaux, pas de verre ; semi-pleine : les deux", () => {
    const pleine = cutList({ ...base, category: "porte", opening: "ouvrant", leaves: 1, height: 2100, width: 900, infill: "pleine" });
    expect(pleine.glass).toHaveLength(0);
    expect(pleine.panels).toHaveLength(1);
    const semi = cutList({ ...base, category: "porte", opening: "ouvrant", leaves: 1, height: 2100, width: 900, infill: "semi" });
    expect(semi.glass).toHaveLength(1);
    expect(semi.panels).toHaveLength(1);
  });
  it("jalousie, fixe, volet roulant et rideau métallique", () => {
    expect(cutList({ ...base, opening: "jalousie", leaves: 1 }).glass[0].h).toBe(100);
    expect(cutList({ ...base, opening: "fixe", leaves: 1 }).glass).toEqual([{ w: 1140, h: 940, qty: 1 }]);
    expect(cutList({ ...base, category: "volet", height: 1480 }).pieces.find((p) => p.profile === "pf.slat")?.qty).toBe(40);
    expect(cutList({ ...base, category: "volet", shutter: "rideau" }).pieces.some((p) => p.profile === "pf.slatR")).toBe(true);
  });
});

describe("nouvelles catégories et nombre de vantaux libre", () => {
  it("coulissant à 6 vantaux : 6 vitrages, 12 traverses", () => {
    const c = cutList({ ...base, leaves: 6, width: 4800 });
    expect(c.glass[0].qty).toBe(6);
    expect(c.pieces.find((p) => p.element === "el.sashH")?.qty).toBe(12);
  });
  it("ouvrant à 4 vantaux : 2 battements ; naco : lames de verre", () => {
    expect(cutList({ ...base, opening: "ouvrant", leaves: 4, width: 2400, battement: true }).pieces.find((p) => p.element === "el.battement")?.qty).toBe(2);
    expect(cutList({ ...base, opening: "jalousie", leaves: 1 }).pieces.some((p) => p.profile === "pf.louvre")).toBe(true);
  });
  it("garde-corps : un poteau tous les 1,2 m, barreaux ou verre selon le type", () => {
    const bar = cutList({ ...base, category: "garde-corps", width: 3000, height: 1000, guard: "barreaudage" });
    expect(bar.pieces.find((p) => p.profile === "pf.post")?.qty).toBe(4);
    expect(bar.pieces.find((p) => p.profile === "pf.bar")?.qty).toBe(25);
    expect(bar.glass).toHaveLength(0);
    const glassy = cutList({ ...base, category: "garde-corps", width: 3000, height: 1000, guard: "verre" });
    expect(glassy.glass[0].qty).toBe(3);
    expect(glassy.pieces.some((p) => p.profile === "pf.bar")).toBe(false);
  });
  it("cloison : n panneaux, n-1 meneaux", () => {
    const c = cutList({ ...base, category: "cloison", leaves: 4, width: 4000, height: 2400 });
    expect(c.glass[0].qty).toBe(4);
    expect(c.pieces.find((p) => p.profile === "pf.mullion")?.qty).toBe(3);
  });
  it("mur-rideau VEC : grille 3 × 2, cadres porte-verre, silicone structurel, prix au m²", () => {
    const l = normalize({ ...base, category: "mur-rideau", leaves: 3, width: 3600, height: 3000, glassType: "reflechissant", thickness: "8", pattern: "granite" });
    expect(l).toMatchObject({ rows: 2, opening: "fixe", cwSystem: "vec", pattern: "none" }); // façade : verre lisse, jamais de motif
    const c = cutList(l);
    const qty = (pf: string) => c.pieces.filter((p) => p.profile === pf).reduce((s, p) => s + p.qty, 0);
    expect(qty("pf.cwMullion")).toBe(4); // cols + 1, toute hauteur
    expect(qty("pf.cwTransom")).toBe(9); // cols × (rows + 1)
    expect(qty("pf.cwPlate") + qty("pf.cwCover")).toBe(0); // VEC : ni serreur ni capot
    expect(qty("pf.cwFrame")).toBe(24); // 4 côtés × 6 verres
    expect(c.glass).toEqual([{ w: 1180, h: 1480, qty: 6 }]);
    const acc = Object.fromEntries(accessoriesFor(l).map((a) => [a.key, a.qty]));
    expect(acc).toMatchObject({ "acc.cwBracket": 8, "acc.cwTee": 18, "acc.cwBlock": 12 });
    expect(acc["acc.cwStructural"]).toBeGreaterThan(0);
    expect(acc["acc.cwScrew"]).toBeUndefined();
    expect(billed(l, { minArea })).toEqual({ qty: 10.8, unit: "m²" });
    expect(unitPrice(l, tariffs, surcharges, minArea)).toBe(Math.round(10.8 * tariffs["mur-rideau.vec"] * (1 + (surcharges["glass.reflechissant"] + surcharges["thickness.8"]) / 100)));
    expect(normalize({ ...l, category: "cloison" }).cwSystem).toBeUndefined();
    expect(glassChoices("mur-rideau", "clair")[0].id).toBe("reflechissant"); // antélio bleu en tête de liste
    expect(glassChoices("fenetre", "clair").some((g) => g.id === "depoli")).toBe(false); // absent du marché malgache
    expect(glassChoices("fenetre", "depoli").some((g) => g.id === "depoli")).toBe(true); // un ancien devis garde son verre
  });
  it("mur-rideau : capot, trames à la cote, soufflet facturé en plus, montants raboutés au-delà de 6 m", () => {
    const l = normalize({ ...base, category: "mur-rideau", leaves: 2, rows: 2, width: 3000, height: 8000, cwSystem: "capot", cwColW: [1000, 2000], cwVents: [1, 7] });
    expect(l.cwVents).toEqual([1]); // trame 7 hors de la grille 2 × 2
    const c = cutList(l);
    expect(c.pieces.find((p) => p.profile === "pf.cwMullion")).toMatchObject({ len: 4000, qty: 6 }); // 3 montants en 2 longueurs
    expect(c.pieces.filter((p) => p.profile === "pf.cwTransom").map((p) => p.len)).toEqual([950, 1950]);
    expect(c.pieces.some((p) => p.profile === "pf.cwVent")).toBe(true);
    const acc = Object.fromEntries(accessoriesFor(l).map((a) => [a.key, a.qty]));
    expect(acc).toMatchObject({ "acc.cwSplice": 3, "acc.cwArm": 2, "acc.cwStop": 1, "acc.handle": 2 }); // soufflet de 2 m : deux poignées
    // sans soufflet : toute la façade au tarif du système ; avec : la trame B1 (2 m × 4 m) passe au tarif du soufflet
    expect(unitPrice({ ...l, cwVents: undefined }, tariffs, surcharges, minArea)).toBe(Math.round(24 * tariffs["mur-rideau.capot"]));
    const parts = cwPriceParts(l, tariffs, surcharges, minArea);
    expect(parts).toEqual({ fixed: { qty: 16, unit: "m²", price: 16 * tariffs["mur-rideau.capot"] }, vents: { count: 1, area: 8, price: 8 * tariffs["mur-rideau.soufflet"] } });
    expect(unitPrice(l, tariffs, surcharges, minArea)).toBe(parts.fixed.price + parts.vents.price);
    expect(cwRef(5, 4)).toBe("B2");
    expect(normalize({ ...l, width: 3500 }).cwColW).toEqual([1000, 2500]); // la dernière trame absorbe le changement
    expect(setSize([1000, 2000], 0, 1500)).toEqual([1500, 1500]);
    expect(setSize([1000, 2000], 0, 2800)).toBeNull();
    expect(lineSchema.safeParse({ ...l, unit: 1 }).success).toBe(true); // 8 m permis au mur-rideau seulement
    expect(lineSchema.safeParse({ ...base, height: 8000 }).success).toBe(false);
  });
  it("le nombre de vantaux reste dans la plage de l'ouverture", () => {
    expect(normalize({ ...base, leaves: 99 }).leaves).toBe(8);
    expect(normalize({ ...base, opening: "oscillo", leaves: 9 }).leaves).toBe(4);
    expect(normalize({ ...base, category: "cloison", leaves: 0 }).leaves).toBe(1);
    expect(normalize({ ...base, opening: "jalousie", leaves: 5 }).leaves).toBe(1);
  });
});

describe("prix", () => {
  const baseline = price({});
  it("surface minimale facturée", () => {
    expect(price({ width: 500, height: 500 })).toBe(tariffs["fenetre.coulissant"]);
  });
  it("gamme européenne : +35 %", () => {
    expect(price({ range: "europeen" })).toBe(Math.round(baseline * 1.35));
  });
  it("les majorations s'additionnent (faux bois +15, feuilleté +25, épaisseur 8 mm +12)", () => {
    expect(price({ finish: "chene-dore", glassType: "feuillete", thickness: "8" })).toBe(Math.round(baseline * 1.52));
  });
  it("une option sans objet ne coûte rien (verre sur une porte pleine, motor sur une fenêtre)", () => {
    const porte = { category: "porte", opening: "ouvrant", leaves: 1, width: 900, height: 2100 } as const;
    expect(price({ ...porte, infill: "pleine", glassType: "feuillete", thickness: "10" })).toBe(price({ ...porte, infill: "pleine" }));
    expect(surchargeKeys({ ...base, control: "motorise" })).toEqual([]);
  });
  it("garde-corps : tarif selon le type, verre seulement sur le garde-corps en verre", () => {
    const gc = { category: "garde-corps", width: 2000, height: 1000 } as const;
    expect(price({ ...gc, guard: "barreaudage", glassType: "feuillete" })).toBe(price({ ...gc, guard: "barreaudage" }));
    expect(price({ ...gc, guard: "verre", glassType: "feuillete" })).toBeGreaterThan(price({ ...gc, guard: "verre" }));
    expect(price({ ...gc, guard: "verre" })).not.toBe(price({ ...gc, guard: "barreaudage" }));
  });
  it("volet motorisé : +45 %", () => {
    const volet = { category: "volet" } as const;
    expect(price({ ...volet, control: "motorise" })).toBe(Math.round(price(volet) * 1.45));
  });
  it("sélecteurs au tarif de la bonne ligne (rideau ≠ roulant)", () => {
    expect(price({ category: "volet", shutter: "rideau" })).not.toBe(price({ category: "volet", shutter: "roulant" }));
  });
});

describe("normalize et validation", () => {
  it("une porte ne peut pas être une jalousie ; les vantaux restent valides", () => {
    const n = normalize({ ...base, category: "porte", opening: "jalousie", leaves: 1 });
    expect(n.opening).toBe("coulissant");
    expect(n.leaves).toBe(2);
    expect(normalize({ ...base, opening: "ouvrant", leaves: 4 }).leaves).toBe(4); // nombre libre dans la plage
  });
  it("le motif est retiré sur un verre qui n'en porte pas", () => {
    expect(normalize({ ...base, glassType: "feuillete", pattern: "granite" }).pattern).toBe("none");
  });
  it("lineSchema refuse des dimensions hors limites", () => {
    expect(lineSchema.safeParse(base).success).toBe(true);
    expect(lineSchema.safeParse({ ...base, width: 100 }).success).toBe(false);
    expect(lineSchema.safeParse({ ...base, width: 7000 }).success).toBe(false);
  });
});

// Parcours exhaustif de ce que le formulaire permet de choisir : aucune combinaison ne doit produire un ouvrage invalide, un prix absurde ou un schéma cassé.
describe("toutes les possibilités par catégorie", () => {
  const combos: Partial<Line>[] = [];
  for (const category of CATEGORIES) {
    const openings = OPENINGS_BY_CATEGORY[category].length ? OPENINGS_BY_CATEGORY[category] : (["fixe"] as const);
    for (const opening of openings) {
      const spec = leavesSpec({ category, opening });
      for (let leaves = spec?.min ?? 1; leaves <= (spec?.max ?? 1); leaves++) {
        for (const shutter of category === "volet" ? SHUTTERS : ["roulant" as const])
          for (const guard of category === "garde-corps" ? GUARDS : ["barreaudage" as const])
            for (const infill of category === "porte" ? INFILLS : ["vitree" as const]) combos.push({ category, opening, leaves, shutter, guard, infill });
      }
    }
  }

  it("chaque combinaison reste valide, a un prix, un débit et un schéma", () => {
    expect(combos.length).toBeGreaterThan(70);
    for (const c of combos) {
      const l = normalize({ ...base, ...c, width: 2400, height: 1500 });
      expect(lineSchema.safeParse(l).success, JSON.stringify(c)).toBe(true);
      expect(price(l), JSON.stringify(c)).toBeGreaterThan(0);
      expect(cutList(l).pieces.length, JSON.stringify(c)).toBeGreaterThan(0);
      expect(drawingSvg(l, "t").svg).not.toMatch(/NaN|undefined/);
    }
  });

  it("repères uniques et cohérents avec le mouvement de chaque vantail", () => {
    for (const c of combos) {
      const l = normalize({ ...base, ...c });
      if (l.category !== "fenetre" && l.category !== "porte") continue;
      const marks = leafMarks(l);
      expect(new Set(marks).size, JSON.stringify(c)).toBe(l.leaves);
      leafMotion(l).forEach((m, i) => expect(marks[i].startsWith(m.fixed ? "F" : "V")).toBe(true));
    }
  });
});

describe("accessoires", () => {
  const acc = (l: Partial<Line>) => Object.fromEntries(accessoriesFor({ ...base, ...l }).map((a) => [a.key, a.qty]));
  it("coulissant 2 vantaux : tous mobiles par défaut = 4 galets et 2 fermetures ; un fixe (sens gauche) = 2 galets et 1 fermeture", () => {
    expect(acc({})).toMatchObject({ "acc.roller": 4, "acc.sliderLock": 2 });
    expect(acc({ direction: "left" })).toMatchObject({ "acc.roller": 2, "acc.sliderLock": 1 });
  });
  it("porte ouvrante : charnières, serrure, poignée et pommeau par vantail", () => {
    expect(acc({ category: "porte", opening: "ouvrant", leaves: 1, height: 2100, width: 900 })).toMatchObject({ "acc.hinge": 3, "acc.lock": 1, "acc.doorHandle": 1, "acc.knob": 1 });
  });
  it("volet : moteur si motorisé, manivelle sinon ; garde-corps : platines", () => {
    expect(acc({ category: "volet", control: "motorise" })).toEqual({ "acc.motor": 1 });
    expect(acc({ category: "volet", control: "manuel" })).toEqual({ "acc.crank": 1 });
    expect(acc({ category: "garde-corps", width: 3000 })["acc.plate"]).toBe(8);
  });
});
