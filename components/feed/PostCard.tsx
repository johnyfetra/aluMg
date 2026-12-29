"use client";
import { Ban, Eye, FilePen, FilePlus2, FileSearch, FileText, Handshake, MapPin, MessageSquare, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import { Avatar } from "@/components/ui";
import { request, usePost } from "@/lib/client";
import { type PostView, type QuoteStatus, type Reaction, youtubeIds } from "@/lib/feed-model";
import { type T, useI18n } from "@/lib/i18n";
import { BIO_MIN, GAP_LABEL, profileGaps } from "@/lib/profile-check";
import type { Profile } from "@/lib/profiles";
import AcquaintButton from "./AcquaintButton";
import Comments from "./Comments";
import { ago, itemChips, roleLabel } from "./describe";
import { feedError } from "./feedError";
import PostQuotes from "./PostQuotes";
import ReactionPicker from "./ReactionPicker";
import { RichText } from "./RichText";

type Panel = "none" | "talk";

// État de la demande, suivi automatiquement : ouverte aux devis, confiée à un menuisier (devis accepté), ou retirée par le client.
function StateBadge({ post, t }: { post: PostView; t: T }) {
  const tone = post.status === "open" ? "bg-primary/10 text-primary" : post.status === "chosen" ? "bg-good/15 text-ok" : "bg-surface-2 text-muted";
  const Icon = post.status === "open" ? FileSearch : post.status === "chosen" ? Handshake : Ban;
  const text = post.status === "open" ? t("feed.state.open") : post.status === "chosen" ? (post.chosenBy ? t("feed.state.chosenBy").replace("{name}", post.chosenBy) : t("feed.state.chosen")) : t("feed.state.closed");
  return <p className={`-mt-1 inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}><Icon size={14} aria-hidden className="shrink-0" /><span className="truncate">{text}</span></p>;
}

// Le bouton du menuisier suit son devis : y répondre, le terminer (brouillon), le suivre (envoyé, en discussion), accepté ou non retenu.
const myQuoteLabel = (s?: QuoteStatus) =>
  !s ? "feed.answer" : s === "draft" ? "feed.finishQuote" : s === "rejected" ? "feed.lostQuote" : s === "accepted" || s === "in_progress" || s === "completed" ? "feed.wonQuote" : "feed.followQuote";

export default function PostCard({ post, viewer, onChange }: { post: PostView; viewer: { id: string; role: string }; onChange: () => void }) {
  const { t, locale } = useI18n();
  const ask = useConfirm();
  const toast = useToast();
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>("none");
  const [busy, setBusy] = useState(false);
  const { data: detail, mutate: refresh } = usePost(panel === "none" ? null : post.id);
  const news = post.author.role === "admin"; // publication de l'équipe AluMg (actualité, tuto) : pas une demande, on n'y répond pas par un devis
  const open = post.status === "open";
  const joiner = viewer.role === "menuisier" && !post.own && !news;
  const admin = viewer.role === "admin"; // lecture seule : ni réaction, ni connaissance, ni commentaire
  const changed = () => { void refresh(); onChange(); };
  const toggle = () => setPanel((cur) => (cur === "talk" ? "none" : "talk"));
  // pas encore de devis : invitation à compléter le profil (logo, présentation…) pour répondre en pro ; on peut répondre quand même
  const answer = async () => {
    if (!post.myQuote) {
      const gaps = profileGaps(await request<Profile>("GET", "/api/profile").catch(() => ({ logo: "x", bio: "x".repeat(BIO_MIN), city: "x", specialties: ["x"] })));
      if (gaps.length) {
        const r = await ask({ title: t("feed.proTitle"), message: t("feed.proMsg").replace("{list}", gaps.map((g) => t(GAP_LABEL[g])).join(", ")), confirmLabel: t("feed.proFix"), altLabel: t("feed.proAnyway") });
        if (r === true) return router.push("/profil-public");
        if (r !== "alt") return;
      }
    }
    setBusy(true);
    try {
      const { id } = await request<{ id: string }>("POST", `/api/feed/${post.id}/quote`);
      router.push(`/devis/${id}`);
    } catch (err) {
      toast.error(t("toast.errorTitle"), feedError(err, t));
      setBusy(false);
    }
  };
  const react = async (kind: Reaction | null) => { await request("PUT", `/api/feed/${post.id}/reaction`, { kind }); onChange(); };
  const withdraw = async () => {
    if (!(await ask({ message: t("feed.withdrawConfirm"), tone: "danger", confirmLabel: t("feed.withdraw") }))) return;
    await request("DELETE", `/api/feed/${post.id}`);
    onChange();
  };
  const images = post.attachments.filter((a) => a.mime.startsWith("image/"));
  const videos = post.attachments.filter((a) => a.mime.startsWith("video/"));
  const docs = post.attachments.filter((a) => !a.mime.startsWith("image/") && !a.mime.startsWith("video/"));
  const youtube = youtubeIds(post.body).slice(0, 2);
  const n = post.quotes;
  const answersText = post.own ? (n === 0 ? t("feed.received0") : n === 1 ? t("feed.received1") : t("feed.receivedN").replace("{n}", String(n))) : n === 0 ? t("feed.answers0") : n === 1 ? t("feed.answers1") : t("feed.answersN").replace("{n}", String(n));
  return (
    <article className="card space-y-4" aria-labelledby={`p-${post.id}`}>
      <header className="flex items-start gap-3">
        <Avatar name={post.author.name} src={post.author.avatar} size={44} round={post.author.role !== "menuisier"} />
        <div className="min-w-0 flex-1">
          <p id={`p-${post.id}`} className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
            {post.author.slug ? <Link href={`/menuisiers/${post.author.slug}`} className="hover:underline">{post.author.name}</Link> : post.author.name}
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">{roleLabel(post.author, t)}</span>
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            <time dateTime={post.at}>{ago(post.at, locale)}</time>
            {post.city && <><span aria-hidden>·</span><MapPin size={12} aria-hidden />{post.city}</>}
          </p>
        </div>
        {!post.own && !admin && !news && <AcquaintButton userId={post.author.id} t={t} />}
        {post.own && open && <button type="button" onClick={() => void withdraw()} aria-label={t("feed.withdraw")} title={t("feed.withdraw")} className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger"><Trash2 size={16} aria-hidden /></button>}
      </header>

      {!news && <StateBadge post={post} t={t} />}
      {/* public restreint : rappelé à l'auteur et à l'administration */}
      {post.audience !== "all" && (post.own || admin) && <p className="-mt-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted"><Eye size={14} aria-hidden />{t("feed.audienceBadge").replace("{who}", t(`feed.audience.${post.audience}`))}</p>}
      {post.body && <RichText text={post.body} className="whitespace-pre-line break-words text-[15px] leading-relaxed" />}
      {youtube.map((id) => (
        <div key={id} className="aspect-video overflow-hidden rounded-xl bg-black">
          <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title="YouTube" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" className="size-full" />
        </div>
      ))}
      {videos.map((a) => <video key={a.id} src={`/api/feed/files/${a.id}`} controls preload="metadata" playsInline className="max-h-[32rem] w-full rounded-xl bg-black" aria-label={a.name} />)}
      {post.items.length > 0 && (
        <ul className="space-y-1.5">
          {post.items.map((it, i) => (
            <li key={i} className="flex flex-wrap gap-1.5">
              {itemChips(it, t).map((c) => <span key={c} className="rounded-full border border-primary/25 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">{c}</span>)}
            </li>
          ))}
        </ul>
      )}
      {images.length > 0 && (
        <div className={`grid gap-1.5 overflow-hidden rounded-xl ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {images.slice(0, 4).map((a) => (
            <a key={a.id} href={`/api/feed/files/${a.id}`} target="_blank" rel="noopener" className="block bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/feed/files/${a.id}`} alt={a.name} loading="lazy" className={`w-full object-cover ${images.length > 1 ? "aspect-square" : news ? "" : "max-h-96"}`} />
            </a>
          ))}
        </div>
      )}
      {docs.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {docs.map((a) => <li key={a.id}><a href={`/api/feed/files/${a.id}`} target="_blank" rel="noopener" className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2"><FileText size={16} aria-hidden className="text-danger" />{a.name}</a></li>)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1 border-t border-line pt-2">
        <ReactionPicker counts={post.reactions} mine={post.mine} disabled={post.status === "closed" || admin} onReact={(k) => void react(k)} t={t} />
        <button type="button" aria-expanded={panel === "talk"} onClick={toggle} aria-label={t("feed.comments")} title={t("feed.comments")} className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums text-muted hover:bg-surface-2 hover:text-ink">
          <MessageSquare size={20} aria-hidden />
          {post.comments > 0 && post.comments}
        </button>
        {!news && <button type="button" onClick={toggle} aria-label={answersText} title={answersText} className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums text-muted hover:bg-surface-2 hover:text-ink">
          <FileText size={20} aria-hidden />
          {post.quotes > 0 && post.quotes}
        </button>}
        {joiner && (open || post.myQuote) && (
          <button type="button" disabled={busy} onClick={() => void answer()} className={`ml-auto ${post.myQuote && post.myQuote.status !== "draft" ? "btn-secondary" : "btn-accent"} !min-h-10 !rounded-full !px-3.5`}>
            {post.myQuote ? <FilePen size={16} aria-hidden /> : <FilePlus2 size={16} aria-hidden />}
            {t(myQuoteLabel(post.myQuote?.status))}
          </button>
        )}
      </div>
      {!post.own && joiner && open && post.quotes > 0 && !post.myQuote && <p className="-mt-2 text-xs text-muted">{answersText}</p>}

      {panel === "talk" && detail && (
        <div className="space-y-4 border-t border-line pt-4">
          {!news && <PostQuotes quotes={detail.quoteList} own={post.own} t={t} />}
          <Comments postId={post.id} comments={detail.commentList} canWrite={post.status !== "closed" && !admin} t={t} onSent={changed} />
        </div>
      )}
    </article>
  );
}
