import { normalize } from "./calc";
import { salePrice } from "./costing";
import { draftFromPost } from "./feed-draft";
import { analyze } from "./intake";
import type { Line, QuoteRequest, Settings } from "./model";
import { type Aliases, readLines } from "./request-reader";

// Formats acceptés à l'import et leur lecture (components/quote/importFile.ts).
export const IMPORT_MIME = {
  "image/jpeg": "image", "image/png": "image", "image/webp": "image", "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "text",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "text",
  "text/csv": "text", "text/plain": "text",
} as const;
export const IMPORT_ACCEPT = "image/*,.pdf,.docx,.xlsx,.csv,.txt";
export const IMPORT_MAX = 3_500_000;

// Texte d'une demande → ouvrages au tarif du menuisier et points à vérifier ; null si rien n'est lisible (aucune cote, aucun ouvrage).
// Relevés et tableaux par le lecteur de lignes (vocabulaire appris compris), sinon le texte libre par l'analyseur de demandes.
export function importDraft(text: string, s: Settings, aliases: Aliases = {}): { lines: Line[]; request: QuoteRequest } | null {
  const items = readLines(text, aliases);
  if (!items.length && !analyze(text).items.length) return null;
  const d = draftFromPost(items, text, "");
  return {
    lines: d.lines.map((l) => {
      const n = normalize(l);
      return { ...n, unit: salePrice(n, s) };
    }),
    request: { message: text.slice(0, 1500), siteAddress: "", wantedDate: "", fromImport: true, intake: d.intake },
  };
}
