"use client";
import useSWR, { mutate } from "swr";
import useSWRInfinite from "swr/infinite";
import type { SessionUser } from "./auth";
import { type Market, type Quote, type Receipt, type Settings } from "./model";
import type { DirectoryEntry, DirectorySummary, PortfolioInput, PortfolioItem, Profile, ProfileInput, PublicMenuisier, PublicWork } from "./profiles";
import type { ClientQuote, EventView, LineComment } from "./workflow";
import type { NotificationView } from "./notifications";
import type { ContactView } from "./contacts";
import type { ConversationView, MessageView } from "./chat";
import type { Acquaintance, Author, PostDetail } from "./feed-model";
import type { FeedPage } from "./feed";
import type { ConversationInfo, Person } from "./chat-info";
import type { FeedbackRow } from "./feedback";
import type { PaymentRow, Subscription } from "./billing";
import type { DemoRow } from "./demos";
import type { SiteMessageRow } from "./site-messages";
import type { PublicSocial, SocialLink } from "./social";
import type { AccountConfig, AdminQuote, AdminQuoteRow, AdminStats, AdminUser, AdminUserRow, AuditRow, PageOf } from "./admin";
import { clearOffline, isCached, readCached, writeCached } from "./offline";

class ApiError extends Error {
  constructor(public status: number, public code: string, public issues: string[] = []) {
    super(code);
  }
}

// Une session expirée renvoie 401 : on repart vers la connexion.
async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  // coupure réseau : fetch lève une TypeError ; on la rend reconnaissable (status 0) pour afficher « connexion impossible »
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
  if (!res) {
    // hors connexion : une lecture déjà faite repart de sa dernière copie, le reste demande le réseau
    const copy = method === "GET" && isCached(url) ? readCached<T>(url) : undefined;
    if (copy !== undefined) return copy;
    throw new ApiError(0, "network");
  }
  if (res.status === 401 && !url.startsWith("/api/auth/") && typeof location !== "undefined") location.replace("/connexion");
  const data = await res.json().catch(() => ({}));
  // compte pas encore vérifié : toute action est refusée, on renvoie vers l'écran de vérification
  if (res.status === 403 && data.error === "unverified" && typeof location !== "undefined" && !location.pathname.startsWith("/verification")) location.replace("/verification");
  if (!res.ok) throw new ApiError(res.status, data.error ?? "error", Array.isArray(data.issues) ? data.issues : []);
  if (method === "GET") writeCached(url, data);
  return data as T;
}
export const fetcher = <T,>(url: string) => request<T>("GET", url);

export { ApiError, request };

export const useMe = () => useSWR<Pick<SessionUser, "id" | "email" | "name" | "phone" | "avatar" | "role" | "verified" | "mustChangePassword">>("/api/me", fetcher, { revalidateOnFocus: false });

export function useSettings() {
  const { data, mutate, isLoading, error } = useSWR<Settings>("/api/settings", fetcher, { revalidateOnFocus: false });
  const save = async (s: Settings) => {
    const saved = await request<Settings>("PUT", "/api/settings", s);
    await mutate(saved, false);
    return saved;
  };
  return { settings: data, loading: isLoading, error, retry: () => mutate(), save };
}

// Encaissements d'un devis : ajout et suppression renvoient la liste à jour.
export function useReceipts(id: string) {
  const url = `/api/quotes/${id}/receipts`;
  const { data, mutate, isLoading, error } = useSWR<Receipt[]>(url, fetcher, { revalidateOnFocus: false });
  const add = async (r: Omit<Receipt, "id">) => mutate(await request<Receipt[]>("POST", url, r), false);
  const remove = async (rid: string) => mutate(await request<Receipt[]>("DELETE", `${url}/${rid}`), false);
  return { receipts: data, loading: isLoading, error, retry: () => mutate(), add, remove };
}

