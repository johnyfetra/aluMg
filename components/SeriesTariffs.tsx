"use client";
import { Plus, Trash2 } from "lucide-react";
import Select from "./Select";
import { tariffLabel } from "@/lib/describe";
import { type T } from "@/lib/i18n";
import { type Settings, TARIFF_KEYS } from "@/lib/model";

type Row = NonNullable<Settings["seriesTariffs"]>[number];

// Prix au m² par série de profilé (K56, B65…) et type d'ouvrage : un ouvrage qui porte cette série prend ce prix au lieu du tarif de son type.
// Partagé par les réglages du site, le panneau « Mes tarifs » et l'application.
export default function SeriesTariffs({ value = [], onChange, t }: { value?: Row[]; onChange: (v: Row[]) => void; t: T }) {
  const set = (i: number, p: Partial<Row>) => onChange(value.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const keys = TARIFF_KEYS.filter((k) => k !== "fenetre.oscillo");
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-semibold">{t("series.title")}</legend>
      <p className="text-xs text-muted">{t("series.hint")}</p>
      <ul className="space-y-2">
        {value.map((r, i) => (
          <li key={i} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2 rounded-lg border border-line p-2 sm:grid-cols-[5.5rem_minmax(0,1fr)_8.5rem_auto]">
            <input aria-label={t("series.name")} className="input" maxLength={24} placeholder="K56" value={r.series} onChange={(e) => set(i, { series: e.target.value })} />
            <Select aria-label={t("series.work")} value={r.key} onChange={(k) => set(i, { key: k as Row["key"] })} options={keys.map((k) => ({ value: k, label: tariffLabel(k, t) }))} />
            <input aria-label={`${r.series || t("series.name")} : ${t("series.price")}`} className="input" type="number" inputMode="numeric" min={0} value={r.price || ""} onChange={(e) => set(i, { price: Number(e.target.value) || 0 })} />
            <button type="button" className="btn-secondary !min-h-10 !px-3" aria-label={`${t("common.delete")} ${r.series}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <Trash2 size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn-secondary" disabled={value.length >= 60} onClick={() => onChange([...value, { series: "", key: "fenetre.coulissant", price: 0 }])}>
        <Plus size={16} aria-hidden />
        {t("series.add")}
      </button>
    </fieldset>
  );
}
