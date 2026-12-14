"use client";
import { Copy, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useConfirm } from "@/components/ConfirmDialog";
import { fmt } from "@/lib/calc";
import { DATE_LOCALE, useI18n } from "@/lib/i18n";
import type { Line, Quote, Settings } from "@/lib/model";
import { totals } from "@/lib/totals";
import { go, href } from "../lib/route";
import { nextNumber, useQuotes } from "../lib/store";

// Devis vierge, numéroté et enregistré tout de suite : l'éditeur enregistre ensuite chaque modification.
export function blankQuote(settings: Settings, quotes: Quote[], line: Line): Quote {
  return {
    id: crypto.randomUUID(),
    number: nextNumber(quotes),
    date: new Date().toISOString(),
    status: "draft",
    client: { name: "", phone: "", address: "", email: "" },
    project: "",
    delay: "",
    notes: "",
    lines: [line],
    services: [],
    warranty: 12,
    discount: 0,
    progress: 0,
    rev: 0,
    terms: { tva: 0, deposit: settings.deposit, validityDays: settings.validityDays },
  };
}

export default function QuoteList({ quotes, canCreate }: { quotes: Quote[]; canCreate: () => Promise<boolean> }) {
  const { t, locale } = useI18n();
  const ask = useConfirm();
  const { save, remove } = useQuotes();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  // total de chaque devis calculé une fois par changement de liste ou de recherche, pas à chaque rendu
  const list = useMemo(
    () => quotes.filter((q) => !needle || `${q.number} ${q.client.name} ${q.project}`.toLowerCase().includes(needle)).sort((a, b) => b.date.localeCompare(a.date)).map((q) => ({ q, ttc: totals(q).ttc })),
    [quotes, needle],
  );

  const duplicate = async (q: Quote) => {
    if (!(await canCreate())) return; // une copie compte comme un nouveau devis
    const copy = { ...q, id: crypto.randomUUID(), number: nextNumber(quotes), date: new Date().toISOString() };
    save(copy);
    go("devis", { id: copy.id });
  };
  const del = async (q: Quote) => {
    if (await ask({ message: t("common.confirmDelete"), tone: "danger", confirmLabel: t("common.delete") })) remove(q.id);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("nav.quotes")} {quotes.length > 0 && <span className="text-base font-medium text-muted">({quotes.length})</span>}</h1>
      {quotes.length > 3 && (
        <label className="relative block">
          <span className="sr-only">{t("quotes.search")}</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" className="input !pl-9" placeholder={t("quotes.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      )}
      {quotes.length === 0 ? (
        <div className="card space-y-4 py-10 text-center">
          <p className="text-muted">{t("quotes.empty")}</p>
          <button type="button" className="btn-primary" onClick={() => go("nouveau")}>{t("quotes.emptyCta")}</button>
        </div>
      ) : (
        // une ligne par devis : client et total sur la première, numéro, date et chantier dessous ; actions discrètes à droite
        <ul className="space-y-2">
          {list.map(({ q, ttc }) => (
            <li key={q.id} className="card flex items-center gap-1 !py-2.5 !pl-3.5 !pr-1.5">
              <a href={href("devis", { id: q.id })} className="min-w-0 flex-1 py-0.5">
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">{q.client.name || t("editor.titleNew")}</span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-primary">{fmt(ttc)} {t("common.currency")}</span>
                </span>
                <span className="block truncate text-xs text-muted">{[q.number, new Date(q.date).toLocaleDateString(DATE_LOCALE[locale]), q.project].filter(Boolean).join(" · ")}</span>
              </a>
              <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full text-muted active:bg-surface-2" aria-label={`${t("quotes.duplicate")} ${q.number}`} title={t("quotes.duplicate")} onClick={() => duplicate(q)}>
                <Copy size={17} aria-hidden />
              </button>
              <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full text-danger active:bg-danger/10" aria-label={`${t("common.delete")} ${q.number}`} title={t("common.delete")} onClick={() => del(q)}>
                <Trash2 size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
