"use client";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useSyncExternalStore } from "react";
import type { NotificationView } from "@/lib/notifications";
import { api } from "./remote";

// Demandes de devis du fil dans l'application : nouvelle demande d'un client et relance d'une demande restée sans devis (lib/notifications.ts).
// Compte client : ce sont les nouvelles de ses devis (devis reçu, modifié, message, avancement), comptées sur l'onglet Demandes.
// Relues tant que l'application tourne ; une demande arrivée depuis la dernière ouverture devient une notification Android, le badge de l'onglet Fil la compte.
// shortcut: comme la messagerie (lib/chat.ts), rien n'arrive application fermée ; ajouter FCM pour cela.
const POLL_MS = 60_000;
const SEEN = "alumg.app.feedSeen";
const FEED_KINDS = new Set(["feed_request", "feed_reminder"]);

let unread: NotificationView[] = [];
let client = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const seenAt = () => { try { return localStorage.getItem(SEEN) ?? ""; } catch { return ""; } };
const setSeen = (at: string) => { try { localStorage.setItem(SEEN, at); } catch {} };

// Notifications à montrer : non lues, plus récentes que la dernière déjà montrée.
const watched = (n: NotificationView, forClient = client) => (forClient ? !!n.quoteId : FEED_KINDS.has(n.kind));
export const freshAlerts = (items: NotificationView[], since: string, forClient = client) => items.filter((n) => watched(n, forClient) && !n.read && n.at > since);

async function show(list: NotificationView[], title: (k: string) => string) {
  if (!list.length || !Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: list.slice(0, 3).map((n) => ({
        id: parseInt(n.id.replace(/-/g, "").slice(0, 7), 16),
        title: title(n.kind),
        body: n.message || "AluMg",
        extra: { post: n.postId, quote: n.quoteId },
      })),
    });
  } catch {} // autorisation refusée : le badge de l'onglet reste
}

export async function refreshAlerts(title: (k: string) => string) {
  try {
    const { items } = await api<{ items: NotificationView[] }>("GET", "/api/notifications");
    const fresh = freshAlerts(items, seenAt());
    if (fresh.length) setSeen(fresh[0].at);
    void show(fresh, title);
    unread = items.filter((n) => watched(n) && !n.read);
    emit();
  } catch {} // hors ligne : on garde le dernier compte
}

// Fil ouvert : ses demandes sont vues, sur le site aussi (notifications marquées lues une à une, les autres restent).
export function readAlerts() {
  const ids = unread.map((n) => n.id);
  if (!ids.length) return;
  unread = [];
  emit();
  for (const id of ids) void api("POST", "/api/notifications", { id }).catch(() => {});
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
export const useFeedAlerts = () => useSyncExternalStore(subscribe, () => unread.length, () => 0);

// À lancer une fois connecté ; un toucher sur la notification ouvre le fil, ou le devis pour un client (onOpen).
export function startAlerts(title: (k: string) => string, onOpen: (extra: { post?: string; quote?: string }) => void, forClient = false) {
  client = forClient;
  const again = () => void refreshAlerts(title);
  again();
  const timer = setInterval(again, POLL_MS);
  window.addEventListener("online", again);
  document.addEventListener("visibilitychange", again);
  let off: (() => void) | undefined;
  if (Capacitor.isNativePlatform())
    void LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
      const extra = (e.notification.extra ?? {}) as { post?: string; quote?: string };
      if (extra.post || extra.quote) onOpen(extra);
    }).then((h) => (off = () => void h.remove()), () => {});
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", again);
    document.removeEventListener("visibilitychange", again);
    off?.();
    unread = [];
  };
}
