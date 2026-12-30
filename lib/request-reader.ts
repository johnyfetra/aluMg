import type { PostItem } from "./feed-model";
import type { Opening, WorkType } from "./model";

// Lecteur de demandes et de relevés de mesures (texte d'une photo lue par OCR, d'un PDF, d'un Word, d'un Excel) : une ligne = un ouvrage.
// Gratuit et local (aucun service payant) : règles du métier, codes de repérage (F1 fenêtre, P2 porte), unité de l'en-tête (« Longueur (m) »),
// colonne surface ignorée, et vocabulaire appris du menuisier (aliases : un mot ou un code qu'il a validé pour un type d'ouvrage).

export type Aliases = Record<string, WorkType>;

const MIN = 200, MAX = 6000;
const FACTOR = { mm: 1, cm: 10, m: 1000 } as const;
type Unit = keyof typeof FACTOR | "";

// Cotes en mm : unité écrite si elle donne des cotes possibles, sinon l'interprétation (m, cm ou mm) la plus proche d'un ouvrage courant (~1,20 m).
// « 120 x 100 » → cm, « 1,5 x 1,2 » → m, « 600 x 600 » → mm, « 200 x 210 » → cm (porte).
export function toMm(w: number | null, h: number | null, unit: Unit): { width?: number; height?: number } {
  const vals = [w, h].filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  if (!vals.length) return {};
  const fits = (f: number) => vals.every((v) => v * f >= MIN && v * f <= MAX);
  const score = (f: number) => vals.reduce((s, v) => s + Math.abs(Math.log((v * f) / 1200)), 0);
  const f = (unit && fits(FACTOR[unit]) ? FACTOR[unit] : null) ?? [1000, 10, 1].filter(fits).sort((a, b) => score(a) - score(b))[0];
  if (!f) return {};
  const mm = (v: number | null) => (typeof v === "number" && v > 0 ? Math.round(v * f) : undefined);
  return { width: mm(w), height: mm(h) };
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const num = (s: string) => Number(s.replace(",", "."));

// Mots du métier (français et malgache) ; l'ordre compte : « porte-fenêtre » est une porte, « mur-rideau » avant « rideau ».
const WORDS: [RegExp, WorkType][] = [
  [/\bporte[- ]?fenetre/, "porte"], [/\bmur[- ]?rideau/, "mur-rideau"], [/\bgarde[- ]?corps|\brampe\b/, "garde-corps"],
  [/\bnaco\b|\bjalousie/, "naco"], [/\bvolet/, "roulant"], [/\brideau\b/, "rideau"], [/\bcloison/, "cloison"],
  [/\bfenetre|\bvaravarankely|\bbaie\b|\bchassis\b/, "fenetre"], [/\bporte\b|\bvaravarana\b/, "porte"],
];
const OPENS: [RegExp, Opening][] = [[/coulis/, "coulissant"], [/oscillo/, "oscillo"], [/soufflet|projetant/, "soufflet"], [/ouvrant|battant|a la francaise/, "ouvrant"], [/\bfixe\b/, "fixe"]];
// Codes de repérage d'un relevé : F1, FE2, PF3 (porte-fenêtre), P0, V1 (volet).
const CODE = /\b(pf|po|fe|fen|f|p|v)\s?-?\s?(\d{1,3})\b/i;
const CODE_WORK: Record<string, WorkType> = { pf: "porte", po: "porte", p: "porte", fe: "fenetre", fen: "fenetre", f: "fenetre", v: "roulant" };

const DIM = String.raw`(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?(?![²2a-wyz])`; // « x » reste permis : « 90x210 »
const PAIR = new RegExp(String.raw`${DIM}\s*[x×*]\s*${DIM}`, "i");
const QTY = /(?<![a-z])(?:qt[ée]?|quantit[ée]|nombre|nb)(?![a-z])\.?\s*:?\s*(\d{1,3})?/i;
const LONE = new RegExp(String.raw`(?<![a-z\d])${DIM}`, "gi");

// Clé d'alias d'une ligne : son code de repérage (lettres seules : « f », « pf ») ou son premier mot de plus de 2 lettres.
const ANY_CODE = /\b([a-z]{1,3})\s?-?\s?\d{1,3}\b/; // tout repère « lettres + numéro » (B1, VT3) : appris au premier devis validé
export function aliasKey(line: string): string | null {
  const t = fold(line);
  const code = CODE.exec(t) ?? ANY_CODE.exec(t);
  if (code) return code[1].toLowerCase();
  return t.match(/[a-z]{3,}/)?.[0] ?? null;
}

function headerUnit(text: string): Unit {
  const t = fold(text);
  return /\((mm)\)|en millimetres/.test(t) ? "mm" : /\((cm)\)|en centimetres/.test(t) ? "cm" : /\(m\)|en metres/.test(t) ? "m" : "";
}

function scan(text: string, aliases: Aliases): { item: PostItem; line: string }[] {
  const unit0 = headerUnit(text);
  const out: { item: PostItem; line: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    // surfaces (« 5,940 m² ») et prix ne sont pas des cotes
    const line = raw.replace(/ /g, " ").replace(/\d+(?:[.,]\d+)?\s*m(?:²|2)/gi, " ").replace(/\d[\d\s.]*\s*(?:ar|mga|ariary)\b/gi, " ");
    const t = fold(line);
    const pair = PAIR.exec(line);
    const lone = pair ? [] : [...line.matchAll(LONE)]; // un code de repère (F1, P0) n'est pas une cote : écarté par LONE
    const [w, wu, h, hu] = pair ? [pair[1], pair[2], pair[3], pair[4]] : [lone[0]?.[1], lone[0]?.[2], lone[1]?.[1], lone[1]?.[2]];
    if (!w || !h) continue;
    const u = ((wu || hu || unit0) ?? "").toLowerCase() as Unit;
    const { width, height } = toMm(num(w), num(h), u);
    if (!width || !height) continue;
    const key = aliasKey(line);
    const code = CODE.exec(t)?.[1]?.toLowerCase();
    const work = (key && aliases[key]) ?? WORDS.find(([re]) => re.test(t))?.[1] ?? (code ? CODE_WORK[code] : undefined);
    const opening = OPENS.find(([re]) => re.test(t))?.[1];
    const qty = Number(QTY.exec(line)?.[1] ?? /^\s*(\d{1,2})\s+[a-zà-ü]/i.exec(line)?.[1] ?? 1);
    // désignation : la ligne sans ses nombres, pour garder la pièce et le repère (« F1 Fenêtre cuisine »)
    const note = line.replace(QTY, " ").replace(PAIR, " ").replace(LONE, " ").replace(/[|;–-]+\s/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
    out.push({ line: raw, item: { ...(work ? { work } : {}), ...(opening ? { opening } : {}), width, height, ...(qty > 1 && qty < 1000 ? { qty } : {}), ...(note ? { note } : {}) } });
  }
  return out.slice(0, 40);
}

export const readLines = (text: string, aliases: Aliases = {}): PostItem[] => scan(text, aliases).map((x) => x.item);

// Ce que le menuisier a validé (texte importé → ouvrages enregistrés) devient du vocabulaire : le code ou le mot de la ligne → son type.
export function learnAliases(text: string, items: PostItem[], current: Aliases = {}): Aliases {
  const next = { ...current };
  for (const { item, line } of scan(text, {})) {
    const hit = items.find((i) => i.work && Math.abs((i.width ?? 0) - item.width!) <= 1 && Math.abs((i.height ?? 0) - item.height!) <= 1);
    const key = aliasKey(line);
    if (hit?.work && key) {
      delete next[key]; // le plus récent passe en dernier : il survit à la limite
      next[key] = hit.work;
    }
  }
  return Object.fromEntries(Object.entries(next).slice(-200));
}
