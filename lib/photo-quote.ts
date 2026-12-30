import { getVercelOidcToken } from "@vercel/oidc";
import type { PostItem } from "./feed-model";
import { OPENINGS, type Opening, WORK_TYPES, type WorkType } from "./model";

// Devis depuis une photo (croquis, note manuscrite, bon de commande, message WhatsApp) : un modèle de vision transcrit la photo et relève
// chaque ouvrage tel qu'il est écrit, puis une normalisation déterministe (testée) en tire des ouvrages fiables : unités converties en mm,
// cotes impossibles écartées, quantités bornées. Le reste prend les valeurs par défaut et part dans « Points à vérifier » (lib/feed-draft.ts).

export const PHOTO_MODEL = process.env.AI_PHOTO_MODEL || "anthropic/claude-haiku-5.5"; // vision et sortie structurée, peu coûteux
const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";
const UNKNOWN = "inconnu";

export type RawItem = { work: WorkType | typeof UNKNOWN; opening: Opening | typeof UNKNOWN; width: number | null; height: number | null; unit: "mm" | "cm" | "m" | typeof UNKNOWN; qty: number | null; note: string };
export type RawReading = { text: string; items: RawItem[] };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["text", "items"],
  properties: {
    text: { type: "string", description: "Transcription fidèle du texte lisible sur la photo, sans rien inventer." },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["work", "opening", "width", "height", "unit", "qty", "note"],
        properties: {
          work: { type: "string", enum: [...WORK_TYPES, UNKNOWN] },
          opening: { type: "string", enum: [...OPENINGS, UNKNOWN] },
          width: { type: ["number", "null"], description: "Largeur telle qu'écrite (nombre seul)." },
          height: { type: ["number", "null"], description: "Hauteur telle qu'écrite (nombre seul)." },
          unit: { type: "string", enum: ["mm", "cm", "m", UNKNOWN], description: "Unité écrite à côté des cotes, sinon inconnu." },
          qty: { type: ["integer", "null"] },
          note: { type: "string", description: "Précision utile écrite pour cet ouvrage (pièce, couleur, vitrage), sinon vide." },
        },
      },
    },
  },
} as const;

const PROMPT = `Tu aides un menuisier aluminium à Madagascar à préparer un devis à partir d'une photo (croquis, note manuscrite, liste, capture de message).
Relève chaque ouvrage demandé : fenêtre, naco (jalousie), porte, volet roulant (roulant), rideau métallique (rideau), garde-corps, cloison, mur-rideau.
Ouverture : coulissant, ouvrant (à la française, battant), oscillo, soufflet (projetant), jalousie, fixe.
Recopie les cotes exactement comme écrites (« 1,20 x 1,00 m », « 120x100 », « 1200 × 1000 ») avec leur unité ; largeur d'abord, hauteur ensuite sauf indication contraire.
Une ligne « 2 fenêtres 120x100 » donne qty 2. Ce qui n'est pas lisible ou pas écrit : null ou « inconnu ». N'invente jamais une cote.
Le texte peut être en français ou en malgache (varavarankely = fenêtre, varavarana = porte).`;

async function token() {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  return getVercelOidcToken();
}

// Appel au modèle (internet et AI Gateway). Erreurs : ai_unavailable (réseau, quota, jeton), unreadable (réponse inexploitable).
export async function readPhoto(dataUrl: string, signal?: AbortSignal): Promise<RawReading> {
  let res: Response;
  try {
    res = await fetch(GATEWAY, {
      method: "POST",
      signal: signal ?? AbortSignal.timeout(45_000),
      headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: PHOTO_MODEL,
        temperature: 0,
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: [{ type: "text", text: "Voici la photo." }, { type: "image_url", image_url: { url: dataUrl, detail: "high" } }] },
        ],
        response_format: { type: "json_schema", json_schema: { name: "lecture_devis", strict: true, schema: SCHEMA } },
      }),
    });
  } catch (e) {
    console.error("[alumg] photo : passerelle injoignable", e);
    throw new Error("ai_unavailable");
  }
  if (!res.ok) {
    console.error("[alumg] photo : passerelle", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new Error("ai_unavailable");
  }
  try {
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return JSON.parse(j.choices?.[0]?.message?.content ?? "") as RawReading;
  } catch {
    throw new Error("unreadable");
  }
}

// ---------- normalisation (déterministe, testée) ----------
const MIN = 200, MAX = 6000;
const inRange = (v: number) => v >= MIN && v <= MAX;
const FACTOR = { mm: 1, cm: 10, m: 1000 } as const;

// Cotes en mm : unité écrite si elle donne des cotes possibles, sinon l'interprétation (m, cm ou mm) la plus proche d'un ouvrage courant (~1,20 m).
// « 120 x 100 » → cm, « 1,5 x 1,2 » → m, « 600 x 600 » → mm, « 200 x 210 » → cm (porte).
export function toMm(w: number | null, h: number | null, unit: RawItem["unit"]): { width?: number; height?: number } {
  const vals = [w, h].filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  if (!vals.length) return {};
  const fits = (f: number) => vals.every((v) => inRange(v * f));
  const score = (f: number) => vals.reduce((s, v) => s + Math.abs(Math.log((v * f) / 1200)), 0);
  const written = unit !== UNKNOWN && fits(FACTOR[unit]) ? FACTOR[unit] : null;
  const f = written ?? [1000, 10, 1].filter(fits).sort((a, b) => score(a) - score(b))[0];
  if (!f) return {};
  const mm = (v: number | null) => (typeof v === "number" && v > 0 ? Math.round(v * f) : undefined);
  return { width: mm(w), height: mm(h) };
}

// Ouvrages relevés → ouvrages de demande (PostItem) : type et cotes d'abord ; ouverture et quantité si elles sont sûres ; le reste par défaut.
export function itemsOf(r: RawReading): PostItem[] {
  return (Array.isArray(r.items) ? r.items : []).slice(0, 20).flatMap((i): PostItem[] => {
    const work = (WORK_TYPES as readonly string[]).includes(i.work) ? i.work : undefined;
    const { width, height } = toMm(i.width, i.height, i.unit);
    if (!work && !width && !height) return []; // ni type ni cote : rien d'exploitable
    const opening = (OPENINGS as readonly string[]).includes(i.opening) ? i.opening : undefined;
    const qty = Number.isInteger(i.qty) && i.qty! >= 1 && i.qty! <= 999 ? i.qty! : undefined;
    const note = typeof i.note === "string" && i.note.trim() ? i.note.trim().slice(0, 200) : undefined;
    return [{
      work: work as WorkType | undefined,
      opening: opening as Opening | undefined,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
      ...(qty ? { qty } : {}),
      ...(note ? { note } : {}),
    }];
  });
}

export const transcript = (r: RawReading) => (typeof r.text === "string" ? r.text.trim().slice(0, 1500) : "");