// Catalogue des fournisseurs propre à un devis ({ market: null } : le devis suit le catalogue général).
export function useQuoteCatalog(id: string | undefined) {
  const { data, mutate, isLoading } = useSWR<{ market: Market | null }>(id ? `/api/quotes/${id}/catalog` : null, fetcher, { revalidateOnFocus: false });
  const save = async (market: Market) => {
    const r = await request<{ market: Market | null }>("PUT", `/api/quotes/${id}/catalog`, market);
    await mutate(r, false);
  };
  const reset = async () => {
    await request("DELETE", `/api/quotes/${id}/catalog`);
    await mutate({ market: null }, false);
  };
  return { market: data?.market ?? null, loading: isLoading, save, reset };
}

export function useQuotes() {
  const { data, mutate, isLoading, error } = useSWR<Quote[]>("/api/quotes", fetcher, { revalidateOnFocus: false });
  const save = async (q: Quote, isNew: boolean) => {
    const saved = isNew ? await request<Quote>("POST", "/api/quotes", q) : await request<Quote>("PUT", `/api/quotes/${q.id}`, q);
    await mutate();
    return saved;
  };
  const remove = async (id: string) => {
    await request("DELETE", `/api/quotes/${id}`);
    await mutate();
  };
  return { quotes: data, loading: isLoading, error, retry: () => mutate(), save, remove };
}

// Session pour les pages publiques : jamais de redirection, renvoie null si personne n'est connecté.
export type SessionInfo = Pick<SessionUser, "id" | "email" | "name" | "phone" | "avatar" | "role" | "verified" | "mustChangePassword" | "mfa">;
export const useSession = () =>
  useSWR<SessionInfo | null>(
    "session",
    async () => {
      const r = await fetch("/api/session").catch(() => null);
      if (!r) return readCached<SessionInfo | null>("/api/session") ?? null;
      const data = r.ok ? ((await r.json()) as SessionInfo | null) : null;
      writeCached("/api/session", data);
      return data;
    },
    { revalidateOnFocus: false },
  );

export async function logout() {
  await request("POST", "/api/auth/logout");
  await clearOffline();
  await mutate(() => true, undefined, { revalidate: false });
}

// Où envoyer un utilisateur selon son rôle.
export const homeFor = (role?: SessionInfo["role"]) => (role === "client" ? "/espace-client" : role === "admin" ? "/admin" : "/tableau-de-bord");

