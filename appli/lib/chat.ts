"use client";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useSyncExternalStore } from "react";
import type { ConversationView, MessageView } from "@/lib/chat";
import { api, fileSrc } from "./remote";

// Messagerie dans l'application : conversations du compte, lues et écrites sur le site avec le jeton (internet requis).
// Les non-lus sont relus régulièrement tant que l'application tourne ; un nouveau message hors de la discussion ouverte devient une notification Android.
// shortcut: sans service de notifications poussées (Firebase), rien n'arrive quand l'application est fermée ; ajouter FCM pour cela.
const POLL_MS = 30_000;

export const listConversations = () => api<ConversationView[]>("GET", "/api/conversations");
export const readMessages = (id: string, after?: string) => api<MessageView[]>("GET", `/api/conversations/${id}/messages${after ? `?after=${encodeURIComponent(after)}` : ""}`);
export const sendMessage = (id: string, body: string, files: { name: string; mime: string; data: string }[] = []) => api<MessageView>("POST", `/api/conversations/${id}/messages`, { body, files });
export const openSupport = () => api<{ id: string }>("POST", "/api/conversations", { support: true });
export const openWith = (menuisierId: string) => api<{ id: string }>("POST", "/api/conversations", { menuisierId }); // client : le menuisier d'un de ses devis
export const attachmentSrc = (id: string, mime: string) => fileSrc(`/api/attachments/${id}`, mime);

let conversations: ConversationView[] | null = null;
let viewing = ""; // discussion à l'écran : ses messages ne déclenchent pas de notification
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Notification pour chaque conversation dont le nombre de non-lus a augmenté depuis la dernière lecture.
export function newlyUnread(before: ConversationView[] | null, after: ConversationView[], open: string) {
  if (!before) return [];
  const old = new Map(before.map((c) => [c.id, c.unread]));
  return after.filter((c) => c.id !== open && !c.muted && c.unread > (old.get(c.id) ?? 0) && !c.last?.mine);
}

async function notify(list: ConversationView[]) {
  if (!list.length || !Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.schedule({
      notifications: list.map((c) => ({
        id: parseInt(c.id.replace(/-/g, "").slice(0, 7), 16), // même conversation, même notification : elle se remplace
        title: c.other.name,
        body: c.last?.body || "📎",
        extra: { conversation: c.id },
      })),
    });
  } catch {} // autorisation refusée : le badge de l'onglet reste
}

export async function refreshConversations() {
  try {
    const next = await listConversations();
    void notify(newlyUnread(conversations, next, viewing));
    conversations = next;
    emit();
  } catch {} // hors ligne : on garde la dernière liste
  return conversations;
}

export const setViewing = (id: string) => void (viewing = id);
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
export const useConversations = () => useSyncExternalStore(subscribe, () => conversations, () => null);
export const useUnread = () => useSyncExternalStore(subscribe, () => (conversations ?? []).reduce((n, c) => n + (c.muted ? 0 : c.unread), 0), () => 0);

// Relève des messages, à lancer une fois connecté ; un toucher sur la notification ouvre la discussion (onOpen).
export function startInbox(onOpen: (id: string) => void) {
  void refreshConversations();
  const timer = setInterval(() => void refreshConversations(), POLL_MS);
  const again = () => void refreshConversations();
  window.addEventListener("online", again);
  document.addEventListener("visibilitychange", again);
  let off: (() => void) | undefined;
  if (Capacitor.isNativePlatform()) {
    void LocalNotifications.requestPermissions().catch(() => {});
    void LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
      const id = (e.notification.extra as { conversation?: string } | undefined)?.conversation;
      if (id) onOpen(id);
    }).then((h) => (off = () => void h.remove()), () => {}); // coque antérieure à la 1.15 sans le plugin : pas de notification, le reste marche
  }
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", again);
    document.removeEventListener("visibilitychange", again);
    off?.();
    conversations = null;
  };
}
