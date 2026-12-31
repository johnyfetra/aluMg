"use client";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import type { WorkType } from "@/lib/model";
import { appToken, call, logout, WEB_HOME } from "./account";

// Appels au site avec le jeton du compte (fil, messagerie). Erreurs : offline, no_account (jeton absent ou révoqué), unverified, closed, not_found, blocked, too_big, error.
export async function api<T>(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<T> {
  const t = appToken();
  if (!t) throw new Error("no_account");
  let r: { status: number; data: unknown };
  try {
    r = await call(method, path, body, t);
  } catch {
    throw new Error("offline");
  }
  if (r.status === 401) {
    logout();
    throw new Error("no_account");
  }
  if (r.status >= 400) {
    const code = (r.data as { error?: string } | null)?.error;
    throw new Error(code === "closed" || code === "blocked" || code === "too_big" || code === "bad_file" || code === "unverified" || code === "quote_changed" || code === "invalid_transition" ? code : r.status === 404 ? "not_found" : "error");
  }
  return r.data as T;
}

// Fichier protégé (photo, vidéo) : une balise <img> ne peut pas envoyer le jeton, il est lu puis montré en data URL, gardé le temps de la session.
const files = new Map<string, Promise<string>>();
export function fileSrc(path: string, mime: string): Promise<string> {
  if (!files.has(path)) {
    const url = `${WEB_HOME}${path}`;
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
    files.set(path, p.catch((e) => { files.delete(path); throw e; }));
  }
  return files.get(path)!;
}

// Image servie par le site (logo /api/public/…, marque /brand/…) ou data URL : utilisable telle quelle dans l'app.
export const avatarSrc = (src: string) => (src.startsWith("/") ? `${WEB_HOME}${src}` : src);

// Vocabulaire appris du compte pour lire les demandes importées : relu en ligne, gardé dans le téléphone pour le hors ligne.
const ALIASES = "alumg.app.aliases";
export async function learnedAliases(): Promise<Record<string, WorkType>> {
  try {
    const { aliases } = await api<{ aliases: Record<string, WorkType> }>("GET", "/api/import-aliases");
    localStorage.setItem(ALIASES, JSON.stringify(aliases));
    return aliases;
  } catch {
    try {
      return JSON.parse(localStorage.getItem(ALIASES) ?? "{}");
    } catch {
      return {};
    }
  }
}
