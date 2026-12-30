"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { type FeedFilter, useFeed, useMe, usePost } from "@/lib/client";
import { useI18n } from "@/lib/i18n";
import Acquaintances from "./Acquaintances";
import Composer from "./Composer";
import PostCard from "./PostCard";
import RequestsChip from "./RequestsChip";

export default function FeedView() {
  const { t } = useI18n();
  const { data: me } = useMe();
  const joiner = me?.role === "menuisier";
  const [picked, setFilter] = useState<FeedFilter | null>(null);
  const filter: FeedFilter = picked ?? (joiner ? "forYou" : "all");
  const [requests, setRequests] = useState(false);
  const { data, size, setSize, mutate, isLoading } = useFeed(filter, requests);
  const posts = data?.flatMap((p) => p.items) ?? [];
  const more = !!data?.[data.length - 1]?.next;
  const tabs: FeedFilter[] = joiner ? ["forYou", "all"] : me?.role === "client" ? ["all", "mine"] : ["all"];
  // ouverte depuis une notification (/fil?post=…) : la demande visée en tête, même si le classement la place plus bas
  const target = useSearchParams().get("post");
  const { data: pinned, mutate: repin } = usePost(target);
  const refresh = () => { void mutate(); void repin(); };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0 space-y-4">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">{t("feed.title")}</h1>
          <p className="text-sm text-muted">{t("feed.sub")}</p>
        </header>
        {(me?.role === "client" || me?.role === "admin") && <Composer admin={me.role === "admin"} onPosted={() => { setFilter("all"); refresh(); }} />}
        {tabs.length > 1 && <div role="tablist" aria-label={t("feed.title")} className="flex gap-1 rounded-full border border-line bg-surface p-1">
          {tabs.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`min-h-9 flex-1 rounded-full px-3 text-sm font-semibold ${filter === k ? "bg-primary text-on-primary" : "text-muted hover:text-ink"}`}>
              {t(k === "forYou" ? "feed.tabForYou" : k === "all" ? "feed.tabAll" : "feed.tabMine")}
            </button>
          ))}
        </div>}
        <RequestsChip on={requests} onToggle={() => setRequests((v) => !v)} label={t("feed.onlyRequests")} />
        {me && pinned && <div className="rounded-(--radius-card) ring-2 ring-primary/60"><PostCard post={pinned} viewer={me} onChange={refresh} /></div>}
        {me && posts.filter((p) => p.id !== pinned?.id).map((p) => <PostCard key={p.id} post={p} viewer={me} onChange={refresh} />)}
        {!isLoading && posts.length === 0 && <p className="card text-center text-sm text-muted">{t("feed.noPosts")}</p>}
        {more && <button type="button" className="btn-secondary w-full justify-center" onClick={() => void setSize(size + 1)}>{t("feed.more")}</button>}
      </div>
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        {me?.role !== "admin" && <Acquaintances t={t} />}
        <section className="card space-y-2" aria-labelledby="h-how">
          <h2 id="h-how" className="text-sm font-semibold">{t("feed.howTitle")}</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted">
            <li>{t("feed.how1")}</li>
            <li>{t("feed.how2")}</li>
            <li>{t("feed.how3")}</li>
          </ol>
        </section>
      </aside>
    </div>
  );
}