export const useDirectory = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<DirectoryEntry[]>(`/api/public/menuisiers${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};
export const useDirectorySummary = () => useSWR<DirectorySummary>("/api/public/directory", fetcher, { revalidateOnFocus: false });
export const useMenuisier = (slug: string) => useSWR<PublicMenuisier>(`/api/public/menuisiers/${slug}`, fetcher, { revalidateOnFocus: false });

export const useClientQuotes = () => useSWR<ClientQuote[]>("/api/client/quotes", fetcher, { revalidateOnFocus: false });
export const useClientQuote = (id: string) => useSWR<ClientQuote>(`/api/client/quotes/${id}`, fetcher, { refreshInterval: 10000 });
// `live` : la discussion du devis se rafraîchit toute seule (l'autre partie peut écrire à tout moment)
export const useEvents = (quoteId: string | null, live = false) => useSWR<EventView[]>(quoteId ? `/api/quotes/${quoteId}/events` : null, fetcher, { revalidateOnFocus: live, refreshInterval: live ? 6000 : 0 });

export function useProfile() {
  const { data, mutate, isLoading } = useSWR<Profile>("/api/profile", fetcher, { revalidateOnFocus: false });
  const save = async (input: ProfileInput) => {
    const saved = await request<Profile>("PUT", "/api/profile", input);
    await mutate(saved, false);
    return saved;
  };
  return { profile: data, loading: isLoading, save };
}

export function usePortfolio() {
  const { data, mutate, isLoading } = useSWR<PortfolioItem[]>("/api/portfolio", fetcher, { revalidateOnFocus: false });
  const save = async (input: PortfolioInput, id?: string) => {
    await (id ? request("PUT", `/api/portfolio/${id}`, input) : request("POST", "/api/portfolio", input));
    await mutate();
  };
  const remove = async (id: string) => {
    await request("DELETE", `/api/portfolio/${id}`);
    await mutate();
  };
  return { items: data, loading: isLoading, save, remove };
}

// ---------- Messagerie (interrogation régulière : simple et robuste ; à remplacer par SSE/WebSocket si la charge l'exige) ----------
export const useConversations = (enabled = true) => useSWR<ConversationView[]>(enabled ? "/api/conversations" : null, fetcher, { refreshInterval: 6000 });
export const useMessages = (id: string | null) => useSWR<MessageView[]>(id ? `/api/conversations/${id}/messages` : null, fetcher, { refreshInterval: 2500 });
// L'autre participant écrit-il ? Interrogé plus souvent que les messages pour que l'indicateur reste vivant.
export const useTyping = (id: string | null) => useSWR<{ typing: "text" | "voice" | null }>(id ? `/api/conversations/${id}/typing` : null, fetcher, { refreshInterval: 1500 });
export const useCitableQuotes = (id: string, enabled: boolean) => useSWR<{ id: string; number: string; project: string; status: string }[]>(enabled ? `/api/conversations/${id}/quotes` : null, fetcher);

// Fiche de la conversation (panneau « Infos du contact ») : médias, liens, messages importants.
export const useConversationInfo = (id: string | null) => useSWR<ConversationInfo>(id ? `/api/conversations/${id}/info` : null, fetcher, { refreshInterval: 15000 });
export const usePeople = (q: string, enabled: boolean) => useSWR<Person[]>(enabled ? `/api/conversations/people?q=${encodeURIComponent(q)}` : null, fetcher, { keepPreviousData: true });

// Nombre de messages non lus (pastille de la navigation) ; rien n'est demandé si personne n'est connecté.
export function useUnread() {
  const { data: me } = useSession();
  const on = !!me?.verified && (me.role === "client" || me.role === "menuisier" || me.role === "admin"); // l'administration aussi : les réponses à ses messages
  const { data } = useSWR<{ count: number }>(on ? "/api/messages/unread" : null, fetcher, { refreshInterval: 12000 });
  return on ? (data?.count ?? 0) : 0;
}

// Ouvre (ou crée) la conversation avec un menuisier (par son adresse publique) ou un client (par son identifiant) et renvoie son id.
export const openConversation = (target: { menuisier: string } | { menuisierId: string } | { client: string } | { user: string } | { support: true } | { siteMessage: string }) => request<{ id: string }>("POST", "/api/conversations", target).then((r) => r.id);

// ---------- Carnet de clients ----------
export const useContacts = (enabled = true) => useSWR<ContactView[]>(enabled ? "/api/contacts" : null, fetcher, { revalidateOnFocus: false });

// ---------- Commentaires par ouvrage et notifications ----------
export const useLineComments = (quoteId: string | undefined) => useSWR<LineComment[]>(quoteId ? `/api/quotes/${quoteId}/comments` : null, fetcher, { refreshInterval: 8000 });
export function useNotifications() {
  const { data: me } = useSession();
  const on = !!me?.verified && (me.role === "client" || me.role === "menuisier");
  return useSWR<{ items: NotificationView[]; unread: number }>(on ? "/api/notifications" : null, fetcher, { refreshInterval: 10000 });
}
// Page où mène une notification : le devis, et l'ouvrage visé s'il y en a un (?ligne=).
export const notificationHref = (role: SessionInfo["role"] | undefined, n: Pick<NotificationView, "quoteId" | "postId" | "lineId">) =>
  n.postId ? `/fil?post=${n.postId}` : `${role === "client" ? "/espace-client/devis/" : "/devis/"}${n.quoteId}${n.lineId ? `?ligne=${n.lineId}` : ""}`;
// ---------- Administration (pagination côté serveur, 25 par page) ----------
export const useAdminStats = () => useSWR<AdminStats>("/api/admin/stats", fetcher, { refreshInterval: 60000 });
export const useAdminUsers = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<PageOf<AdminUserRow>>(`/api/admin/users${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};
export const useAdminUser = (id: string) => useSWR<AdminUser & { self: boolean }>(`/api/admin/users/${id}`, fetcher, { revalidateOnFocus: false });
export const useAdminFeedback = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<PageOf<FeedbackRow> & { news: number }>(`/api/admin/feedback${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};
export const useAdminPayments = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<PageOf<PaymentRow> & { news: number }>(`/api/admin/payments${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};
// Abonnement du menuisier : dates en texte (JSON).
export type SubscriptionView = Omit<Subscription, "paidUntil" | "trialUntil" | "payments"> & { paidUntil: string | null; trialUntil: string; payments: (Omit<Subscription["payments"][number], "createdAt"> & { createdAt: string })[] };
export const useSubscription = (enabled = true) => useSWR<SubscriptionView>(enabled ? "/api/billing" : null, fetcher, { revalidateOnFocus: false });
export const useAdminDemos = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<PageOf<DemoRow> & { news: number }>(`/api/admin/demo-bookings${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};
export const useAdminSiteMessages = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<PageOf<SiteMessageRow> & { news: number }>(`/api/admin/site-messages${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};
export const useAdminQuotes = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<PageOf<AdminQuoteRow>>(`/api/admin/quotes${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};
export const useAdminQuote = (id: string) => useSWR<AdminQuote>(`/api/admin/quotes/${id}`, fetcher, { revalidateOnFocus: false });
export const useAccountConfig = (id: string) => useSWR<AccountConfig>(`/api/admin/users/${id}/config`, fetcher, { revalidateOnFocus: false });
// Compte un téléchargement de PDF pour l'administration. Silencieux : un échec du compteur ne doit jamais gêner le téléchargement.
export const trackDownload = (quoteId: string) => void request("POST", `/api/quotes/${quoteId}/download`).catch(() => {});
export const useClientDirectory = (q: string, page: number) =>
  useSWR<{ items: { id: string; name: string; avatar: string; hint: string }[]; total: number; page: number; pageSize: number }>(`/api/clients/search?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page) })}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
