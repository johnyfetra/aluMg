import type { Messages } from "./messages/fr";
import { sysProfileKey, systemParts } from "./systems";
import { type AccessoryKey, CW_ROWS_SPEC, CW_STOREY, type Line, FINISHES, PATTERN_GLASSES, type TariffKey, type TariffUnit, type Tariffs, OPENINGS_BY_CATEGORY, SLATS_ROULANT, SLATS_RIDEAU, SLAT_PITCH, hasLeafConfig, leafMotion, leavesSpec, splitOf } from "./model";

type Label = keyof Messages;
export type Part = Label | `@${string}`; // profilé ou élément d'une gamme du menuisier : son propre nom (voir partName)

// Une coupe : quel profilé (section achetée en barres) sert à quel élément de l'ouvrage.
export type Piece = { profile: Part; element: Part; len: number; qty: number; line?: number; range?: Line["range"]; finish?: Line["finish"] };
export type Pane = { w: number; h: number; qty: number };
export type Dims = Pick<Line, "category" | "opening" | "leaves" | "shutter" | "guard" | "infill" | "width" | "height"> & Partial<Pick<Line, "box" | "slat" | "battement" | "sys" | CwKeys>>;
type CwKeys = "rows" | "cwSystem" | "cwColW" | "cwRowH" | "cwVents";

// Naco : des lames de verre de 100 mm empilées entre deux montants ; leur nombre découle de la hauteur (40 mm de jeu en haut et en bas), jamais saisi.
export const NACO_BLADE = 100;
export const nacoBlades = (heightMm: number) => Math.max(1, Math.ceil((heightMm - 40) / NACO_BLADE));
export const KERF = 5;
export const REUSE_MIN = 500; // un reste de barre d'au moins 500 mm sert encore (traverse, barreau, petit ouvrant) : ce n'est pas une perte sèche

// Ramène une ligne à une combinaison valide (ex. une porte n'est jamais « naco », le nombre de vantaux reste dans sa plage).
export function normalize(l: Line): Line {
  const next = { ...l };
  const openings = OPENINGS_BY_CATEGORY[next.category];
  if (openings.length && !openings.includes(next.opening)) next.opening = openings[0];
  if (!openings.length) next.opening = "fixe";
  const spec = leavesSpec(next);
  if (spec) next.leaves = Math.min(spec.max, Math.max(spec.min, Math.round(next.leaves) || spec.min));
  else next.leaves = 1;
  if (next.category !== "porte") next.infill = "vitree";
  const glassy = next.category === "fenetre" || next.category === "porte" || next.category === "cloison" || next.category === "mur-rideau" || (next.category === "garde-corps" && next.guard === "verre");
  if (!glassy || next.category === "mur-rideau" || !PATTERN_GLASSES.includes(next.glassType)) next.pattern = "none"; // une façade est en verre lisse
  if (next.category !== "fenetre" && next.category !== "porte") next.extras = [];
  // « double sens » (B) n'a de sens que sur une porte battante
  // options de volet : valeurs valides pour le type de volet, sinon retirées
  if (next.category === "volet") {
    const slats: readonly string[] = next.shutter === "roulant" ? SLATS_ROULANT : SLATS_RIDEAU;
    next.slat = slats.includes(next.slat ?? "") ? next.slat : (slats[0] as Line["slat"]);
    if (next.shutter === "rideau" && next.box === "tunnel") next.box = "apparent"; // un rideau métallique n'a pas de coffre tunnel
  } else {
    delete next.box;
    delete next.slat;
    delete next.net;
  }
  if (next.category === "mur-rideau") {
    next.rows = Math.min(CW_ROWS_SPEC.max, Math.max(CW_ROWS_SPEC.min, Math.round(next.rows ?? next.height / CW_STOREY) || 1));
    next.cwSystem ??= "vec";
    next.cwColW = fitSizes(next.cwColW, next.leaves, next.width);
    next.cwRowH = fitSizes(next.cwRowH, next.rows, next.height);
    const vents = [...new Set(next.cwVents ?? [])].filter((i) => i < next.leaves * next.rows!).sort((a, b) => a - b);
    next.cwVents = vents.length ? vents : undefined;
    for (const k of ["cwColW", "cwRowH", "cwVents"] as const) if (next[k] === undefined) delete next[k];
  } else for (const k of ["rows", "cwSystem", "cwColW", "cwRowH", "cwVents"] as const) delete next[k];
  if (next.leafCfg?.includes("B") && !(next.category === "porte" && next.opening === "ouvrant")) delete next.leafCfg;
  if (next.leafCfg && (next.leafCfg.length !== next.leaves || !hasLeafConfig(next))) delete next.leafCfg;
  return next;
}

