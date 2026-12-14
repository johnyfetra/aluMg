"use client";
import { Capacitor } from "@capacitor/core";
import { Device } from "@capacitor/device";
import { useSyncExternalStore } from "react";
import { call } from "./account";

// Licence de l'application : gratuite, hors ligne et sans limite tant que l'équipe n'a pas activé l'interrupteur de l'administration.
// Dès que le téléphone a du réseau, l'app demande au serveur si la licence est activée ; si oui, l'essai de ce téléphone commence
// (date tenue par le serveur, la même après une réinstallation), puis l'abonnement du site est demandé pour créer des devis.
// Hors ligne, le dernier contrôle reste valable ; remettre l'horloge du téléphone en arrière ne rend pas de jours (heure la plus tardive retenue).
const KEY = "alumg.app.licence";
const DAY = 864e5;

export type LicenceCache = { enforced: boolean; startedAt?: string; serverNow?: string; days?: number; localAt: number; maxLocal: number; warned?: boolean };
export type Licence = { state: "free" } | { state: "trial"; left: number; endsAt: number } | { state: "expired" };

// fonction pure, testée : état de la licence à l'instant now (temps local)
export function licenceState(c: LicenceCache | null, now: number): Licence {
  if (!c?.enforced || !c.startedAt || !c.serverNow || !c.days) return { state: "free" };
  const local = Math.max(now, c.maxLocal);
  const elapsed = Date.parse(c.serverNow) - Date.parse(c.startedAt) + Math.max(0, local - c.localAt);
  if (!Number.isFinite(elapsed)) return { state: "free" }; // réponse illisible : jamais prise pour un essai terminé
  const left = Math.ceil((c.days * DAY - Math.max(0, elapsed)) / DAY);
  return left > 0 ? { state: "trial", left, endsAt: local + (c.days * DAY - Math.max(0, elapsed)) } : { state: "expired" };
}

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
let cache: LicenceCache | null | undefined;
function read(): LicenceCache | null {
  if (cache !== undefined) return cache;
  try {
    return (cache = JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return (cache = null);
  }
}
function write(c: LicenceCache) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {}
  cache = c;
  listeners.forEach((l) => l());
}

export const useLicenceCache = () => useSyncExternalStore(subscribe, read, () => null);
export const markWarned = () => {
  const c = read();
  if (c) write({ ...c, warned: true });
};

async function deviceId() {
  if (Capacitor.isNativePlatform()) return (await Device.getId()).identifier;
  // navigateur (développement) : identifiant tiré au sort, gardé dans ce navigateur
  let id = localStorage.getItem("alumg.app.device");
  if (!id) localStorage.setItem("alumg.app.device", (id = crypto.randomUUID()));
  return id;
}

// Contrôle en ligne (ouverture de l'app, retour du réseau). Hors ligne ou réponse illisible : rien ne change.
export async function refreshLicence() {
  try {
    const r = await call("POST", "/api/app/licence", { device: await deviceId() });
    const d = r.data as { enforced?: unknown; startedAt?: unknown; now?: unknown; days?: unknown } | null;
    if (r.status !== 200 || typeof d?.enforced !== "boolean") return;
    const prev = read();
    const now = Date.now();
    if (!d.enforced) return write({ enforced: false, localAt: now, maxLocal: now });
    if (typeof d.startedAt !== "string" || typeof d.now !== "string" || typeof d.days !== "number") return;
    write({ enforced: true, startedAt: d.startedAt, serverNow: d.now, days: d.days, localAt: now, maxLocal: now, warned: !!prev?.enforced && prev.warned });
  } catch {}
}

// Heure la plus tardive vue sur ce téléphone, gardée à chaque ouverture.
export function seeNow() {
  const c = read();
  if (c && Date.now() > c.maxLocal) write({ ...c, maxLocal: Date.now() });
}