export const usePublicSocial = () => useSWR<PublicSocial[]>("/api/public/social", fetcher, { revalidateOnFocus: false });
export const useAdminSocial = () => useSWR<SocialLink[]>("/api/admin/social", fetcher, { revalidateOnFocus: false });
export const useAdminAudit = (page: number) => useSWR<PageOf<AuditRow>>(`/api/admin/audit?page=${page}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });

export const usePublicWorks = (params: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return useSWR<PublicWork[]>(`/api/public/works${qs ? `?${qs}` : ""}`, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
};

// ---------- Fil des demandes ----------
export type FeedFilter = "forYou" | "all" | "mine";
// Pages successives du fil : curseur = date de la dernière demande, ou rang dans « Pour vous ».
export const useFeed = (filter: FeedFilter, requests = false) =>
  useSWRInfinite<FeedPage>((_i, prev: FeedPage | null) => {
    if (prev && !prev.next) return null;
    const cursor = prev?.next ? { [filter === "forYou" ? "offset" : "before"]: prev.next } : {};
    const q = new URLSearchParams({ ...(filter !== "all" ? { [filter]: "1" } : {}), ...(requests ? { requests: "1" } : {}), ...cursor }).toString();
    return `/api/feed${q ? `?${q}` : ""}`;
  }, fetcher, { refreshInterval: 30000 });
export const usePost = (id: string | null) => useSWR<PostDetail>(id ? `/api/feed/${id}` : null, fetcher);
export const useAcquaintances = () => useSWR<{ known: Author[]; received: Author[]; sent: Author[] }>("/api/acquaintances", fetcher);
export const useAcquaintance = (userId: string | null) => useSWR<{ state: Acquaintance }>(userId ? `/api/acquaintances/${userId}` : null, fetcher);