const P = (profile: Part, element: Part, len: number, qty: number): Piece => ({ profile, element, len, qty });

// Débit d'un ouvrage : les formules de sa gamme s'il en a une (lib/systems.ts), sinon les formules génériques (déductions fixes, à remplacer par une gamme).
export function cutList(l: Dims) {
  if (l.sys) {
    const s = systemParts(l.sys, l);
    const angle = (a: string) => (a === "90" ? "" : a === "45" ? " · 45°" : " · 45°/90°");
    return { pieces: s.pieces.map((p) => P(sysProfileKey(l.sys!.id, p.ref), `@${p.element}${angle(p.angle)}`, p.len, p.qty)), glass: s.glass, panels: s.panels, acc: s.acc, errors: s.errors };
  }
  const { category, opening, leaves: n, width: L, height: H } = l;
  const pieces: Piece[] = [];
  const glass: Pane[] = [];
  const panels: Pane[] = [];
  const dormant = () => pieces.push(P("pf.dormant", "el.dormantH", L, 2), P("pf.dormant", "el.dormantV", H, 2));

  if (category === "volet") {
    if (l.shutter === "roulant") {
      const pitch = SLAT_PITCH[(SLATS_ROULANT as readonly string[]).includes(l.slat ?? "") ? (l.slat as keyof typeof SLAT_PITCH) : "39"];
      if (l.box !== "tunnel") pieces.push(P("pf.box", "el.box", L, 1)); // tunnel : pas de coffre, le volet s'enroule dans la maçonnerie
      pieces.push(P("pf.shaft", "el.shaft", L, 1), P("pf.guide", "el.guide", H, 2), P("pf.slat", "el.slat", L - 60, Math.ceil(H / pitch)));
    }
    else pieces.push(P("pf.shaft", "el.shaft", L, 1), P("pf.guide", "el.guide", H, 2), P("pf.slatR", "el.slatR", L - 40, Math.ceil(H / 70)));
    return { pieces, glass, panels };
  }

  if (category === "garde-corps") {
    const spans = Math.ceil(L / 1200); // un poteau au plus tous les 1,2 m
    pieces.push(P("pf.post", "el.post", H, spans + 1), P("pf.rail", "el.railTop", L, 1), P("pf.rail", "el.railBottom", L, 1));
    if (l.guard === "barreaudage") pieces.push(P("pf.bar", "el.bar", H - 120, Math.ceil(L / 120)));
    else glass.push({ w: Math.round(L / spans) - 90, h: H - 150, qty: spans });
    return { pieces, glass, panels };
  }

  if (category === "mur-rideau") {
    const g = cwGrid(l);
    const add = (list: (Piece | Pane)[], key: (x: Piece & Pane) => boolean, x: Piece | Pane) => {
      const same = list.find((y) => key(y as Piece & Pane));
      if (same) same.qty += x.qty;
      else list.push(x);
    };
    const piece = (pf: Label, el: Label, len: number, qty: number) => add(pieces, (y) => y.profile === pf && y.element === el && y.len === len, P(pf, el, len, qty));
    // montants filants toute hauteur (raboutés par un manchon au-delà d'une barre), traverses coupées entre deux montants
    piece("pf.cwMullion", "el.cwMullion", g.mullion.len, g.mullion.parts * (g.cols.length + 1));
    for (const w of g.cols) piece("pf.cwTransom", "el.cwTransom", w - CW_PROFILE, g.rows.length + 1);
    if (g.system === "capot") {
      // serreur (vissé, il presse le verre sur la grille) et capot clipsé, sur chaque ligne de la grille
      for (const pf of ["pf.cwPlate", "pf.cwCover"] as const) {
        const el = pf === "pf.cwPlate" ? "el.cwPlate" : "el.cwCover";
        piece(pf, el, g.mullion.len, g.mullion.parts * (g.cols.length + 1));
        for (const w of g.cols) piece(pf, el, w - CW_PROFILE, g.rows.length + 1);
      }
    }
    for (const c of g.cells) {
      // VEC : chaque verre est collé sur un cadre porte-verre ; ouvrant (VEC ou capot) : cadre d'ouvrant à soufflet
      const frame = c.vent ? (["pf.cwVent", "el.cwVent"] as const) : g.system === "vec" ? (["pf.cwFrame", "el.cwFrame"] as const) : null;
      if (frame) for (const len of [c.pane.w, c.pane.h]) piece(frame[0], frame[1], len, 2);
      add(glass, (y) => y.w === c.pane.w && y.h === c.pane.h, { ...c.pane, qty: 1 });
    }
    return { pieces, glass, panels };
  }

  if (category === "cloison") {
    dormant();
    if (n > 1) pieces.push(P("pf.mullion", "el.mullion", H - 60, n - 1));
    glass.push({ w: Math.round((L - 60 - (n - 1) * 50) / n), h: H - 60, qty: n });
    return { pieces, glass, panels };
  }

  dormant();
  if (opening === "fixe") {
    glass.push({ w: L - 60, h: H - 60, qty: 1 });
    return { pieces, glass, panels };
  }
  if (opening === "jalousie") {
    pieces.push(P("pf.louvre", "el.louvre", H - 40, 2));
    glass.push({ w: L - 40, h: NACO_BLADE, qty: nacoBlades(H) });
    return { pieces, glass, panels };
  }

  const slide = opening === "coulissant";
  // vantaux coulissants : recouvrement de 40 mm entre vantaux voisins ; ouvrants : jeu de 30 mm
  const lv = Math.round(slide ? (L + (n - 1) * 40) / n : (L - 30) / n);
  const hv = slide ? H - 50 : H - 30;
  const drop = slide ? 70 : 100; // déduction vitrage/panneau
  pieces.push(P("pf.sash", "el.sashH", lv, 2 * n), P("pf.sash", "el.sashV", hv, 2 * n));
  if (!slide && n >= 2 && l.battement) pieces.push(P("pf.battement", "el.battement", hv, Math.floor(n / 2)));

  const w = lv - drop;
  const h = hv - drop;
  if (category === "porte" && l.infill === "pleine") panels.push({ w, h, qty: n });
  else if (category === "porte" && l.infill === "semi") {
    const top = Math.round(h * splitOf(l));
    pieces.push(P("pf.mid", "el.mid", lv, n));
    glass.push({ w, h: top, qty: n });
    panels.push({ w, h: h - top, qty: n });
  } else if (category === "porte" && l.infill === "traverse") {
    // traverse intermédiaire : deux vitrages (62 % en haut), comme sur une porte vitrée à deux parties
    const top = Math.round((h - 40) * splitOf(l));
    pieces.push(P("pf.mid", "el.mid", lv, n));
    glass.push({ w, h: top, qty: n }, { w, h: h - 40 - top, qty: n });
  } else glass.push({ w, h, qty: n });
  return { pieces, glass, panels };
}

