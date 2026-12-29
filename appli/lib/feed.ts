"use client";
import { normalize } from "@/lib/calc";
import { salePrice } from "@/lib/costing";
import { draftFromPost } from "@/lib/feed-draft";
import type { FeedPage } from "@/lib/feed";
import type { PostDetail, PostView, Reaction } from "@/lib/feed-model";
import type { Quote, Settings } from "@/lib/model";
import { api, fileSrc } from "./remote";
import { nextNumber } from "./store";

// Fil des demandes dans l'application : lu sur le site avec le jeton du compte (internet requis).
// La dernière page lue est gardée dans le téléphone : hors ligne, le fil reste lisible (sans les photos).
// Répondre par un devis se fait hors ligne : le devis est créé dans le téléphone et rattaché à la demande à sa synchronisation (lib/app-sync.ts du site).
export type Filter = "forYou" | "all";
const CACHE = "alumg.app.feed";

const readCache = (f: string): FeedPage | null => {
  try {
    return (JSON.parse(localStorage.getItem(CACHE) ?? "{}") as Record<string, FeedPage>)[f] ?? null;
  } catch {
    return null;
  }
};
const writeCache = (f: string, page: FeedPage) => {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE) ?? "{}") as Record<string, FeedPage>;
    localStorage.setItem(CACHE, JSON.stringify({ ...all, [f]: page }));
  } catch {} // stockage plein : le fil reste lisible en ligne
};

// Première page (cursor absent) gardée pour le hors ligne ; « Voir plus » suit le curseur rendu par le site.
export async function loadFeed(f: Filter, cursor?: string, requests = false): Promise<FeedPage & { cached?: boolean }> {
  const q = new URLSearchParams({ ...(f === "forYou" ? { forYou: "1" } : {}), ...(requests ? { requests: "1" } : {}), ...(cursor ? { [f === "forYou" ? "offset" : "before"]: cursor } : {}) }).toString();
  const key = `${f}${requests ? ":requests" : ""}`;
  try {
    const page = await api<FeedPage>("GET", `/api/feed${q ? `?${q}` : ""}`);
    if (!cursor) writeCache(key, page);
    return page;
  } catch (e) {
    // pas de réseau, ou site indisponible : dernière page lue ; un jeton révoqué renvoie à la connexion
    const cached = !cursor && ["offline", "error"].includes((e as Error).message) ? readCache(key) : null;
    if (cached) return { ...cached, cached: true };
    throw e;
  }
}

export const loadPost = (id: string) => api<PostDetail>("GET", `/api/feed/${id}`);
export const react = (id: string, kind: Reaction | null) => api("PUT", `/api/feed/${id}/reaction`, { kind });
export const comment = (id: string, body: string) => api("POST", `/api/feed/${id}/comments`, { body });

export const postFile = (id: string, mime: string) => fileSrc(`/api/feed/files/${id}`, mime);

// Brouillon de devis local pour répondre à une demande, comme « Répondre par un devis » du site (lib/feed.ts, quoteForPost) :
// ouvrages de la demande au tarif du menuisier, client = auteur de la demande (son compte est revérifié par le site), suppositions à vérifier.
export function quoteFromPost(post: PostView, settings: Settings, quotes: Quote[]): Quote {
  const draft = draftFromPost(post.items, post.body, post.city);
  return {
    id: crypto.randomUUID(),
    number: nextNumber(quotes),
    date: new Date().toISOString(),
    status: "draft",
    client: { name: post.author.name, phone: "", address: draft.address, email: "", accountId: post.author.id },
    project: (post.body.split("\n")[0] || "Demande du fil AluMg").slice(0, 200),
    delay: "",
    notes: "",
    lines: draft.lines.map((l) => {
      const n = normalize(l);
      return { ...n, unit: salePrice(n, settings) };
    }),
    services: [],
    warranty: 12,
    discount: 0,
    progress: 0,
    rev: 0,
    terms: { tva: 0, deposit: settings.deposit, validityDays: settings.validityDays },
    request: { message: post.body.slice(0, 1500), siteAddress: draft.address, wantedDate: "", fromFeed: true, intake: draft.intake, postId: post.id },
  };
}
