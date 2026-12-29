"use client";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { normalize } from "@/lib/calc";
import { salePrice } from "@/lib/costing";
import { draftFromPost } from "@/lib/feed-draft";
import type { FeedPage } from "@/lib/feed";
import type { PostDetail, PostView, Reaction } from "@/lib/feed-model";
import type { Quote, Settings } from "@/lib/model";
import { appToken, call, logout, WEB_HOME } from "./account";
import { nextNumber } from "./store";

// Fil des demandes dans l'application : lu sur le site avec le jeton du compte (internet requis).
// La dernière page lue est gardée dans le téléphone : hors ligne, le fil reste lisible (sans les photos).
// Répondre par un devis se fait hors ligne : le devis est créé dans le téléphone et rattaché à la demande à sa synchronisation (lib/app-sync.ts du site).
export type Filter = "forYou" | "all";
const CACHE = "alumg.app.feed";

// Erreurs : offline (pas de réseau), no_account (jeton absent ou révoqué), closed, not_found, error.
async function api<T>(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<T> {
  const t = appToken();
  if (!t) throw new Error("no_account");
  let r: { status: number; data: unknown };
  try {
    r = await call(method, path, body, t);
  } catch {
    throw new Error("offline");
  }
  if (r.status === 401) {
    logout(); // jeton révoqué : se reconnecter
    throw new Error("no_account");
  }
  if (r.status >= 400) throw new Error((r.data as { error?: string } | null)?.error === "closed" ? "closed" : r.status === 404 ? "not_found" : "error");
  return r.data as T;
}

const readCache = (f: Filter): FeedPage | null => {
  try {
    return (JSON.parse(localStorage.getItem(CACHE) ?? "{}") as Record<string, FeedPage>)[f] ?? null;
  } catch {
    return null;
  }
};
const writeCache = (f: Filter, page: FeedPage) => {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE) ?? "{}") as Record<string, FeedPage>;
    localStorage.setItem(CACHE, JSON.stringify({ ...all, [f]: page }));
  } catch {} // stockage plein : le fil reste lisible en ligne
};

// Première page (cursor absent) gardée pour le hors ligne ; « Voir plus » suit le curseur rendu par le site.
export async function loadFeed(f: Filter, cursor?: string): Promise<FeedPage & { cached?: boolean }> {
  const q = f === "forYou" ? `?forYou=1${cursor ? `&offset=${encodeURIComponent(cursor)}` : ""}` : cursor ? `?before=${encodeURIComponent(cursor)}` : "";
  try {
    const page = await api<FeedPage>("GET", `/api/feed${q}`);
    if (!cursor) writeCache(f, page);
    return page;
  } catch (e) {
    // pas de réseau, ou site indisponible : dernière page lue ; un jeton révoqué renvoie à la connexion
    const cached = !cursor && ["offline", "error"].includes((e as Error).message) ? readCache(f) : null;
    if (cached) return { ...cached, cached: true };
    throw e;
  }
}

export const loadPost = (id: string) => api<PostDetail>("GET", `/api/feed/${id}`);
export const react = (id: string, kind: Reaction | null) => api("PUT", `/api/feed/${id}/reaction`, { kind });
export const comment = (id: string, body: string) => api("POST", `/api/feed/${id}/comments`, { body });

// Photo d'une demande : lue avec le jeton (une balise <img> ne peut pas l'envoyer), puis montrée en data URL ; gardée le temps de la session.
const files = new Map<string, Promise<string>>();
export function fileSrc(id: string, mime: string): Promise<string> {
  if (!files.has(id)) {
    const url = `${WEB_HOME}/api/feed/files/${id}`;
    const headers = { Authorization: `Bearer ${appToken()}` };
    const p = Capacitor.isNativePlatform()
      ? CapacitorHttp.request({ method: "GET", url, headers, responseType: "blob", connectTimeout: 10000, readTimeout: 20000 }).then((r) => {
          if (r.status !== 200) throw new Error(String(r.status));
          return `data:${mime};base64,${r.data as string}`;
        })
      : fetch(url, { headers }).then(async (r) => {
          if (!r.ok) throw new Error(String(r.status));
          return URL.createObjectURL(await r.blob());
        });
    files.set(id, p.catch((e) => { files.delete(id); throw e; })); // échec (réseau) : on réessaiera au prochain affichage
  }
  return files.get(id)!;
}

// Logo d'un menuisier servi par le site (chemin /api/public/…), photo de profil en data URL : rendus utilisables dans l'app.
export const avatarSrc = (src: string) => (src.startsWith("/") ? `${WEB_HOME}${src}` : src);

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
