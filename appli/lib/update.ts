"use client";
import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { call, WEB_HOME } from "./account";

// Mise à jour à chaud : l'app lit /downloads/appli/latest.json sur le site (écrit par publish-update.sh), télécharge le zip et le vérifie (SHA-256).
// Automatique (réglage par défaut) : dès qu'il y a du réseau, téléchargée en arrière-plan ; l'app propose alors de redémarrer, sinon elle s'installe au prochain lancement.
// Manuelle : Réglages > Application > « Vérifier les mises à jour », puis « Redémarrer pour installer ».
// Un paquet qui ne démarre pas (notifyAppReady non appelé) est annulé par le plugin. Les devis (localStorage) restent.
export const BUNDLE = process.env.NEXT_PUBLIC_BUNDLE ?? "dev";
type Latest = { version: string; url: string; checksum: string; minNative: string };
// latest : déjà à jour ; native : ce contenu demande un APK plus récent ; ready : téléchargée, prête à installer
export type Found = { kind: "latest" } | { kind: "native" } | { kind: "ready"; id: string; version: string };

// "1.9" < "1.12" : comparaison nombre par nombre (versionName de build.gradle)
export function olderThan(a: string, b: string) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}

const AUTO = "alumg.app.autoUpdate";
export function autoUpdateOn() {
  try {
    return localStorage.getItem(AUTO) !== "0";
  } catch {
    return true;
  }
}
export function setAutoUpdate(on: boolean) {
  try {
    localStorage.setItem(AUTO, on ? "1" : "0");
  } catch {}
}

export const canUpdate = () => Capacitor.isNativePlatform();
// au tout début du lancement, avant tout réseau : confirme que ce paquet démarre
export const appReady = () => void (canUpdate() && CapacitorUpdater.notifyAppReady());
export const nativeVersion = async () => (canUpdate() ? (await CapacitorUpdater.current()).native : "");

// Cherche et télécharge la dernière version (une seule recherche à la fois). Lève une erreur hors ligne.
let running: Promise<Found> | null = null;
export const findUpdate = () => (running ??= find().finally(() => (running = null)));

async function find(): Promise<Found> {
  if (!canUpdate()) return { kind: "latest" };
  const r = await call("GET", `/downloads/appli/latest.json?t=${Date.now()}`);
  const m = r.data as Latest | null;
  if (r.status !== 200 || !m?.version || !m.url || !m.checksum) throw new Error("offline");
  if (m.version === BUNDLE) return { kind: "latest" };
  if (m.minNative && olderThan(await nativeVersion(), m.minNative)) return { kind: "native" };
  const { bundles } = await CapacitorUpdater.list();
  const ready = bundles.find((b) => b.version === m.version && (b.status === "pending" || b.status === "success"));
  const b = ready ?? (await CapacitorUpdater.download({ url: new URL(m.url, WEB_HOME).href, version: m.version, checksum: m.checksum }));
  return { kind: "ready", id: b.id, version: b.version };
}

// Recherche automatique (ouverture, retour du réseau) : rien si l'utilisateur l'a désactivée. Rend l'id du paquet prêt, pour proposer de redémarrer.
export async function checkUpdate(): Promise<string | null> {
  if (!autoUpdateOn()) return null;
  const f = await findUpdate().catch(() => null);
  if (f?.kind !== "ready") return null;
  await CapacitorUpdater.next({ id: f.id });
  // seulement au prochain lancement : pas de rechargement au retour de WhatsApp ou de l'impression
  await CapacitorUpdater.setMultiDelay({ delayConditions: [{ kind: "kill" }] });
  return f.id;
}

// Installe tout de suite : l'app redémarre sur la nouvelle version (l'écran en cours est gardé, keepUrlPathAfterReload).
export const installNow = (id: string) => CapacitorUpdater.set({ id });
