"use client";
import { ArrowLeft, ArrowRight, Check, ExternalLink, FileText, LifeBuoy, LogOut, MessageCircle, PencilLine, RefreshCw, Search, UserRound, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useConfirm } from "@/components/ConfirmDialog";
import { ComposerForm } from "@/components/feed/Composer";
import { useToast } from "@/components/Toast";
import { Avatar, Progress, StatusBadge } from "@/components/ui";
import { fmt, lineTotal } from "@/lib/calc";
import { ApiError } from "@/lib/client";
import { lineTitle } from "@/lib/describe";
import { DATE_LOCALE, useI18n } from "@/lib/i18n";
import { SUPPORT_PHONE_DISPLAY, supportUrl } from "@/lib/support";
import { totals } from "@/lib/totals";
import type { ClientQuote } from "@/lib/workflow";
import { logout, useAccount, WEB_HOME } from "../lib/account";
import { openWith } from "../lib/chat";
import { api, avatarSrc } from "../lib/remote";
import { go, href } from "../lib/route";

// Espace du client dans l'application : ses devis reçus (liste, détail, décision), sa demande de devis publiée sur le fil, son compte.
// Il faut internet : ces écrans lisent le site avec le jeton du compte (lib/remote.ts). Le détail complet (PDF, avis par ouvrage) reste sur le site.
const priced = (q: ClientQuote["quote"]) => q.status !== "requested" && q.status !== "draft";
const errorKey = (e: unknown) => {
  const c = (e as Error).message;
  return c === "offline" ? "app.login.err.offline" : c === "quote_changed" ? "act.changed" : c === "invalid_transition" ? "act.invalid" : c === "unverified" ? "app.unverified" : "toast.errorText";
};

function useRemote<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  // aucun changement d'état avant la réponse : appelé tel quel au montage ; « Actualiser » allume l'indicateur lui-même (reload)
  const fetchIt = useCallback(() => api<T>("GET", path).then((d) => { setData(d); setError(""); }, (e: Error) => setError(e.message)).finally(() => setBusy(false)), [path]);
  useEffect(() => {
    void fetchIt();
    const again = () => void fetchIt();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [fetchIt]);
  const load = () => { setBusy(true); return fetchIt(); };
  return { data, error, busy, load };
}

function Failed({ error, retry }: { error: string; retry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="card space-y-3 text-center">
      <p className="text-sm text-muted">{t(errorKey(new Error(error)))}</p>
      <button type="button" className="btn-secondary mx-auto w-fit" onClick={retry}><RefreshCw size={16} aria-hidden />{t("app.feed.retry")}</button>
    </div>
  );
}