// Grille d'un mur-rideau : montants de 50 mm d'axe en axe, le verre entre 15 mm en feuillure de chaque côté.
export const CW_PROFILE = 50;
export const CW_MIN = 300;
const CW_BAR = 6000; // longueur courante d'une barre de montant // plus petite trame fabricable (mm)
// Cotes de trames : celles saisies si elles font le total, sinon parts égales (la dernière absorbe l'arrondi).
export function splitSizes(total: number, n: number, sizes?: readonly number[]): number[] {
  if (sizes?.length === n && sizes.reduce((a, b) => a + b, 0) === total) return [...sizes];
  const e = Math.round(total / n);
  return Array.from({ length: n }, (_, i) => (i < n - 1 ? e : total - e * (n - 1)));
}
// Cotes gardées quand le total change : la dernière trame absorbe l'écart, sinon on revient aux trames égales.
function fitSizes(sizes: number[] | undefined, n: number, total: number) {
  if (sizes?.length !== n) return undefined;
  const last = total - sizes.slice(0, -1).reduce((a, b) => a + b, 0);
  return last >= CW_MIN ? [...sizes.slice(0, -1), last] : undefined;
}
// Change la cote d'une trame ; la voisine (la suivante, ou la précédente pour la dernière) compense pour garder le total. null : cote impossible.
export function setSize(sizes: readonly number[], i: number, v: number): number[] | null {
  const j = i < sizes.length - 1 ? i + 1 : i - 1;
  if (j < 0) return null;
  const next = [...sizes];
  next[j] += next[i] - Math.round(v);
  next[i] = Math.round(v);
  return next[i] >= CW_MIN && next[j] >= CW_MIN ? next : null;
}
export function cwGrid(l: Pick<Dims, "leaves" | "width" | "height" | CwKeys>) {
  const cols = splitSizes(l.width, Math.max(1, l.leaves), l.cwColW);
  const rows = splitSizes(l.height, Math.max(1, l.rows ?? (Math.round(l.height / CW_STOREY) || 1)), l.cwRowH);
  const vents = new Set(l.cwVents ?? []);
  // trames de haut en bas, de gauche à droite ; le verre déborde de 15 mm sous la grille de chaque côté
  const cells = rows.flatMap((h, r) => cols.map((w, c) => ({ r, c, w, h, vent: vents.has(r * cols.length + c), pane: { w: w - CW_PROFILE + 30, h: h - CW_PROFILE + 30 } })));
  const parts = Math.ceil(l.height / CW_BAR);
  return { system: l.cwSystem ?? "vec", cols, rows, cells, transoms: cols.length * (rows.length + 1), mullion: { parts, len: Math.ceil(l.height / parts) } };
}
// Repère tableur d'une trame : colonne en lettre, rang en chiffre depuis le haut (A1 en haut à gauche).
export const cwRef = (k: number, cols: number) => `${String.fromCharCode(65 + (k % cols))}${Math.floor(k / cols) + 1}`;
// Surface des ouvrants à soufflet d'un mur-rideau (m²).
export const cwVentArea = (l: Pick<Dims, "leaves" | "width" | "height" | CwKeys>) => cwGrid(l).cells.reduce((s, c) => s + (c.vent ? (c.w * c.h) / 1e6 : 0), 0);

