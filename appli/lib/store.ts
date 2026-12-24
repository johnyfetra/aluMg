"use client";
import { useSyncExternalStore } from "react";
import { type Quote, type Settings, withDefaults } from "@/lib/model";
import type { AppAccount } from "@/lib/app-account";
import { accountScope, fillCompany, subscribeAccount } from "./account";

// Données de l'application : réglages et devis gardés dans le téléphone (localStorage du WebView), sans compte ni serveur.
// shortcut: localStorage (~5 Mo) suffit pour des centaines de devis sans photo ; passer à IndexedDB si les devis portent des images.
const SETTINGS = "alumg.app.settings";
const QUOTES = "alumg.app.quotes";
// Chaque compte a ses devis et ses réglages (clés suffixées par l'identifiant du compte) ; sans compte, les clés d'origine.
// Les données d'avant ce rangement vont une seule fois au premier compte ouvert ensuite (LEGACY : son identifiant) ; les comptes suivants partent de zéro.
const LEGACY = "alumg.app.legacyOwner";
function scoped(base: string) {
  const id = accountScope();
  if (!id) return base;
  try {
    if (!localStorage.getItem(LEGACY)) {
      for (const k of [SETTINGS, QUOTES]) {
        const old = localStorage.getItem(k);
        if (old !== null && localStorage.getItem(`${k}.${id}`) === null) localStorage.setItem(`${k}.${id}`, old);
        localStorage.removeItem(k);
      }
      localStorage.setItem(LEGACY, id);
    }
  } catch {}
  return `${base}.${id}`;
}

// Premier lancement : garde-corps au mètre linéaire, le reste au m² (modifiable dans les réglages).
const APP_DEFAULTS: Partial<Settings> = { accent: "#1a74c7", tariffUnits: { "garde-corps.barreaudage": "ml", "garde-corps.verre": "ml" } };

const listeners = new Set<() => void>();
// changement de compte (connexion, déconnexion) : les écrans relisent les données de l'autre espace
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const off = subscribeAccount(cb);
  return () => {
    listeners.delete(cb);
    off();
  };
};
// instantanés gardés en mémoire : useSyncExternalStore exige la même référence tant que rien n'a changé
let cache: { scope?: string; settings?: Settings; quotes?: Quote[] } = {};
const fresh = () => {
  if (cache.scope !== accountScope()) cache = { scope: accountScope() };
  return cache;
};

function read<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value)); // stockage plein : l'erreur remonte, l'appelant prévient l'utilisateur
  cache = {};
  listeners.forEach((l) => l());
}

const getSettings = () => (fresh().settings ??= withDefaults({ ...APP_DEFAULTS, ...read<Partial<Settings>>(scoped(SETTINGS)) }));
const getQuotes = () => (fresh().quotes ??= read<Quote[]>(scoped(QUOTES)) ?? []);

// Prérendu de l'export statique : rien à lire, la page s'affiche une fois dans le téléphone.
export function useSettings() {
  const settings = useSyncExternalStore(subscribe, getSettings, () => undefined);
  return { settings, save: (s: Settings) => write(scoped(SETTINGS), s) };
}

// Entête des devis préremplie avec le compte, hors composant (connexion par le lien de retour du site).
export const fillFromAccount = (a: AppAccount) => write(scoped(SETTINGS), fillCompany(getSettings(), a));

export function useQuotes() {
  const quotes = useSyncExternalStore(subscribe, getQuotes, () => undefined);
  return { quotes, save: saveQuote, remove: (id: string) => write(scoped(QUOTES), getQuotes().filter((q) => q.id !== id)) };
}

// Numéro DV-AAAA-NNNN, à la suite du plus grand numéro de l'année.
export function nextNumber(quotes: Pick<Quote, "number">[], now = new Date()) {
  const prefix = `DV-${now.getFullYear()}-`;
  const last = Math.max(0, ...quotes.filter((q) => q.number.startsWith(prefix)).map((q) => Number(q.number.slice(prefix.length)) || 0));
  return `${prefix}${String(last + 1).padStart(4, "0")}`;
}

function saveQuote(q: Quote) {
  const all = getQuotes();
  const i = all.findIndex((x) => x.id === q.id);
  write(scoped(QUOTES), i < 0 ? [q, ...all] : all.map((x, j) => (j === i ? q : x)));
}

