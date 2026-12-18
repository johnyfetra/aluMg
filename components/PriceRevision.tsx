"use client";
import { TrendingUp } from "lucide-react";
import { useState } from "react";
import { useConfirm } from "./ConfirmDialog";
import type { T } from "@/lib/i18n";

// Révision des prix en un geste (hausse de l'aluminium, du verre, de l'ariary) : tous les prix de la liste changent du même pourcentage, après confirmation.
export default function PriceRevision({ onApply, t }: { onApply: (pct: number) => void; t: T }) {
  const ask = useConfirm();
  const [pct, setPct] = useState("");
  const n = Number(pct.replace(",", "."));
  const ok = pct.trim() !== "" && Number.isFinite(n) && n !== 0 && n > -90 && n <= 200;
  const apply = async () => {
    const label = `${n > 0 ? "+" : ""}${n} %`;
    if (!(await ask({ title: t("rev.title"), message: t("rev.confirm").replace("{pct}", label), confirmLabel: t("rev.apply") }))) return;
    onApply(n);
    setPct("");
  };
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-line p-3">
      <label className="space-y-1 text-sm font-medium">
        <span className="flex items-center gap-1.5"><TrendingUp size={15} aria-hidden />{t("rev.title")}</span>
        <span className="relative block w-28">
          <input type="number" inputMode="decimal" step="0.5" min={-89} max={200} value={pct} onChange={(e) => setPct(e.target.value)} placeholder="0" className="input !min-h-10 !pr-8 text-right tabular-nums" />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted">%</span>
        </span>
      </label>
      <button type="button" className="btn-secondary !min-h-10" disabled={!ok} onClick={apply}>{t("rev.apply")}</button>
      <p className="w-full text-xs text-muted">{t("rev.hint")}</p>
    </div>
  );
}