// Pièces d'un même élément et d'une même longueur, regroupées pour le plan de coupe (voir lib/procure.ts).
export type ElementUse = { element: Part; len: number; qty: number; lines: number[] };

// ---------- Prix ----------
export const tariffKey = (l: Pick<Line, "category" | "opening" | "shutter" | "guard"> & Partial<Pick<Line, "cwSystem">>): TariffKey =>
  (l.category === "volet" ? `volet.${l.shutter}` : l.category === "garde-corps" ? `garde-corps.${l.guard}` : l.category === "cloison" ? "cloison.fixe" : l.category === "mur-rideau" ? `mur-rideau.${l.cwSystem ?? "vec"}` : `${l.category}.${l.opening}`) as TariffKey;

const seriesId = (s?: string) => (s ?? "").replace(/\s+/g, "").toUpperCase();
// Tarifs d'un ouvrage : le prix de sa série de profilé (K56, B65…) s'il est réglé, sinon celui de son type.
export function tariffsFor(l: Pick<Line, "category" | "opening" | "shutter" | "guard" | "series"> & Partial<Pick<Line, "cwSystem">>, s: { tariffs: Tariffs; seriesTariffs?: { series: string; key: TariffKey; price: number }[] }): Tariffs {
  const k = tariffKey(l);
  const id = seriesId(l.series);
  const hit = id ? s.seriesTariffs?.find((x) => x.key === k && seriesId(x.series) === id) : undefined;
  return hit ? { ...s.tariffs, [k]: hit.price } : s.tariffs;
}

