"use client";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import type { AppAccount } from "@/lib/app-account";
import type { Settings } from "@/lib/model";

// Compte AluMg de l'application : connexion une seule fois (il faut internet), puis tout marche hors ligne.
// Le jeton et le compte sont gardés dans le téléphone ; dès qu'il y a du réseau, le compte est relu (abonnement, suspension).
// Formule gratuite : account.freeQuotes devis créés par mois ; un abonnement en cours (paidUntil) lève la limite.
// shortcut: le compteur du mois est tenu dans le téléphone (l'app marche hors ligne) : réinstaller le remet à zéro ; le tenir aussi côté serveur si l'abus se voit.
export const WEB_HOME = "https://alumg.vercel.app";
export const WEB_SIGNUP = `${WEB_HOME}/inscription?role=menuisier`;
export const WEB_UPGRADE = `${WEB_HOME}/abonnement`;
const KEY = "alumg.app.account";
const COUNT = "alumg.app.created";

export type Saved = { token: string; account: AppAccount };
type Count = { month: string; n: number };

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
let cache: { saved?: Saved | null; count?: Count } = {};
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
const getCount = () => (cache.count ??= read<Count>(COUNT) ?? { month: "", n: 0 });

// undefined : prérendu (rien à lire) ; null : pas encore connecté.
export const useAccount = () => useSyncExternalStore(subscribe, getSaved, () => undefined);
export const useCount = () => useSyncExternalStore(subscribe, getCount, () => ({ month: "", n: 0 }));

// ---------- formule (fonctions pures, testées) ----------
export const monthOf = (now: Date) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
export const unlimited = (a: AppAccount, now: Date) => !!a.paidUntil && Date.parse(a.paidUntil) > now.getTime();
// Devis encore possibles ce mois-ci ; null : illimité.
export function quotesLeft(a: AppAccount, c: Count, now: Date): number | null {
  if (unlimited(a, now)) return null;
  return Math.max(0, a.freeQuotes - (c.month === monthOf(now) ? c.n : 0));
}
// Entête des devis : les champs vides des réglages sont remplis avec ceux du compte, rien de ce que le menuisier a saisi n'est écrasé.
export function fillCompany(s: Settings, a: AppAccount): Settings {
  const out = { ...s };
  for (const k of Object.keys(a.company) as (keyof AppAccount["company"])[]) if (!out[k]) out[k] = a.company[k];
  return out;
}

// Prend une place dans le quota du mois (nouveau devis, copie) ; false : limite atteinte, rien n'est compté.
export function takeQuote(now = new Date()): boolean {
  const saved = getSaved();
  if (!saved) return false;
  const c = getCount();
  if (quotesLeft(saved.account, c, now) === 0) return false;
  const month = monthOf(now);
  write(COUNT, { month, n: (c.month === month ? c.n : 0) + 1 });
  return true;
}

// ---------- réseau ----------
// Requête native sur le téléphone (pas de CORS : l'app est servie depuis https://localhost), fetch dans un navigateur (développement).
async function call(method: "GET" | "POST", path: string, body?: unknown, token?: string): Promise<{ status: number; data: unknown }> {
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