export function ClientRequests() {
  const { t, locale } = useI18n();
  const { data, error, busy, load } = useRemote<ClientQuote[]>("/api/client/quotes");
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold">{t("cl.myRequests")}</h1>
        <button type="button" onClick={() => void load()} disabled={busy} aria-label={t("app.feed.refresh")} className="grid size-11 place-items-center rounded-full border border-line bg-surface text-muted disabled:opacity-60">
          <RefreshCw size={18} aria-hidden className={busy ? "animate-spin" : ""} />
        </button>
      </div>
      {error && !data && <Failed error={error} retry={() => void load()} />}
      {!data && !error && <p className="card text-center text-sm text-muted" aria-busy="true">{t("app.feed.loading")}</p>}
      {data?.length === 0 && (
        <div className="card space-y-3 text-center">
          <p className="text-sm text-muted">{t("app.cl.empty")}</p>
          <a href={href("demander")} className="btn-primary mx-auto w-fit">{t("app.cl.ask")}</a>
        </div>
      )}
      <ul className="space-y-3">
        {data?.map(({ quote: q, menuisier: m }) => (
          <li key={q.id}>
            <a href={href("demande", { id: q.id })} className="card block space-y-2.5">
              <div className="flex items-start gap-3">
                <Avatar name={m.name} src={avatarSrc(m.logo)} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{m.name}</p>
                  <p className="truncate text-xs text-muted">{q.number}{q.project ? ` · ${q.project}` : ""} · {new Date(q.date).toLocaleDateString(DATE_LOCALE[locale])}</p>
                </div>
                <StatusBadge status={q.status} label={t(`cstatus.${q.status}`)} />
              </div>
              <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm">{t(`ui.next.${q.status}`)}</p>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">{q.lines.length} {t("editor.lines").toLowerCase()}</span>
                {priced(q) ? <span className="font-semibold">{fmt(totals(q).ttc)} {t("common.currency")}</span> : <span className="text-muted">{t("cl.priceLater")}</span>}
                <ArrowRight size={16} aria-hidden className="text-primary" />
              </div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ClientQuoteScreen({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const ask = useConfirm();
  const { data, error, load } = useRemote<ClientQuote>(`/api/client/quotes/${id}`);
  const [panel, setPanel] = useState<"change" | "reject" | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const back = <a href={href("demandes")} className="inline-flex items-center gap-1 text-sm font-medium text-primary"><ArrowLeft size={16} aria-hidden />{t("cl.myRequests")}</a>;
  if (error && !data) return <div className="space-y-3">{back}<Failed error={error} retry={() => void load()} /></div>;
  if (!data) return <div className="space-y-3">{back}<p className="card text-center text-sm text-muted" aria-busy="true">{t("app.feed.loading")}</p></div>;
  const { quote: q, menuisier: m } = data;
  const tot = totals(q);
  const cur = t("common.currency");

  // la décision porte sur la révision affichée : modifiée entre-temps par le menuisier, elle est refusée (quote_changed)
  const act = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      await api("POST", `/api/quotes/${q.id}/actions`, { ...body, rev: q.rev ?? 0 });
      toast.success(ok, "");
      setPanel(null);
      setMessage("");
    } catch (e) {
      toast.error(t("toast.errorTitle"), t(errorKey(e)));
    } finally {
      setBusy(false);
      void load();
    }
  };
  const write = async () => {
    try {
      go("messages", { id: (await openWith(m.id)).id });
    } catch (e) {
      toast.error(t("toast.errorTitle"), t(errorKey(e)));
    }
  };

  return (
    <div className="space-y-4">
      {back}
      <header className="card space-y-3">
        <div className="flex items-start gap-3">
          <Avatar name={m.name} src={avatarSrc(m.logo)} size={52} />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold">{q.number}</h1>
            <p className="truncate text-sm font-semibold">{m.name}</p>
            <p className="text-xs text-muted">{q.project ? `${q.project} · ` : ""}{new Date(q.date).toLocaleDateString(DATE_LOCALE[locale])}</p>
          </div>
          <StatusBadge status={q.status} label={t(`cstatus.${q.status}`)} />
        </div>
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm">{t(`ui.next.${q.status}`)}</p>
        {(q.status === "accepted" || q.status === "in_progress" || q.status === "completed") && <Progress value={q.progress} label={`${q.number}, ${t("sites.progress")}`} />}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-secondary !min-h-11" onClick={() => void write()}><MessageCircle size={16} aria-hidden />{t("app.cl.write")}</button>
          <a href={`${WEB_HOME}/espace-client/devis/${q.id}`} target="_blank" rel="noopener" className="btn-secondary !min-h-11"><FileText size={16} aria-hidden />{t("preview.full")}</a>
        </div>
      </header>

      <section className="card space-y-2" aria-labelledby="h-lines">
        <h2 id="h-lines" className="font-semibold">{t("editor.lines")} ({q.lines.length})</h2>
        <ul className="divide-y divide-line">
          {q.lines.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block font-medium">{lineTitle(l, t)}</span>
                <span className="block text-xs text-muted">{l.width} × {l.height} mm{l.qty > 1 ? ` · ×${l.qty}` : ""}</span>
              </span>
              {priced(q) && <span className="shrink-0 font-semibold tabular-nums">{fmt(lineTotal(l))} {cur}</span>}
            </li>
          ))}
        </ul>
        {priced(q) && <p className="flex justify-between border-t border-line pt-2 font-bold"><span>{t("pdf.totalTtc")}</span><span className="tabular-nums">{fmt(tot.ttc)} {cur}</span></p>}
      </section>

      {q.status === "sent" && (
        <section className="card space-y-3" aria-labelledby="h-decide">
          <h2 id="h-decide" className="font-semibold">{t("act.decide")}</h2>
          {panel ? (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-sm font-medium">{t(panel === "change" ? "act.changeMessage" : "act.rejectReason")}</span>
                <textarea className="input min-h-24" maxLength={1500} placeholder={panel === "change" ? t("act.changeHint") : ""} value={message} onChange={(e) => setMessage(e.target.value)} />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={() => { setPanel(null); setMessage(""); }}>{t("common.cancel")}</button>
                <button type="button" className={panel === "reject" ? "btn-danger" : "btn-primary"} disabled={busy || (panel === "change" && !message.trim())} onClick={() => void act(panel === "change" ? { type: "request_change", message: message.trim() } : { type: "reject", ...(message.trim() ? { message: message.trim() } : {}) }, t(panel === "change" ? "act.changeSent" : "act.rejected"))}>{t("act.send")}</button>
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              <button type="button" className="btn-primary !min-h-12" disabled={busy} onClick={async () => (await ask({ message: t("act.confirmAccept"), confirmLabel: t("act.accept") })) && void act({ type: "accept" }, t("act.accepted"))}><Check size={18} aria-hidden />{t("act.accept")}</button>
              <button type="button" className="btn-secondary !min-h-11" disabled={busy} onClick={() => setPanel("change")}><PencilLine size={16} aria-hidden />{t("act.requestChange")}</button>
              <button type="button" className="btn-secondary !min-h-11 text-danger" disabled={busy} onClick={() => setPanel("reject")}><X size={16} aria-hidden />{t("act.reject")}</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

// Demande de devis publiée sur le fil : même formulaire que le site, envoyé avec le jeton ; les menuisiers sont prévenus (lib/notifications.ts).
export function NewRequest() {
  const { t } = useI18n();
  const saved = useAccount();
  const send = async (body: unknown) => {
    try {
      return await api("POST", "/api/feed", body);
    } catch (e) {
      const c = (e as Error).message;
      throw new ApiError(c === "offline" ? 0 : c === "too_big" ? 413 : c === "bad_file" ? 400 : c === "closed" ? 409 : 500, c === "offline" ? "network" : c); // messages d'erreur du formulaire (feedError)
    }
  };
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">{t("app.cl.ask")}</h1>
      <ComposerForm author={saved ? { name: saved.account.name } : undefined} send={send} onPosted={() => go("fil")} />
    </div>
  );
}

export function ClientAccount() {
  const { t } = useI18n();
  const saved = useAccount();
  const ask = useConfirm();
  const item = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium active:bg-surface-2";
  if (!saved) return null;
  const a = saved.account;
  return (
    <div className="space-y-3">
      <div className="card flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><UserRound size={22} aria-hidden /></span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{a.name}</p>
          <p className="truncate text-sm text-muted">{[a.email, a.phone].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <nav className="card !p-2">
        <a href={`${WEB_HOME}/menuisiers`} target="_blank" rel="noopener" className={item}><Search size={19} aria-hidden className="text-muted" /><span className="flex-1">{t("cl.findJoiner")}</span><ExternalLink size={15} aria-hidden className="text-muted" /></a>
        <a href={`${WEB_HOME}/compte`} target="_blank" rel="noopener" className={item}><UserRound size={19} aria-hidden className="text-muted" /><span className="flex-1">{t("app.cl.siteAccount")}</span><ExternalLink size={15} aria-hidden className="text-muted" /></a>
        <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener" className={item}><LifeBuoy size={19} aria-hidden className="text-muted" /><span className="min-w-0"><span className="block">{t("support.contact")}</span><span className="block text-xs text-muted">{t("support.via")} · {SUPPORT_PHONE_DISPLAY}</span></span></a>
        <div className="my-1 h-px bg-line" />
        <button type="button" className={`${item} text-danger`} onClick={async () => (await ask({ message: t("app.account.logoutConfirm"), confirmLabel: t("app.account.logout"), tone: "danger" })) && logout()}>
          <LogOut size={19} aria-hidden />{t("app.account.logout")}
        </button>
      </nav>
    </div>
  );
}