export const billedArea = (l: Pick<Line, "width" | "height">, minArea: number) => Math.max(minArea, (l.width * l.height) / 1e6);
// Quantité facturée selon l'unité du tarif : surface (au moins minArea) ou mètre linéaire (largeur de l'ouvrage).
export function billed(l: Line, s: { minArea: number; tariffUnits?: Partial<Record<string, TariffUnit>> }) {
  const ml = s.tariffUnits?.[tariffKey(l)] === "ml";
  return { qty: ml ? l.width / 1e3 : billedArea(l, s.minArea), unit: ml ? "ml" : "m²" };
}
// « Surface 1,2 m² » ou « Longueur 2 ml » (devis, PDF, carte d'ouvrage).
export function billedText(l: Line, s: { minArea: number; tariffUnits?: Partial<Record<string, TariffUnit>> }, t: (k: "pdf.area" | "pdf.length") => string) {
  const b = billed(l, s);
  return `${t(b.unit === "ml" ? "pdf.length" : "pdf.area")} ${fmt(Math.round(b.qty * 100) / 100)} ${b.unit}`;
}

// Clés de majoration qui s'appliquent à une ligne (une option sans objet ne coûte rien).
export function surchargeKeys(l: Line): string[] {
  const keys: string[] = [];
  if (l.range === "europeen") keys.push("range.europeen");
  const group = FINISHES.find((f) => f.id === l.finish)?.group;
  if (group === "anodise" || group === "fauxbois") keys.push(`finish.${group}`);
  if (l.category === "volet") {
    if (l.control === "motorise") keys.push("control.motorise");
    if (l.box === "encastre" || l.box === "tunnel") keys.push(`volet.box.${l.box}`);
    if (l.slat === "55" || l.slat === "perforee" || l.slat === "grille") keys.push(`volet.slat.${l.slat}`);
    if (l.net) keys.push("volet.net");
    return keys;
  }
  if (l.category === "fenetre" || l.category === "porte") keys.push(...l.extras.map((e) => `extra.${e}`));
  const hasGlass = l.category === "garde-corps" ? l.guard === "verre" : !(l.category === "porte" && l.infill === "pleine");
  if (hasGlass) {
    if (l.glassType !== "clair") keys.push(`glass.${l.glassType}`);
    if (l.thickness !== "4" && l.thickness !== "5") keys.push(`thickness.${l.thickness}`);
    if (l.pattern !== "none") keys.push("pattern.any");
  }
  return keys;
}

// Mur-rideau chiffré en deux parts : la façade fixe au tarif du système, les soufflets à leur propre tarif au m²
// (cadre d'ouvrant, compas, poignée, joint : un soufflet coûte bien plus cher qu'une trame fixe). Sans soufflet, la seconde part est nulle.
export function cwPriceParts(l: Line, tariffs: Tariffs, surcharges: Record<string, number>, minArea: number, tariffUnits?: Partial<Record<string, TariffUnit>>) {
  const k = 1 + surchargeKeys(l).reduce((s, x) => s + (surcharges[x] ?? 0), 0) / 100;
  const b = billed(l, { minArea, tariffUnits });
  const ventArea = cwVentArea(l);
  const fixedQty = b.unit === "m²" ? Math.max(0, b.qty - ventArea) : b.qty; // au ml, la façade se compte sur sa largeur entière
  return {
    fixed: { qty: Math.round(fixedQty * 100) / 100, unit: b.unit, price: Math.round(fixedQty * tariffs[tariffKey(l)] * k) },
    vents: { count: l.cwVents?.length ?? 0, area: Math.round(ventArea * 100) / 100, price: Math.round(ventArea * tariffs["mur-rideau.soufflet"] * k) },
  };
}

