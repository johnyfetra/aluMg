"use client";
import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { call, WEB_HOME } from "./account";

// Mise à jour à chaud : dès qu'il y a du réseau, l'app lit /downloads/appli/latest.json sur le site (écrit par publish-update.sh).
// Le zip est téléchargé en arrière-plan, vérifié (SHA-256), puis activé au prochain lancement de l'app :
// jamais en pleine saisie. Un paquet qui ne démarre pas (notifyAppReady non appelé) est annulé par le plugin. Les devis (localStorage) restent.
export const BUNDLE = process.env.NEXT_PUBLIC_BUNDLE ?? "dev";
type Latest = { version: string; url: string; checksum: string; minNative: string };

// "1.9" < "1.12" : comparaison nombre par nombre (versionName de build.gradle)
export function olderThan(a: string, b: string) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}

// au tout début du lancement, avant tout réseau : confirme que ce paquet démarre
export const appReady = () => void (Capacitor.isNativePlatform() && CapacitorUpdater.notifyAppReady());

let running: Promise<void> | null = null;
export const checkUpdate = () => (running ??= check().catch(() => {}).finally(() => (running = null)));

async function check() {
  if (!Capacitor.isNativePlatform()) return;
  const r = await call("GET", `/downloads/appli/latest.json?t=${Date.now()}`);
  const m = r.data as Latest | null;
  if (r.status !== 200 || !m?.version || !m.url || !m.checksum || m.version === BUNDLE) return;
  // paquet écrit pour une coque plus récente (pont natif, plugin) : il attend un nouvel APK
  const { native } = await CapacitorUpdater.current();
  if (m.minNative && olderThan(native, m.minNative)) return;
  const { bundles } = await CapacitorUpdater.list();
  const ready = bundles.find((b) => b.version === m.version && (b.status === "pending" || b.status === "success"));
  const b = ready ?? (await CapacitorUpdater.download({ url: new URL(m.url, WEB_HOME).href, version: m.version, checksum: m.checksum }));
  await CapacitorUpdater.next({ id: b.id });
  // seulement au prochain lancement : pas de rechargement au retour de WhatsApp ou de l'impression
  await CapacitorUpdater.setMultiDelay({ delayConditions: [{ kind: "kill" }] });
}
