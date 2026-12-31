"use client";
import { Ban, FilePen, FilePlus2, FileSearch, FileText, Handshake, LogIn, MapPin, MessageSquare, Play, RefreshCw, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useConfirm } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import { Avatar } from "@/components/ui";
import { ago, itemChips, roleLabel } from "@/components/feed/describe";
import RequestsChip from "@/components/feed/RequestsChip";
import CommentBox from "@/components/feed/CommentBox";
import ReactionPicker from "@/components/feed/ReactionPicker";
import { RichText } from "@/components/feed/RichText";
import { type PostDetail, type PostView, type Reaction, youtubeIds } from "@/lib/feed-model";
import { type T, useI18n } from "@/lib/i18n";
import type { Quote, Settings } from "@/lib/model";
import { WEB_HOME, isClient, useAccount } from "../lib/account";
import { useFeedAlerts } from "../lib/alerts";
import { comment, type Filter, loadFeed, loadPost, postFile, quoteFromPost, react } from "../lib/feed";
import { avatarSrc } from "../lib/remote";
import { go, href } from "../lib/route";
import { useQuotes } from "../lib/store";

const LONG = 320; // au-delà, le texte se replie (« Voir plus »), comme sur un réseau social

// Fil des demandes et des actualités AluMg dans l'application : il faut le compte et internet ; hors ligne, la dernière page lue reste affichée.
export default function FeedScreen({ settings, canCreate }: { settings: Settings; canCreate: () => Promise<boolean> }) {
  const { t } = useI18n();
  const saved = useAccount();
  const [filter, setFilter] = useState<Filter>("forYou");
  const [requests, setRequests] = useState(false);
  const [posts, setPosts] = useState<PostView[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // aucun changement d'état avant la réponse : appelé tel quel au montage ; « Actualiser » allume l'indicateur lui-même (reload)
  const load = useCallback((f: Filter) =>
    loadFeed(f, undefined, requests).then(
      (page) => { setPosts(page.items); setNext(page.next); setCached(!!page.cached); setError(""); },
      (e: Error) => setError(e.message),
    ).finally(() => setBusy(false)), [requests]);
  const reload = () => { setBusy(true); void load(filter); };
  useEffect(() => {
    if (!saved) return;
    void load(filter);
    const again = () => void load(filter);
    window.addEventListener("online", again); // retour du réseau : le fil se met à jour tout seul
    return () => window.removeEventListener("online", again);
  }, [saved, filter, load]);
  // nouvelle demande de devis ou relance arrivée (lib/alerts.ts) : elle apparaît dans le fil sans toucher « Actualiser »
  const alerts = useFeedAlerts();
  useEffect(() => { if (saved && alerts) void load(filter); }, [alerts]); // eslint-disable-line react-hooks/exhaustive-deps

  const more = async () => {
    if (!next) return;
    setBusy(true);
    try {
      const page = await loadFeed(filter, next, requests);
      setPosts((cur) => [...(cur ?? []), ...page.items.filter((p) => !cur?.some((c) => c.id === p.id))]);
      setNext(page.next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const patch = (p: PostView) => setPosts((cur) => cur?.map((x) => (x.id === p.id ? p : x)) ?? cur);

  if (!saved)
    return (
      <div className="card space-y-3 py-8 text-center">
        <p className="text-lg font-bold">{t("feed.title")}</p>
        <p className="text-sm text-muted">{t("app.feed.needAccount")}</p>
        <a href={href("connexion")} className="btn-primary mx-auto w-fit"><LogIn size={18} aria-hidden />{t("app.login.submit")}</a>
      </div>
    );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div role="tablist" aria-label={t("feed.title")} className="flex flex-1 gap-1 rounded-full border border-line bg-surface p-1">
          {(["forYou", "all"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`min-h-9 flex-1 rounded-full px-3 text-sm font-semibold ${filter === k ? "bg-primary text-on-primary" : "text-muted"}`}>
              {t(k === "forYou" ? "feed.tabForYou" : "feed.tabAll")}
            </button>
          ))}
        </div>
        <button type="button" onClick={reload} disabled={busy} aria-label={t("app.feed.refresh")} title={t("app.feed.refresh")} className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted disabled:opacity-60">
          <RefreshCw size={18} aria-hidden className={busy ? "animate-spin" : ""} />
        </button>
      </div>
      <RequestsChip on={requests} onToggle={() => setRequests((v) => !v)} label={t("feed.onlyRequests")} />
      {cached && <p role="status" className="flex items-center gap-2 rounded-xl bg-warn/15 px-3 py-2 text-xs font-medium"><WifiOff size={15} aria-hidden className="shrink-0" />{t("app.feed.offline")}</p>}
      {error && !posts && (
        <div className="card space-y-3 text-center">
          <p className="text-sm text-muted">{t(error === "offline" ? "app.feed.offlineEmpty" : error === "unverified" ? "app.unverified" : "toast.errorText")}</p>
          <button type="button" className="btn-secondary mx-auto w-fit" disabled={busy} onClick={reload}><RefreshCw size={16} aria-hidden />{t("app.feed.retry")}</button>
        </div>
      )}
      {error && posts && <p role="alert" className="text-center text-xs font-medium text-danger">{t(error === "offline" ? "app.login.err.offline" : "toast.errorText")}</p>}
      {!posts && !error && <p className="card text-center text-sm text-muted" aria-busy="true">{t("app.feed.loading")}</p>}
      {posts?.map((p) => <Post key={p.id} post={p} offline={cached} settings={settings} canCreate={canCreate} onChange={patch} />)}
      {posts?.length === 0 && <p className="card text-center text-sm text-muted">{t("feed.noPosts")}</p>}
      {next && !cached && <button type="button" className="btn-secondary w-full justify-center" disabled={busy} onClick={() => void more()}>{t("feed.more")}</button>}
    </div>
  );
}

function StateBadge({ post, t }: { post: PostView; t: T }) {
  const tone = post.status === "open" ? "bg-primary/10 text-primary" : post.status === "chosen" ? "bg-good/15 text-ok" : "bg-surface-2 text-muted";
  const Icon = post.status === "open" ? FileSearch : post.status === "chosen" ? Handshake : Ban;
  const text = post.status === "open" ? t("feed.state.open") : post.status === "chosen" ? (post.chosenBy ? t("feed.state.chosenBy").replace("{name}", post.chosenBy) : t("feed.state.chosen")) : t("feed.state.closed");
  return <p className={`inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}><Icon size={14} aria-hidden className="shrink-0" /><span className="truncate">{text}</span></p>;
}

const useFile = (id: string, mime: string) => {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    postFile(id, mime).then((s) => live && setSrc(s), () => {});
    return () => void (live = false);
  }, [id, mime]);
  return src;
};

function Video({ id, mime, name }: { id: string; mime: string; name: string }) {
  const src = useFile(id, mime);
  return src ? <video src={src} controls preload="metadata" playsInline aria-label={name} className="max-h-[28rem] w-full bg-black" /> : <span aria-hidden className="block aspect-video w-full animate-pulse bg-surface-2" />;
}

// Vidéo YouTube : vignette qui ouvre l'application YouTube (le lecteur intégré ne marche pas dans le WebView servi depuis https://localhost)
function YouTube({ id }: { id: string }) {
  return (
    <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener" className="relative block aspect-video w-full bg-black" aria-label="YouTube">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="size-full object-cover" />
      <span className="absolute inset-0 grid place-items-center"><span className="grid h-12 w-16 place-items-center rounded-2xl bg-[#ff0000] text-white shadow-lg"><Play size={24} fill="currentColor" aria-hidden /></span></span>
    </a>
  );
}

export function Photo({ id, mime, name, single }: { id: string; mime: string; name: string; single: boolean }) {
  const src = useFile(id, mime);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={name} className={`w-full bg-surface-2 object-cover ${single ? "" : "aspect-square"}`} /> : <span aria-hidden className={`block w-full animate-pulse bg-surface-2 ${single ? "aspect-[3/2]" : "aspect-square"}`} />;
}

function Post({ post, offline, settings, canCreate, onChange }: { post: PostView; offline: boolean; settings: Settings; canCreate: () => Promise<boolean>; onChange: (p: PostView) => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const ask = useConfirm();
  const account = useAccount();
  const me = account?.account.name ?? "";
  const client = isClient(account); // un client ne répond pas aux demandes par un devis
  const { quotes, save } = useQuotes();
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [detail, setDetail] = useState<PostDetail | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const news = post.author.role === "admin"; // publication de l'équipe AluMg : on n'y répond pas par un devis
  const local = quotes?.find((q: Quote) => q.request?.postId === post.id);
  const images = post.attachments.filter((a) => a.mime.startsWith("image/"));
  const videos = post.attachments.filter((a) => a.mime.startsWith("video/"));
  const docs = post.attachments.filter((a) => !a.mime.startsWith("image/") && !a.mime.startsWith("video/"));
  const youtube = youtubeIds(post.body).slice(0, 2);
  const fail = (e: unknown) => toast.error(t("toast.errorTitle"), t((e as Error).message === "offline" ? "app.login.err.offline" : (e as Error).message === "closed" ? "feed.err.closed" : "toast.errorText"));

  const refresh = async () => {
    const d = await loadPost(post.id);
    setDetail(d);
    const { quoteList: _q, commentList: _c, ...view } = d;
    void _q; void _c;
    onChange(view);
  };
  const toggle = async () => {
    if (open) return setOpen(false);
    setOpen(true);
    try { await refresh(); } catch (e) { fail(e); setOpen(false); }
  };
  const onReact = async (kind: Reaction | null) => {
    try {
      await react(post.id, kind);
      // compteur mis à jour tout de suite, sans relire tout le fil
      const counts = { ...post.reactions };
      if (post.mine) counts[post.mine] = Math.max(0, (counts[post.mine] ?? 1) - 1) || (delete counts[post.mine], 0);
      if (kind) counts[kind] = (counts[kind] ?? 0) + 1;
      onChange({ ...post, reactions: counts, mine: kind });
    } catch (e) { fail(e); }
  };
  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      await comment(post.id, text.trim());
      setText("");
      await refresh();
    } catch (err) { fail(err); } finally { setSending(false); }
  };
  // le devis se fait dans le téléphone, hors ligne compris ; il rejoint la demande à sa synchronisation
  // entête des devis incomplète : invitation à la compléter d'abord (devis pro), ou répondre quand même
  const answer = async () => {
    if (local) return go("devis", { id: local.id });
    const gaps = (["company", "phone", "address", "logo"] as const).filter((k) => !settings[k]?.trim());
    if (gaps.length) {
      const r = await ask({ title: t("feed.proTitle"), message: t("app.proMsg").replace("{list}", gaps.map((g) => t(g === "logo" ? "pp.todoLogo" : `app.gap.${g}`)).join(", ")), confirmLabel: t("feed.proFix"), altLabel: t("feed.proAnyway") });
      if (r === true) return go("profil");
      if (r !== "alt") return;
    }
    if (!quotes || !(await canCreate())) return;
    const q = quoteFromPost(post, settings, quotes);
    save(q);
    go("devis", { id: q.id });
  };
  const n = post.quotes;
  const answersText = n === 0 ? t("feed.answers0") : n === 1 ? t("feed.answers1") : t("feed.answersN").replace("{n}", String(n));
  const long = post.body.length > LONG && !full;

  return (
    <article className="card space-y-3 !px-0 !pb-1.5" aria-labelledby={`p-${post.id}`}>
      <header className="flex items-start gap-3 px-3.5">
        <Avatar name={post.author.name} src={avatarSrc(post.author.avatar)} size={42} round={post.author.role !== "menuisier"} />
        <div className="min-w-0 flex-1">
          <p id={`p-${post.id}`} className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
            {post.author.name}
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">{roleLabel(post.author, t)}</span>
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            <time dateTime={post.at}>{ago(post.at, locale)}</time>
            {post.city && <><span aria-hidden>·</span><MapPin size={12} aria-hidden />{post.city}</>}
          </p>
        </div>
      </header>
      {!news && <div className="px-3.5"><StateBadge post={post} t={t} /></div>}
      {post.body && (
        <div className="px-3.5">
          <RichText text={long ? `${post.body.slice(0, LONG).trimEnd()}…` : post.body} className="whitespace-pre-line break-words text-[15px] leading-relaxed" />
          {long && <button type="button" className="text-sm font-semibold text-muted" onClick={() => setFull(true)}>{t("feed.more")}</button>}
        </div>
      )}
      {!offline && youtube.map((id) => <YouTube key={id} id={id} />)}
      {!offline && videos.map((a) => <Video key={a.id} id={a.id} mime={a.mime} name={a.name} />)}
      {post.items.length > 0 && (
        <ul className="space-y-1.5 px-3.5">
          {post.items.map((it, i) => (
            <li key={i} className="flex flex-wrap gap-1.5">
              {itemChips(it, t).map((c) => <span key={c} className="rounded-full border border-primary/25 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">{c}</span>)}
            </li>
          ))}
        </ul>
      )}
      {images.length > 0 && !offline && (
        // photos bord à bord, comme dans un fil de réseau social
        <div className={`grid gap-0.5 ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {images.slice(0, 4).map((a) => <Photo key={a.id} id={a.id} mime={a.mime} name={a.name} single={images.length === 1} />)}
        </div>
      )}
      {docs.length > 0 && (
        <ul className="flex flex-wrap gap-2 px-3.5">
          {docs.map((a) => <li key={a.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium"><FileText size={16} aria-hidden className="text-danger" />{a.name}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1 border-t border-line px-2 pt-1.5">
        <ReactionPicker counts={post.reactions} mine={post.mine} disabled={post.status === "closed" || offline} onReact={(k) => void onReact(k)} t={t} />
        <button type="button" aria-expanded={open} disabled={offline} onClick={() => void toggle()} aria-label={t("feed.comments")} title={t("feed.comments")} className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums text-muted active:bg-surface-2 disabled:opacity-60">
          <MessageSquare size={20} aria-hidden />
          {post.comments > 0 && post.comments}
        </button>
        {!news && (
          <span aria-label={answersText} title={answersText} className="flex min-h-10 items-center gap-1.5 px-2 text-sm font-semibold tabular-nums text-muted">
            <FileText size={20} aria-hidden />
            {n > 0 && n}
          </span>
        )}
        {!news && !post.own && !client && (local || post.myQuote || post.status === "open") && (
          post.myQuote && !local ? (
            // devis fait sur le site : il se suit sur le site
            <a href={`${WEB_HOME}/devis/${post.myQuote.id}`} target="_blank" rel="noopener" className="btn-secondary ml-auto !min-h-10 !rounded-full !px-3.5"><FilePen size={16} aria-hidden />{t("feed.followQuote")}</a>
          ) : (
            <button type="button" onClick={() => void answer()} className={`ml-auto ${local ? "btn-secondary" : "btn-accent"} !min-h-10 !rounded-full !px-3.5`}>
              {local ? <FilePen size={16} aria-hidden /> : <FilePlus2 size={16} aria-hidden />}
              {t(local ? "feed.openMyQuote" : "feed.answer")}
            </button>
          )
        )}
      </div>
      {open && detail && (
        <section className="space-y-3 border-t border-line px-3.5 pt-3" aria-label={t("feed.comments")}>
          {detail.commentList.length > 0 && (
            <ul className="space-y-2">
              {detail.commentList.map((c) => (
                <li key={c.id} className="flex gap-2">
                  <Avatar name={c.author.name} src={avatarSrc(c.author.avatar)} size={32} round />
                  <div className="min-w-0 rounded-2xl bg-surface-2 px-3 py-2">
                    <p className="text-xs"><span className="font-semibold">{c.author.name}</span> <span className="text-muted">· {ago(c.at, locale)}</span></p>
                    <p className="whitespace-pre-line text-sm">{c.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {post.status !== "closed" && <div className="pb-2"><CommentBox name={me} value={text} onChange={setText} onSubmit={() => void send()} busy={sending} t={t} /></div>}
        </section>
      )}
    </article>
  );
}