export function unitPrice(l: Line, tariffs: Tariffs, surcharges: Record<string, number>, minArea: number, tariffUnits?: Partial<Record<string, TariffUnit>>) {
  if (l.category === "mur-rideau") {
    const p = cwPriceParts(l, tariffs, surcharges, minArea, tariffUnits);
    return p.fixed.price + p.vents.price;
  }
  const pct = surchargeKeys(l).reduce((s, k) => s + (surcharges[k] ?? 0), 0);
  return Math.round(billed(l, { minArea, tariffUnits }).qty * tariffs[tariffKey(l)] * (1 + pct / 100));
}

export const lineTotal = (l: Pick<Line, "unit" | "qty">) => l.unit * l.qty;

export const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n).replace(/[  ]/g, " ");
// Longueurs de profilé : mètres avec 2 décimales (6000 -> « 6,00 m »).
export const meters = (mm: number) => `${(mm / 1000).toFixed(2).replace(".", ",")} m`;

// Toutes les coupes d'un devis, avec le numéro d'ouvrage et la quantité multipliée par celle de la ligne.
export const allPieces = (lines: Line[]): Piece[] =>
  lines.flatMap((l, i) => cutList(l).pieces.map((p) => ({ ...p, qty: p.qty * l.qty, line: i + 1, range: l.range, finish: l.finish })));

