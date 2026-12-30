import { z } from "zod";
import { checkFormula, evaluate } from "./formula";

// Gammes du menuisier (systèmes de profilés : K56, T55, MGI 50…), comme dans les logiciels de menuiserie : chaque gamme a ses profilés et leurs barres,
// ses variables (largeur de vantail…), ses formules de débit par élément avec l'angle de coupe, ses remplissages (verre, panneau) et sa quincaillerie.
// Un ouvrage qui choisit une gamme en garde une copie (règles) : un devis déjà fait ne change pas quand la gamme est modifiée ; les prix, eux, suivent le catalogue.

export const BASE_VARS = ["L", "H", "N"] as const; // largeur et hauteur de l'ouvrage (mm), nombre de vantaux
export const ANGLES = ["90", "45", "45/90"] as const;
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,15}$/;
const RESERVED = new Set<string>([...BASE_VARS, "min", "max", "round", "ceil", "floor", "abs"]);
const label = (max: number) => z.string().trim().min(1, "à remplir").max(max);
const formula = z.string().trim().min(1, "formule vide").max(160);

const offerSchema = z.object({ length: z.number().int().min(500).max(12000), price: z.number().min(0).max(1e8), off: z.boolean().optional() });
const rulesShape = {
  id: z.string().min(1).max(64),
  name: label(40),
  vars: z.array(z.object({ name: z.string().regex(NAME_RE, "lettres, chiffres et _ sans espace, 16 au plus"), f: formula })).max(20),
  cuts: z.array(z.object({ ref: label(40), element: label(60), len: formula, qty: formula, angle: z.enum(ANGLES) })).max(60),
  fills: z.array(z.object({ kind: z.enum(["glass", "panel"]), label: label(40), w: formula, h: formula, qty: formula })).max(20),
  acc: z.array(z.object({ name: label(60), unit: z.enum(["piece", "ml"]), qty: formula, price: z.number().min(0).max(1e8) })).max(40),
};

// Chaque formule n'utilise que L, H, N et les variables déclarées avant elle ; une variable ne porte pas le nom d'une fonction ni d'une autre variable.
function checkRules(r: { vars: { name: string; f: string }[]; cuts: { len: string; qty: string }[]; fills: { w: string; h: string; qty: string }[]; acc: { qty: string }[] }, ctx: z.RefinementCtx) {
  const names: string[] = [...BASE_VARS];
  r.vars.forEach((v, i) => {
    if (RESERVED.has(v.name) || names.includes(v.name)) ctx.addIssue({ code: "custom", path: ["vars", i, "name"], message: "nom déjà pris" });
    const e = checkFormula(v.f, names);
    if (e) ctx.addIssue({ code: "custom", path: ["vars", i, "f"], message: e });
    names.push(v.name);
  });
  const check = (path: (string | number)[], f: string) => {
    const e = checkFormula(f, names);
    if (e) ctx.addIssue({ code: "custom", path, message: e });
  };
  r.cuts.forEach((c, i) => {
    check(["cuts", i, "len"], c.len);
    check(["cuts", i, "qty"], c.qty);
  });
  r.fills.forEach((c, i) => {
    check(["fills", i, "w"], c.w);
    check(["fills", i, "h"], c.h);
    check(["fills", i, "qty"], c.qty);
  });
  r.acc.forEach((c, i) => check(["acc", i, "qty"], c.qty));
}

export const systemRulesSchema = z.object(rulesShape).superRefine(checkRules);
export type SystemRules = z.infer<typeof systemRulesSchema>;
export const profileSystemSchema = z
  .object({
    ...rulesShape,
    supplier: z.string().trim().max(60).optional(),
    applies: z.array(z.string().max(40)).max(30), // types d'ouvrage (clés de tarif : « fenetre.coulissant »…) où la gamme se propose
    profiles: z.array(z.object({ ref: label(40), offers: z.array(offerSchema).max(8) })).max(40),
  })
  .superRefine(checkRules)
  .superRefine((s, ctx) => {
    const refs = s.profiles.map((p) => p.ref);
    if (new Set(refs).size !== refs.length) ctx.addIssue({ code: "custom", path: ["profiles"], message: "profilé en double" });
    s.cuts.forEach((c, i) => !refs.includes(c.ref) && ctx.addIssue({ code: "custom", path: ["cuts", i, "ref"], message: "profilé absent de la gamme" }));
  });
export type ProfileSystem = z.infer<typeof profileSystemSchema>;

export const rulesOf = (s: ProfileSystem): SystemRules => ({ id: s.id, name: s.name, vars: s.vars, cuts: s.cuts, fills: s.fills, acc: s.acc });

// Clé d'un profilé de gamme dans le plan de coupe et le catalogue : « @<gamme>:<profilé> » (les profilés génériques sont « pf.* »).
export const sysProfileKey = (systemId: string, ref: string) => `@${systemId}:${ref}` as const;
export const isSysKey = (k: string) => k.startsWith("@");
// Nom à afficher d'un profilé ou d'un élément : texte du menuisier pour une gamme, libellé traduit sinon.
export const partName = <K extends string>(t: (k: K) => string, k: string) => (k.startsWith("@") ? k.slice(k.indexOf(":") + 1 || 1) : t(k as K));

