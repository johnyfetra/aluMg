import type { PostQuote, QuoteSort } from "./feed-model";
import { coversCountry } from "./mg-regions";
import type { Specialty, WorkType } from "./model";

// « Pour vous » : fraîcheur (demi-vie 3 jours) × (zone, spécialités, peu de concurrents, précision, photos, réactions).
// Une demande déjà traitée descend sans disparaître.
export type Candidate = {
  at: Date;
  place: string;
  works: WorkType[];
  sized: number; // part des ouvrages dont on connaît largeur et hauteur (0 à 1)
  photos: number;
  answers: number;
  engagement: number;
  answered: boolean;
};
export type Joiner = { city: string; zones: string[]; specialties: readonly Specialty[] };

export const HALF_LIFE_H = 72;
const W = { local: 1.2, specialty: 0.8, competition: 0.6, detail: 0.4, photo: 0.2, engagement: 0.2 } as const;

const WORK_SPECIALTY: Record<WorkType, Specialty> = {
  fenetre: "fenetres", naco: "fenetres", porte: "portes", roulant: "volets", rideau: "volets",
  "garde-corps": "garde-corps", cloison: "cloisons", "mur-rideau": "vitrerie",
};

const words = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

export function isLocal(place: string, j: Joiner) {
  if (coversCountry(j.zones)) return true;
  const mine = new Set([j.city, ...j.zones].flatMap(words));
  return mine.size > 0 && words(place).some((w) => mine.has(w));
}

export function relevance(c: Candidate, j: Joiner, now: number): number {
  const ageH = Math.max(0, (now - c.at.getTime()) / 3_600_000);
  const fresh = 0.5 ** (ageH / HALF_LIFE_H);
  // sans spécialité déclarée, on ne sait pas : neutre plutôt que pénalisant
  const specialty = !j.specialties.length || !c.works.length ? 0.5 : c.works.some((w) => j.specialties.includes(WORK_SPECIALTY[w])) ? 1 : 0;
  const score = fresh * (1 + W.local * Number(isLocal(c.place, j)) + W.specialty * specialty + W.competition / (1 + c.answers) + W.detail * c.sized + W.photo * Math.min(1, c.photos) + W.engagement * Math.min(1, Math.log1p(c.engagement) / Math.log(10)));
  return c.answered ? score * 0.25 : score;
}

export function rank<T extends Candidate>(list: T[], j: Joiner, now = Date.now()): T[] {
  return list.map((c) => ({ c, s: relevance(c, j, now) })).sort((a, b) => b.s - a.s || b.c.at.getTime() - a.c.at.getTime()).map((x) => x.c);
}

// Devis reçus : prix relatif, note lissée (2 avis ne valent pas 40), proximité, vérifié, garantie d'un an, pose comprise.
const PRIOR = { avg: 3.5, weight: 3 }; // un menuisier sans avis vaut une note moyenne, pas zéro
export const ratingScore = (r: PostQuote["rating"]) => (r.avg * r.count + PRIOR.avg * PRIOR.weight) / (r.count + PRIOR.weight) / 5;

function quoteScore(q: PostQuote, cheapest: number) {
  const price = q.ttc && cheapest > 0 ? cheapest / q.ttc : 0;
  const extras = 0.05 * Number((q.perks?.warranty ?? 0) >= 12) + 0.05 * Number(!!q.perks?.pose);
  return 0.4 * price + 0.3 * ratingScore(q.rating) + 0.15 * Number(q.local) + 0.05 * Number(q.menuisier.verified) + extras;
}

export function orderQuotes(list: PostQuote[], by: QuoteSort): PostQuote[] {
  const priced = list.filter((q) => q.ttc !== null);
  const cheapest = Math.min(...priced.map((q) => q.ttc!));
  const key: Record<QuoteSort, (q: PostQuote) => number> = {
    best: (q) => -quoteScore(q, cheapest),
    price: (q) => q.ttc!,
    rating: (q) => -ratingScore(q.rating),
    near: (q) => -(Number(q.local) + quoteScore(q, cheapest) / 10),
  };
  return [...priced.sort((a, b) => key[by](a) - key[by](b)), ...list.filter((q) => q.ttc === null)];
}