// Accessoires nécessaires à UN ouvrage (la quantité du devis est appliquée par l'appelant) : poignées, serrures, charnières, galets, joints, moteur…
// shortcut: règles génériques (nombre de charnières, longueur de joint), à ajuster avec les gens du métier.
export function accessoriesFor(l: Pick<Line, "category" | "opening" | "leaves" | "direction" | "leafCfg" | "control" | "guard" | "extras" | "width" | "height"> & Partial<Pick<Line, "net" | CwKeys>>): { key: AccessoryKey; qty: number }[] {
  const out: Partial<Record<AccessoryKey, number>> = {};
  const add = (k: AccessoryKey, n: number) => n > 0 && (out[k] = (out[k] ?? 0) + n);
  const W = l.width / 1000;
  const H = l.height / 1000;
  const perimeter = 2 * (W + H);
  if (l.category === "volet") {
    add(l.control === "motorise" ? "acc.motor" : "acc.crank", 1);
    if (l.net) add("acc.net", 1);
    return Object.entries(out).map(([key, qty]) => ({ key: key as AccessoryKey, qty: qty! }));
  }
  if (l.category === "garde-corps") {
    add("acc.plate", 2 * (Math.ceil(l.width / 1200) + 1));
    if (l.guard === "verre") add("acc.silicone", 1);
  } else if (l.category === "mur-rideau") {
    const g = cwGrid(l);
    const nc = g.cols.length;
    const nr = g.rows.length;
    const around = g.cells.reduce((s, c) => s + (2 * (c.pane.w + c.pane.h)) / 1000, 0); // pourtour de tous les verres (m)
    const grid = ((nc + 1) * l.height + (nr + 1) * l.width) / 1000; // longueur des lignes de la grille (m)
    const vents = g.cells.filter((c) => c.vent);
    add("acc.cwBracket", (nc + 1) * (Math.ceil(l.height / 3000) + 1)); // attaches au gros œuvre : en pied, en tête et au plus tous les 3 m
    add("acc.cwTee", 2 * g.transoms); // une éclisse (connecteur) à chaque bout de traverse
    add("acc.cwSplice", (g.mullion.parts - 1) * (nc + 1)); // manchon de jonction entre deux longueurs de montant
    add("acc.cwBlock", 2 * g.cells.length); // cales d'assise sous chaque verre
    if (g.system === "capot") {
      add("acc.cwGasket", 2 * around); // joint EPDM intérieur et extérieur autour de chaque verre
      add("acc.cwScrew", Math.ceil((grid * 1000) / 250)); // vis de serreur tous les 25 cm
      add("acc.cwSealant", Math.max(1, Math.ceil(perimeter / 6))); // mastic de liaison au gros œuvre
    } else {
      add("acc.cwGasket", around); // joint côté intérieur entre cadre porte-verre et grille
      add("acc.cwStructural", Math.max(1, Math.ceil(around / 4))); // silicone structurel : le cordon qui tient le verre sur son cadre
      add("acc.cwClip", Math.ceil((around * 1000) / 300)); // pattes de maintien des cadres sur la grille, tous les 30 cm
      add("acc.cwSealant", Math.max(1, Math.ceil((perimeter + (nc - 1) * H + (nr - 1) * W) / 6))); // joint silicone extérieur entre les verres et au gros œuvre
    }
    if (vents.length) {
      add("acc.cwArm", 2 * vents.length); // deux compas (bras de projection) par soufflet
      add("acc.cwStop", vents.length); // limiteur d'ouverture : en façade, un soufflet ne s'ouvre jamais en grand
      add("acc.handle", vents.reduce((s, c) => s + (c.w > 1200 ? 2 : 1), 0)); // au-delà de 1,20 m, deux points de fermeture
      add("acc.seal", vents.reduce((s, c) => s + (2 * 2 * (c.pane.w + c.pane.h)) / 1000, 0)); // double joint (frappe intérieure et extérieure)
    }
  } else if (l.category === "cloison") {
    add("acc.silicone", Math.max(1, Math.ceil(perimeter / 8)));
  } else {
    const door = l.category === "porte";
    const mob = l.opening === "jalousie" ? 1 : leafMotion(l).filter((m) => !m.fixed).length;
    const lv = W / Math.max(l.leaves, 1);
    if (l.opening === "coulissant") {
      add("acc.roller", 2 * mob);
      add("acc.sliderLock", mob);
      if (door) add("acc.doorHandle", mob);
      add("acc.seal", perimeter + 2 * H * mob);
    } else if (l.opening === "ouvrant" || l.opening === "oscillo" || l.opening === "soufflet") {
      add(door ? "acc.doorHandle" : "acc.handle", mob);
      add("acc.hinge", mob * (door ? (l.height > 2200 ? 4 : 3) : l.height > 1500 ? 3 : 2));
      if (door) {
        add("acc.lock", mob);
        add("acc.knob", mob);
      }
      add("acc.seal", mob * 2 * (lv + H));
    } else if (l.opening === "jalousie") add("acc.crank", 1);
    if (l.extras.includes("moustiquaire")) add("acc.net", Math.max(1, mob));
    add("acc.silicone", Math.max(1, Math.ceil(perimeter / 8)));
  }
  return Object.entries(out).map(([key, qty]) => ({ key: key as AccessoryKey, qty: Math.round(qty! * 10) / 10 }));
}

// Surface de verre d'un ouvrage en m² (× quantité du devis non appliquée), avec le coefficient de prix : double vitrage ×2, 8 mm et plus ×1,5.
export function glassOf(l: Line): { id: string; area: number; weighted: number } {
  const area = cutList(l).glass.reduce((s, g) => s + (g.w * g.h * g.qty) / 1e6, 0);
  const k = l.thickness.includes("/") ? 2 : Number(l.thickness) >= 8 ? 1.5 : 1;
  return { id: l.glassType, area, weighted: area * k };
}
