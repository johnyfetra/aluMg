"use client";
import { ArrowLeft, Ban, FileText, ImagePlus, LifeBuoy, LogIn, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Ticks } from "@/components/Ticks";
import { useToast } from "@/components/Toast";
import { Avatar } from "@/components/ui";
import { ago } from "@/components/feed/describe";
import { RichText } from "@/components/feed/RichText";
import type { ConversationView, MessageView } from "@/lib/chat";
import { compressImage } from "@/lib/image";
import { useI18n } from "@/lib/i18n";
import { WEB_HOME, useAccount } from "../lib/account";
import { attachmentSrc, openSupport, readMessages, refreshConversations, sendMessage, setViewing, useConversations } from "../lib/chat";
import { avatarSrc } from "../lib/remote";
import { go, href } from "../lib/route";

const POLL_MS = 4_000; // discussion ouverte : nouveaux messages presque en direct

const errorKey = (e: unknown) => ((e as Error).message === "offline" ? "app.login.err.offline" : (e as Error).message === "blocked" ? "app.msg.blocked" : (e as Error).message === "too_big" ? "msg.tooBig" : (e as Error).message === "unverified" ? "app.unverified" : "toast.errorText");
const photoOf = (o: ConversationView["other"]) => avatarSrc(o.logo || o.avatar);

// Messagerie : liste des conversations, ou la discussion choisie (?id=).
export default function MessagesScreen({ id }: { id: string }) {
  const { t } = useI18n();
  const saved = useAccount();
  if (!saved)
    return (
      <div className="card space-y-3 py-8 text-center">
        <p className="text-lg font-bold">{t("msg.title")}</p>
        <p className="text-sm text-muted">{t("app.msg.needAccount")}</p>
        <a href={href("connexion")} className="btn-primary mx-auto w-fit"><LogIn size={18} aria-hidden />{t("app.login.submit")}</a>
      </div>
    );
  return id ? <Thread key={id} id={id} /> : <Inbox />;
}

