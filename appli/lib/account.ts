"use client";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import type { AppAccount } from "@/lib/app-account";
import type { Settings } from "@/lib/model";

// Compte AluMg de l'application : connexion une seule fois (il faut internet), puis tout marche hors ligne.
// Le jeton et le compte sont gardés dans le téléphone ; dès qu'il y a du réseau, le compte est relu (abonnement, suspension).
// La connexion est facultative : elle sert à l'abonnement (paidUntil), demandé seulement quand la licence est activée et l'essai fini (lib/licence.ts).
// NEXT_PUBLIC_ALUMG_WEB="" en développement : API servie par le serveur local à travers appli/next.config.ts (ALUMG_DEV_API)
export const WEB_HOME = process.env.NEXT_PUBLIC_ALUMG_WEB ?? "https://alumg.vercel.app";
export const WEB_UPGRADE = `${WEB_HOME}/abonnement`;
const KEY = "alumg.app.account";
const VERIFIER = "alumg.app.verifier"; // secret du retour depuis le site (PKCE, voir lib/app-handoff.ts du site), gardé jusqu'à son usage
const GUEST = "alumg.app.guest"; // essai sans compte choisi au premier lancement : l'app s'ouvre directement, hors ligne compris

export type Saved = { token: string; account: AppAccount };

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
let cache: { saved?: Saved | null; guest?: boolean } = {};
function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  cache = {};
  listeners.forEach((l) => l());
}
const getSaved = () => (cache.saved === undefined ? (cache.saved = read<Saved>(KEY)) : cache.saved);

// undefined : prérendu (rien à lire) ; null : pas encore connecté.
export const useAccount = () => useSyncExternalStore(subscribe, getSaved, () => undefined);
// Espace des données du téléphone (lib/store.ts) : un par compte ; "" sans compte, ou compte enregistré avant que le serveur ne donne son identifiant.
export const accountScope = () => getSaved()?.account.id ?? "";
export { subscribe as subscribeAccount };
export const appToken = () => getSaved()?.token ?? "";
// Espace du compte : client (demandes et devis reçus) ou menuisier ; un compte gardé avant l'arrivée du rôle est un menuisier (seul admis alors).
export const isClient = (s: Saved | null | undefined) => s?.account.role === "client";
const getGuest = () => (cache.guest === undefined ? (cache.guest = read<boolean>(GUEST) === true) : cache.guest);
export const useGuest = () => useSyncExternalStore(subscribe, getGuest, () => false);
// Essayer sans compte : ni internet, ni inscription ; le compte n'est demandé que pour activer l'abonnement.
export const tryWithoutAccount = () => write(GUEST, true);

// ---------- formule (fonctions pures, testées) ----------
export const unlimited = (a: AppAccount, now: Date) => !!a.paidUntil && Date.parse(a.paidUntil) > now.getTime();
// Entête des devis : les champs vides des réglages sont remplis avec ceux du compte, rien de ce que le menuisier a saisi n'est écrasé.
export function fillCompany(s: Settings, a: AppAccount): Settings {
  const out = { ...s };
  for (const k of Object.keys(a.company) as (keyof AppAccount["company"])[]) if (!out[k]) out[k] = a.company[k];
  return out;
}

// ---------- réseau ----------
// Requête native sur le téléphone (pas de CORS : l'app est servie depuis https://localhost), fetch dans un navigateur (développement).
export async function call(method: "GET" | "POST" | "PUT", path: string, body?: unknown, token?: string): Promise<{ status: number; data: unknown }> {
  const url = `${WEB_HOME}${path}`;
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.request({ method, url, headers, data: body, connectTimeout: 10000, readTimeout: 10000 });
    return { status: r.status, data: typeof r.data === "string" ? JSON.parse(r.data || "null") : r.data }; // selon le téléphone, objet ou texte JSON
  }
  const r = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}

// Erreurs rendues à l'écran de connexion : invalid_credentials, not_menuisier, suspended, rate_limited, offline.
export async function login(identifier: string, password: string): Promise<Saved> {
  let r: { status: number; data: unknown };
  try {
    r = await call("POST", "/api/app/login", { identifier, password });
  } catch {
    throw new Error("offline");
  }
  const d = r.data as { token?: string; account?: AppAccount; error?: string } | null;
  if (r.status === 200 && d?.token && d.account) {
    const saved = { token: d.token, account: d.account };
    write(KEY, saved);
    return saved;
  }
  throw new Error(r.status === 429 ? "rate_limited" : d?.error ?? "offline");
}

