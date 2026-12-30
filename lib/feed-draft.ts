import type { PostItem } from "./feed-model";
import { analyze, type AssumptionKey, DEFAULT_SIZE, toLine } from "./intake";
import { hasLeafConfig, type Line, type QuoteRequest, workPatch } from "./model";

// Ouvrages guidés, sinon lus dans le texte, sinon un ouvrage à préciser ; chaque supposition part dans « À vérifier ».
export const ONSITE_NOTE = "Prise de cotes sur place nécessaire";
export type Draft = { lines: Line[]; intake: NonNullable<QuoteRequest["intake"]>; address: string };

function fromItem(i: PostItem): { line: Line; keys: AssumptionKey[] } {
  const work = i.work ?? "fenetre";
  const patch = workPatch(work, { category: "fenetre", opening: i.opening ?? "coulissant" });
  const category = patch.category!;
  const openable = category === "fenetre" || category === "porte";
  const line = toLine({
    category, ...patch,
    ...(i.opening && openable && work !== "naco" ? { opening: i.opening } : category === "porte" ? { opening: "ouvrant" as const, leaves: 1 } : {}), // une porte sans précision : battante, un vantail
    // cotes inconnues : taille courante du type d'ouvrage (porte 90 × 210…), à vérifier
    width: i.width && i.measure !== "onsite" ? i.width : DEFAULT_SIZE[category].w,
    height: i.height && i.measure !== "onsite" ? i.height : DEFAULT_SIZE[category].h,
    ...(i.qty ? { qty: i.qty } : {}), ...(i.finish ? { finish: i.finish } : {}),
    ...(i.glassType ? { glassType: i.glassType } : {}), ...(i.range ? { range: i.range } : {}),
    ...(i.note || i.measure === "onsite" ? { note: [i.measure === "onsite" ? ONSITE_NOTE : "", i.note ?? ""].filter(Boolean).join(" · ").slice(0, 300) } : {}),
  });
  const keys: AssumptionKey[] = [];
  if (!i.width || !i.height || i.measure) keys.push("size");
  if (openable && work !== "naco" && !i.opening) keys.push("opening");
  if (hasLeafConfig(line)) keys.push("leaves"); // le client ne donne jamais le nombre de vantaux
  if (!i.finish) keys.push("finish");
  if (!i.qty) keys.push("qty");
  if (category === "volet") keys.push("control");
  if (category === "garde-corps") keys.push("guard");
  return { line, keys };
}

export function draftFromPost(items: PostItem[], body: string, city: string): Draft {
  const parsed = analyze(body);
  const guided = items.filter((i) => Object.keys(i).length > 0).map(fromItem);
  const made = guided.length
    ? guided
    : parsed.items.length
      ? parsed.items.map((i) => ({ line: toLine(i.spec), keys: i.assumptions }))
      : [{ line: toLine({ category: "fenetre", note: "À préciser avec le client" }), keys: ["size", "opening", "finish", "qty"] as AssumptionKey[] }];
  return {
    lines: made.map((m) => m.line),
    intake: { auto: true, checks: made.map((m) => ({ lineId: m.line.id, keys: m.keys })).filter((c) => c.keys.length), unsupported: parsed.unsupported, urgent: parsed.urgent },
    address: city || parsed.address,
  };
}