const mm = (x: number) => Math.round(x * 2) / 2; // cotes de débit au demi-millimètre, comme sur une fiche d'atelier

export type SystemParts = {
  pieces: { ref: string; element: string; angle: (typeof ANGLES)[number]; len: number; qty: number }[];
  glass: { w: number; h: number; qty: number }[];
  panels: { w: number; h: number; qty: number }[];
  acc: { name: string; unit: "piece" | "ml"; qty: number; price: number }[];
  vars: Record<string, number>;
  errors: string[]; // élément impossible pour ces cotes (longueur nulle ou négative) : signalé, jamais compté
};

export function systemParts(r: SystemRules, dims: { width: number; height: number; leaves: number }): SystemParts {
  const env: Record<string, number> = { L: dims.width, H: dims.height, N: Math.max(1, dims.leaves) };
  const errors: string[] = [];
  const safe = (f: string, what: string) => {
    try {
      return evaluate(f, env);
    } catch (e) {
      errors.push(`${what} : ${(e as Error).message}`);
      return 0;
    }
  };
  for (const v of r.vars) env[v.name] = safe(v.f, v.name);
  const count = (f: string, what: string) => Math.max(0, Math.round(safe(f, what)));
  const pieces = r.cuts.flatMap((c) => {
    const len = mm(safe(c.len, c.element));
    const qty = count(c.qty, c.element);
    if (qty > 0 && len <= 0) errors.push(`${c.element} : longueur ${len} mm`);
    return qty > 0 && len > 0 ? [{ ref: c.ref, element: c.element, angle: c.angle, len, qty }] : [];
  });
  const fill = (kind: "glass" | "panel") =>
    r.fills.filter((f) => f.kind === kind).flatMap((f) => {
      const w = mm(safe(f.w, f.label)), h = mm(safe(f.h, f.label)), qty = count(f.qty, f.label);
      if (qty > 0 && (w <= 0 || h <= 0)) errors.push(`${f.label} : ${w} × ${h} mm`);
      return qty > 0 && w > 0 && h > 0 ? [{ w, h, qty }] : [];
    });
  const acc = r.acc.flatMap((a) => {
    const qty = Math.round(safe(a.qty, a.name) * 10) / 10;
    return qty > 0 ? [{ name: a.name, unit: a.unit, qty, price: a.price }] : [];
  });
  return { pieces, glass: fill("glass"), panels: fill("panel"), acc, vars: env, errors };
}

// Modèles de départ : les formules génériques d'AluMg, à remplacer par les déductions de la série (catalogue du fournisseur, cotes de l'atelier).
const bars = (price: number) => [{ length: 6000, price }, { length: 4000, price: Math.round((price * 0.72) / 1000) * 1000 }];
export const SYSTEM_TEMPLATES = {
  coulissant: (id: string, name: string): ProfileSystem => ({
    id, name, applies: ["fenetre.coulissant", "porte.coulissant"],
    profiles: [{ ref: "Dormant", offers: bars(60000) }, { ref: "Ouvrant", offers: bars(60000) }],
    vars: [{ name: "LV", f: "(L + (N - 1) * 40) / N" }, { name: "HV", f: "H - 50" }],
    cuts: [
      { ref: "Dormant", element: "Dormant haut et bas", len: "L", qty: "2", angle: "45" },
      { ref: "Dormant", element: "Dormant montants", len: "H", qty: "2", angle: "45" },
      { ref: "Ouvrant", element: "Ouvrant traverses", len: "LV", qty: "2 * N", angle: "45" },
      { ref: "Ouvrant", element: "Ouvrant montants", len: "HV", qty: "2 * N", angle: "45" },
    ],
    fills: [{ kind: "glass", label: "Vitrage", w: "LV - 70", h: "HV - 70", qty: "N" }],
    acc: [],
  }),
  ouvrant: (id: string, name: string): ProfileSystem => ({
    id, name, applies: ["fenetre.ouvrant", "porte.ouvrant"],
    profiles: [{ ref: "Dormant", offers: bars(60000) }, { ref: "Ouvrant", offers: bars(60000) }],
    vars: [{ name: "LV", f: "(L - 30) / N" }, { name: "HV", f: "H - 30" }],
    cuts: [
      { ref: "Dormant", element: "Dormant haut et bas", len: "L", qty: "2", angle: "45" },
      { ref: "Dormant", element: "Dormant montants", len: "H", qty: "2", angle: "45" },
      { ref: "Ouvrant", element: "Ouvrant traverses", len: "LV", qty: "2 * N", angle: "45" },
      { ref: "Ouvrant", element: "Ouvrant montants", len: "HV", qty: "2 * N", angle: "45" },
    ],
    fills: [{ kind: "glass", label: "Vitrage", w: "LV - 100", h: "HV - 100", qty: "N" }],
    acc: [],
  }),
  vide: (id: string, name: string): ProfileSystem => ({ id, name, applies: [], profiles: [], vars: [], cuts: [], fills: [], acc: [] }),
};
