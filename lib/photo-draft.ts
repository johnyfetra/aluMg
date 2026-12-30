import { normalize } from "./calc";
import { salePrice } from "./costing";
import { draftFromPost } from "./feed-draft";
import type { PostItem } from "./feed-model";
import type { Line, QuoteRequest, Settings } from "./model";

// Lecture d'une photo (route /api/photo-quote) → ouvrages au tarif du menuisier et points à vérifier. Sans dépendance serveur : site et application.
export type PhotoReading = { items: PostItem[]; text: string };
export function photoDraft(r: PhotoReading, s: Settings): { lines: Line[]; request: QuoteRequest } {
  const d = draftFromPost(r.items, r.text, "");
  return {
    lines: d.lines.map((l) => {
      const n = normalize(l);
      return { ...n, unit: salePrice(n, s) };
    }),
    request: { message: r.text, siteAddress: "", wantedDate: "", fromPhoto: true, intake: d.intake },
  };
}