function Inbox() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const list = useConversations();
  const [busy, setBusy] = useState(false);
  useEffect(() => void refreshConversations(), []);
  const support = async () => {
    setBusy(true);
    try {
      const { id } = await openSupport();
      go("messages", { id });
    } catch (e) {
      toast.error(t("toast.errorTitle"), t(errorKey(e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t("msg.title")}</h1>
      <button type="button" className="card flex w-full items-center gap-3 !p-3.5 text-left active:scale-[0.99]" disabled={busy} onClick={() => void support()}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><LifeBuoy size={19} aria-hidden /></span>
        <span className="font-semibold">{t("msg.support")}</span>
      </button>
      {!list && <p className="card text-center text-sm text-muted" aria-busy="true">{t("app.feed.loading")}</p>}
      {list?.length === 0 && <p className="card text-center text-sm text-muted">{t("msg.empty")}</p>}
      {!!list?.length && (
        <ul className="card divide-y divide-line !p-0">
          {list.map((c) => (
            <li key={c.id}>
              <a href={href("messages", { id: c.id })} className="flex items-center gap-3 px-3.5 py-3 active:bg-surface-2">
                <Avatar name={c.other.name} src={photoOf(c.other)} size={46} round={c.other.role !== "menuisier"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className={`min-w-0 flex-1 truncate ${c.unread ? "font-bold" : "font-semibold"}`}>{c.other.name}</span>
                    {c.last && <span className="shrink-0 text-xs text-muted">{ago(c.last.at, locale)}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={`min-w-0 flex-1 truncate text-sm ${c.unread ? "font-semibold text-ink" : "text-muted"}`}>
                      {c.last ? `${c.last.mine ? `${t("msg.you")} : ` : ""}${c.last.body || (c.last.files ? t("msg.attachment") : c.last.quote ? t("msg.quote") : "")}` : t("msg.startHint")}
                    </span>
                    {c.unread > 0 && <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-on-primary">{c.unread}</span>}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Photo({ id, mime, name }: { id: string; mime: string; name: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    attachmentSrc(id, mime).then((s) => live && setSrc(s), () => {});
    return () => void (live = false);
  }, [id, mime]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={name} className="max-h-72 w-full rounded-xl object-cover" /> : <span aria-hidden className="block h-40 w-56 max-w-full animate-pulse rounded-xl bg-black/10" />;
}

function Thread({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const conv = useConversations()?.find((c) => c.id === id);
  const [msgs, setMsgs] = useState<MessageView[] | null>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ name: string; data: string; preview: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const last = useRef("");

  const merge = useCallback((fresh: MessageView[]) => {
    if (!fresh.length) return;
    last.current = fresh[fresh.length - 1].at;
    setMsgs((cur) => [...(cur ?? []).filter((m) => !fresh.some((f) => f.id === m.id)), ...fresh]);
  }, []);
  useEffect(() => {
    setViewing(id);
    let live = true;
    const pull = () => readMessages(id, last.current || undefined).then((m) => live && (merge(m), setError("")), (e: Error) => live && setError(e.message));
    // la lecture marque les messages comme lus : le badge de l'onglet se met à jour ensuite
    void pull().then(() => {
      if (live) setMsgs((cur) => cur ?? []);
      void refreshConversations();
    });
    const timer = setInterval(() => void pull(), POLL_MS);
    return () => {
      live = false;
      clearInterval(timer);
      setViewing("");
    };
  }, [id, merge]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs?.length]);

  const addPhoto = async (f?: File) => {
    if (!f) return;
    const url = await compressImage(f);
    setPhoto({ name: f.name.replace(/\.[^.]+$/, "") + ".jpg", data: url.split(",")[1] ?? "", preview: url });
    if (pick.current) pick.current.value = "";
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !photo) return;
    setSending(true);
    try {
      merge([await sendMessage(id, text.trim(), photo ? [{ name: photo.name, mime: "image/jpeg", data: photo.data }] : [])]);
      setText("");
      setPhoto(null);
    } catch (err) {
      toast.error(t("toast.errorTitle"), t(errorKey(err)));
    } finally {
      setSending(false);
    }
  };
  const blocked = !!conv?.blocked;

  return (
    // la discussion occupe l'écran entre la barre du haut et le bas, champ de saisie collé en bas comme dans une messagerie
    <div className="-mx-2.5 -mt-3 flex h-[calc(100dvh-var(--head)-env(safe-area-inset-top)-0.5rem)] flex-col">
      <header className="flex items-center gap-2 border-b border-line bg-surface px-2.5 py-2">
        <a href={href("messages")} className="grid size-10 place-items-center rounded-full active:bg-surface-2" aria-label={t("common.back")}><ArrowLeft size={20} aria-hidden /></a>
        {conv && <Avatar name={conv.other.name} src={photoOf(conv.other)} size={36} round={conv.other.role !== "menuisier"} />}
        <p className="min-w-0 flex-1 truncate font-semibold">{conv?.other.name ?? t("msg.thread")}</p>
      </header>
      <div className="chat-bg min-h-0 flex-1 space-y-1.5 overflow-y-auto bg-surface-2/40 px-3 py-3" role="log" aria-live="polite" aria-label={t("msg.thread")}>
        {!msgs && <p className="text-center text-sm text-muted" aria-busy="true">{t("app.feed.loading")}</p>}
        {error && !msgs?.length && <p className="text-center text-sm text-muted">{t(errorKey({ message: error }))}</p>}
        {msgs?.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? "justify-end" : ""}`}>
            <div className={`max-w-[85%] space-y-1.5 rounded-2xl px-3.5 py-2 text-sm shadow-sm ${m.mine ? "rounded-br-md border border-primary/25 bg-mine text-on-mine" : "rounded-bl-md border border-line bg-surface"}`}>
              {m.attachments.map((a) =>
                a.mime.startsWith("image/") ? <Photo key={a.id} id={a.id} mime={a.mime} name={a.name} /> : (
                  // vocaux et documents : ouverts sur le site (lecteur et téléchargement du navigateur)
                  <a key={a.id} href={`${WEB_HOME}/messages`} target="_blank" rel="noopener" className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${m.mine ? "bg-black/10" : "bg-surface-2"}`}><FileText size={16} aria-hidden />{a.name}</a>
                ),
              )}
              {m.quote && <a href={`${WEB_HOME}${m.quote.href}`} target="_blank" rel="noopener" className={`block rounded-lg px-2.5 py-2 text-xs font-semibold ${m.mine ? "bg-black/10" : "bg-surface-2"}`}>{t("msg.quote")} {m.quote.number}{m.quote.project ? ` · ${m.quote.project}` : ""}</a>}
              {m.body && <RichText text={m.body} className="whitespace-pre-line break-words" />}
              <p className={`flex items-center justify-end gap-1 text-[10px] ${m.mine ? "text-on-mine/65" : "text-muted"}`}>
                {ago(m.at, locale)}
                {m.mine && m.receipt && <Ticks receipt={m.receipt} t={t} />}
              </p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {blocked ? (
        <p className="flex items-center justify-center gap-2 border-t border-line bg-surface px-3 py-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-sm text-muted"><Ban size={16} aria-hidden />{t("app.msg.blocked")}</p>
      ) : (
        <form onSubmit={send} className="space-y-2 border-t border-line bg-surface px-2.5 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-2">
          {photo && (
            <div className="relative w-fit">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.preview} alt={photo.name} className="size-20 rounded-lg border border-line object-cover" />
              <button type="button" onClick={() => setPhoto(null)} aria-label={t("msg.remove")} className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full border border-line bg-surface shadow"><X size={14} aria-hidden /></button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <button type="button" onClick={() => pick.current?.click()} aria-label={t("msg.photo")} className="grid size-11 shrink-0 place-items-center rounded-full text-muted active:bg-surface-2"><ImagePlus size={21} aria-hidden /></button>
            <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => void addPhoto(e.target.files?.[0])} />
            <textarea aria-label={t("msg.write")} rows={1} maxLength={2000} className="input max-h-32 min-h-11 flex-1 resize-none !rounded-3xl" placeholder={t("msg.writeShort")} value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" disabled={sending || (!text.trim() && !photo)} aria-label={sending ? t("msg.sending") : t("tl.send")} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:bg-surface-2 disabled:text-muted"><Send size={18} aria-hidden /></button>
          </div>
        </form>
      )}
    </div>
  );
}