// Relecture du compte quand il y a du réseau ; hors ligne, on garde le dernier connu. Jeton révoqué (401) : retour à l'écran de connexion.
export async function refreshAccount() {
  const saved = getSaved();
  if (!saved) return;
  try {
    const r = await call("GET", "/api/app/me", undefined, saved.token);
    if (r.status === 401) write(KEY, null);
    else if (r.status === 200 && r.data) write(KEY, { ...saved, account: r.data as AppAccount });
  } catch {}
}

export const logout = () => write(KEY, null);

// Inscription sur le site : une fois le compte créé et vérifié, la page /retour-app rouvre l'app (mg.alumg.devis://connexion?code=…), déjà connectée.
// Le secret reste le même tant qu'il n'a pas servi : l'app peut être fermée pendant l'inscription.
const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function signupUrl() {
  let verifier = read<string>(VERIFIER);
  if (!verifier) {
    verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    write(VERIFIER, verifier);
  }
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return `${WEB_HOME}/inscription?role=menuisier&next=${encodeURIComponent(`/retour-app?c=${challenge}`)}`;
}

// Lien de retour reçu du site. Erreurs : invalid_code (périmé ou ouvert sur un autre téléphone), rate_limited, offline.
export async function loginWithLink(url: string): Promise<Saved | null> {
  const code = /^mg\.alumg\.devis:\/\/connexion\?code=([\w-]{32})$/.exec(url)?.[1];
  const verifier = read<string>(VERIFIER);
  if (!code || !verifier) return null; // pas de lien, ou déjà utilisé (relance de l'app par le même lien)
  let r: { status: number; data: unknown };
  try {
    r = await call("POST", "/api/app/handoff/exchange", { code, verifier });
  } catch {
    throw new Error("offline");
  }
  const d = r.data as { token?: string; account?: AppAccount } | null;
  if (r.status === 200 && d?.token && d.account) {
    const saved = { token: d.token, account: d.account };
    write(VERIFIER, null);
    write(KEY, saved);
    return saved;
  }
  throw new Error(r.status === 429 ? "rate_limited" : r.status === 401 ? "invalid_code" : "offline");
}

// Partage au client : le devis (et l'entête des réglages) est synchronisé avec le compte, puis son lien /d/<code> est rendu.
// Le client qui l'ouvre crée son compte client et retrouve le devis dans son espace. Erreurs : no_account, offline, locked, incomplete, error.
// Réponse à une demande du fil (request.postId) : le site l'envoie aussi au client dans son espace (sent).
export async function syncQuote(quote: unknown, settings: Settings): Promise<{ url: string; number: string; sent: boolean }> {
  const saved = getSaved();
  if (!saved) throw new Error("no_account");
  let r: { status: number; data: unknown };
  try {
    r = await call("POST", "/api/app/quotes", { quote, settings }, saved.token);
  } catch {
    throw new Error("offline");
  }
  const d = r.data as { token?: string; number?: string; sent?: boolean; error?: string } | null;
  if (r.status === 200 && d?.token) return { url: `${WEB_HOME}/d/${d.token}`, number: d.number ?? "", sent: !!d.sent };
  if (r.status === 401) {
    write(KEY, null); // jeton révoqué : se reconnecter
    throw new Error("no_account");
  }
  throw new Error(d?.error === "locked" || d?.error === "incomplete" ? d.error : "error");
}

// Message à l'équipe AluMg depuis l'application (bulle « Messages du site » de l'administration), au nom du compte connecté.
export async function sendToTeam(message: string): Promise<boolean> {
  const saved = getSaved();
  if (!saved) return false;
  try {
    // numéro du compte, sinon celui de l'entête (les plus anciens comptes n'ont pas de numéro) : l'équipe rappelle sur ce numéro
    const r = await call("POST", "/api/site-messages", { name: saved.account.name, phone: saved.account.phone || saved.account.company.phone, message, page: "/app" });
    return r.status === 201;
  } catch {
    return false;
  }
}
