import { describe, expect, it } from "vitest";
import { type Candidate, HALF_LIFE_H, isLocal, orderQuotes, rank, ratingScore, relevance } from "./feed-rank";

const now = Date.parse("2026-12-29T12:00:00Z");
const h = (n: number) => new Date(now - n * 3_600_000);
const base: Candidate = { at: h(1), place: "Ivandry, Antananarivo", works: ["fenetre"], sized: 1, photos: 0, answers: 0, engagement: 0, answered: false };
const me = { city: "Antananarivo", zones: ["Ivandry", "Ambohipo"], specialties: ["fenetres", "portes"] as const };

describe("pertinence du fil pour un menuisier", () => {
  it("reconnaît la zone sans accents ni casse", () => {
    expect(isLocal("IVANDRY", me)).toBe(true);
    expect(isLocal("Toamasina", me)).toBe(false);
    expect(isLocal("Ivandry", { city: "", zones: [], specialties: [] })).toBe(false);
  });

  it("perd la moitié de son poids tous les 3 jours", () => {
    const fresh = relevance({ ...base, at: h(0) }, me, now);
    expect(relevance({ ...base, at: h(HALF_LIFE_H) }, me, now)).toBeCloseTo(fresh / 2, 5);
  });

  it("met devant la zone, la spécialité, la faible concurrence et la précision", () => {
    const local = relevance(base, me, now);
    expect(relevance({ ...base, place: "Mahajanga" }, me, now)).toBeLessThan(local);
    expect(relevance({ ...base, works: ["roulant"] }, me, now)).toBeLessThan(local);
    expect(relevance({ ...base, answers: 5 }, me, now)).toBeLessThan(local);
    expect(relevance({ ...base, sized: 0 }, me, now)).toBeLessThan(local);
    expect(relevance({ ...base, photos: 2 }, me, now)).toBeGreaterThan(local);
  });

  it("une demande déjà traitée descend sous une nouvelle, même moins précise", () => {
    const done = { ...base, answered: true };
    const other = { ...base, sized: 0, place: "Mahajanga" };
    expect(rank([done, other], me, now)).toEqual([other, done]);
  });

  it("une demande proche d'hier passe devant une demande lointaine de l'instant", () => {
    const near = { ...base, at: h(24) };
    const far = { ...base, at: h(0), place: "Toliara", works: ["cloison" as const] };
    expect(rank([far, near], me, now)[0]).toBe(near);
  });
});

describe("devis reçus par le client", () => {
  const q = (id: string, ttc: number | null, rating: { avg: number; count: number }, local = false, verified = false) =>
    ({ id, number: "", status: "sent", menuisier: { id, name: id, avatar: "", role: "menuisier", slug: "", city: "", verified }, ttc, delay: "", at: "", mine: false, rating, local, perks: null }) as const;
  const cheap = q("cheap", 500000, { avg: 3, count: 2 });
  const rated = q("rated", 560000, { avg: 4.9, count: 40 }, true, true);
  const far = q("far", 520000, { avg: 0, count: 0 });
  const draft = q("draft", null, { avg: 5, count: 10 }, true);
  const list = [cheap, far, draft, rated];

  it("trie par prix, par note, par proximité ; un devis sans montant reste en dernier", () => {
    expect(orderQuotes(list, "price").map((x) => x.id)).toEqual(["cheap", "far", "rated", "draft"]);
    expect(orderQuotes(list, "rating").map((x) => x.id)).toEqual(["rated", "far", "cheap", "draft"]);
    expect(orderQuotes(list, "near")[0].id).toBe("rated");
    expect(orderQuotes(list, "best").at(-1)?.id).toBe("draft");
  });

  it("pertinence : un menuisier bien noté, proche et vérifié passe devant un devis à peine moins cher", () => {
    expect(orderQuotes(list, "best")[0].id).toBe("rated");
  });

  it("à prix et note proches, la garantie et la pose comprise font la différence", () => {
    const bare = { ...q("bare", 500000, { avg: 4, count: 10 }), perks: { warranty: 0, pose: false, series: [], since: null, done: 0, answeredH: 1, note: "" } };
    const full = { ...q("full", 510000, { avg: 4, count: 10 }), perks: { warranty: 12, pose: true, series: ["K56"], since: 2015, done: 8, answeredH: 3, note: "" } };
    expect(orderQuotes([bare, full], "best")[0].id).toBe("full");
  });

  it("deux bons avis ne valent pas quarante", () => {
    expect(ratingScore({ avg: 5, count: 2 })).toBeLessThan(ratingScore({ avg: 4.8, count: 40 }));
  });
});

describe("zone « Madagascar »", () => {
  it("rend toute demande locale pour un menuisier qui couvre tout le pays", () => {
    expect(isLocal("Toliara centre", { city: "Antananarivo", zones: ["Madagascar"], specialties: [] })).toBe(true);
    expect(isLocal("Toliara centre", { city: "Antananarivo", zones: ["Itasy"], specialties: [] })).toBe(false);
  });
});
