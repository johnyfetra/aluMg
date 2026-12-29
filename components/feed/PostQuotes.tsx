"use client";
import { BadgeCheck, MapPin } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import Select from "@/components/Select";
import { Avatar, Stars, StatusBadge } from "@/components/ui";
import { fmt } from "@/lib/calc";
import { type PostQuote, QUOTE_SORTS, type QuoteSort } from "@/lib/feed-model";
import { orderQuotes } from "@/lib/feed-rank";
import type { T } from "@/lib/i18n";

function perkChips(p: NonNullable<PostQuote["perks"]>, t: T): string[] {
  return [
    p.warranty ? t("feed.perk.warranty").replace("{n}", String(p.warranty)) : "",
    p.pose ? t("feed.perk.pose") : "",
    ...p.series.map((s) => t("feed.perk.series").replace("{s}", s)),
    p.answeredH !== null ? (p.answeredH < 1 ? t("feed.perk.fast") : t("feed.perk.answered").replace("{n}", String(p.answeredH))) : "",
    p.done ? t("feed.perk.done").replace("{n}", String(p.done)) : "",
    p.since ? t("feed.perk.since").replace("{y}", String(p.since)) : "",
  ].filter(Boolean);
}

export default function PostQuotes({ quotes, own, t }: { quotes: PostQuote[]; own: boolean; t: T }) {
  const [sort, setSort] = useState<QuoteSort>("best");
  if (!quotes.length) return null;
  const list = own ? orderQuotes(quotes, sort) : quotes;
  return (
    <section className="space-y-2" aria-label={t("feed.quotesTitle")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{t("feed.quotesTitle")}</h4>
        {own && quotes.length > 1 && (
          <div className="w-52"><Select aria-label={t("feed.sortBy")} className="!min-h-9" value={sort} onChange={(v) => setSort(v as QuoteSort)} options={QUOTE_SORTS.map((k) => ({ value: k, label: t(`feed.sort.${k}`) }))} /></div>
        )}
      </div>
      <ul className="space-y-2">
        {list.map((q) => {
          const href = q.mine ? `/devis/${q.id}` : own && q.ttc !== null ? `/espace-client/devis/${q.id}` : null;
          return (
            <li key={q.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${q.status === "accepted" || q.status === "in_progress" || q.status === "completed" ? "border-good/50 bg-good/10" : "border-line"}`}>
              <Avatar name={q.menuisier.name} src={q.menuisier.avatar} size={40} />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold">
                  {q.menuisier.slug ? <Link href={`/menuisiers/${q.menuisier.slug}`} className="hover:underline">{q.menuisier.name}</Link> : q.menuisier.name}
                  {q.menuisier.verified && <BadgeCheck size={15} aria-label={t("feed.verified")} className="text-verified" />}
                </p>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  {q.rating.count ? <span className="flex items-center gap-1"><Stars value={q.rating.avg} size={12} />{q.rating.avg} ({q.rating.count})</span> : <span>{t("feed.noRating")}</span>}
                  {q.menuisier.city && <span className="flex items-center gap-0.5"><MapPin size={11} aria-hidden />{q.menuisier.city}</span>}
                  {q.local && <span className="font-semibold text-ok">{t("feed.near")}</span>}
                </p>
              </div>
              <div className="text-right">
                {q.ttc !== null ? (
                  <p className="text-lg font-bold tabular-nums">{fmt(q.ttc)} Ar</p>
                ) : (
                  <p className="text-xs text-muted">{t("feed.answered")}</p>
                )}
                {q.ttc !== null && <StatusBadge status={q.status} label={t(own ? `cstatus.${q.status}` : `status.${q.status}`)} />}
                {q.delay && <p className="text-xs text-muted">{q.delay}</p>}
              </div>
              {q.perks && (
                <div className="w-full space-y-1.5">
                  {perkChips(q.perks, t).length > 0 && <p className="flex flex-wrap gap-1.5">{perkChips(q.perks, t).map((c) => <span key={c} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium">{c}</span>)}</p>}
                  {q.perks.note && <p className="whitespace-pre-line rounded-lg border-l-2 border-primary/50 bg-primary/5 px-3 py-1.5 text-sm">{q.perks.note}</p>}
                </div>
              )}
              {href && <Link href={href} className="btn-secondary !min-h-9 w-full justify-center sm:w-auto">{q.mine ? t("feed.openMyQuote") : t("feed.openQuote")}</Link>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
