"use client";
import { Trash2 } from "lucide-react";
import { cap } from "@/components/quote/line";
import { workLabel } from "@/components/quote/WorkPicker";
import Select from "@/components/Select";
import { FinishSwatch, GlassSwatch } from "@/components/Swatch";
import type { PostItem } from "@/lib/feed-model";
import type { T } from "@/lib/i18n";
import { FINISHES, GLASSES, HIDDEN_OPENINGS, OPENINGS_BY_CATEGORY, WORK_TYPES, workPatch } from "@/lib/model";

const CHIP = "min-h-9 rounded-full border border-line px-3 text-sm font-medium hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary";
const UNKNOWN = "min-h-9 rounded-full border border-dashed border-line px-3 text-sm text-muted hover:bg-surface-2 aria-pressed:border-ink aria-pressed:text-ink";

// Un choix facultatif en pastilles : cliquer sur l'option choisie, ou sur « Je ne sais pas », la retire.
function Chips<V extends string>({ legend, value, options, onChange, t }: { legend: string; value?: V; options: readonly { value: V; label: string }[]; onChange: (v: V | undefined) => void; t: T }) {
  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(value === o.value ? undefined : o.value)} className={CHIP}>{o.label}</button>
        ))}
        <button type="button" aria-pressed={value === undefined} onClick={() => onChange(undefined)} className={UNKNOWN}>{t("feed.dontKnow")}</button>
      </div>
    </fieldset>
  );
}

function Cm({ label, mm, onChange }: { label: string; mm?: number; onChange: (mm: number | undefined) => void }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="text-xs text-muted">{label}</span>
      <input type="number" inputMode="numeric" min={10} max={2000} className="input" value={mm ? Math.round(mm / 10) : ""} onChange={(e) => { const cm = Math.round(Number(e.target.value)); onChange(cm >= 10 ? Math.min(20000, cm * 10) : undefined); }} />
    </label>
  );
}

export default function GuidedItem({ n, item, onChange, onRemove, t }: { n: number; item: PostItem; onChange: (i: PostItem) => void; onRemove: () => void; t: T }) {
  const set = (p: Partial<PostItem>) => onChange(Object.fromEntries(Object.entries({ ...item, ...p }).filter(([, v]) => v !== undefined && v !== "")) as PostItem);
  const cat = item.work ? workPatch(item.work, { category: "fenetre", opening: "coulissant" }).category : undefined;
  const openings = cat === "fenetre" || cat === "porte" ? OPENINGS_BY_CATEGORY[cat].filter((o) => o !== "jalousie" && !HIDDEN_OPENINGS.includes(o)) : [];
  return (
    <section className="space-y-4 rounded-xl border border-line bg-surface-2/40 p-3 sm:p-4" aria-label={t("feed.work").replace("{n}", String(n))}>
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{t("feed.work").replace("{n}", String(n))}</h3>
        <button type="button" onClick={onRemove} className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger" aria-label={t("feed.removeWork")}><Trash2 size={16} aria-hidden /></button>
      </header>
      <Chips legend={t("feed.what")} value={item.work} options={WORK_TYPES.map((w) => ({ value: w, label: workLabel(w, t) }))} onChange={(work) => set({ work, opening: undefined })} t={t} />
      {openings.length > 0 && <Chips legend={t("feed.opening")} value={item.opening} options={openings.map((o) => ({ value: o, label: cap(t(`opening.${o}`)) }))} onChange={(opening) => set({ opening })} t={t} />}
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-semibold">{t("feed.size")}</legend>
        <div role="group" aria-label={t("feed.size")} className="flex flex-wrap gap-1.5">
          {([undefined, "approx", "onsite"] as const).map((m) => (
            <button key={m ?? "exact"} type="button" aria-pressed={item.measure === m} onClick={() => set({ measure: m, ...(m === "onsite" ? { width: undefined, height: undefined } : {}) })} className={m === "onsite" ? UNKNOWN : CHIP}>
              {t(m === "approx" ? "feed.measure.approx" : m === "onsite" ? "feed.measure.onsite" : "feed.measure.exact")}
            </button>
          ))}
        </div>
        {item.measure === "onsite" && <p className="text-xs text-muted">{t("feed.measure.onsiteHint")}</p>}
        <div className="grid grid-cols-3 gap-2">
          {item.measure !== "onsite" && <Cm label={t("feed.width")} mm={item.width} onChange={(width) => set({ width })} />}
          {item.measure !== "onsite" && <Cm label={t("feed.height")} mm={item.height} onChange={(height) => set({ height })} />}
          <label className="block min-w-0 space-y-1">
            <span className="text-xs text-muted">{t("feed.qty")}</span>
            <input type="number" inputMode="numeric" min={1} max={999} className="input" value={item.qty ?? ""} onChange={(e) => { const q = Math.round(Number(e.target.value)); set({ qty: q >= 1 ? Math.min(999, q) : undefined }); }} />
          </label>
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold">{t("feed.color")}</p>
          <Select aria-label={t("feed.color")} value={item.finish ?? ""} onChange={(v) => set({ finish: (v || undefined) as PostItem["finish"] })} options={[{ value: "", label: t("feed.dontKnow") }, ...FINISHES.map((f) => ({ value: f.id, label: t(f.label), leading: <FinishSwatch id={f.id} size={20} /> }))]} />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold">{t("feed.glass")}</p>
          <Select aria-label={t("feed.glass")} value={item.glassType ?? ""} onChange={(v) => set({ glassType: (v || undefined) as PostItem["glassType"] })} options={[{ value: "", label: t("feed.dontKnow") }, ...GLASSES.map((g) => ({ value: g.id, label: t(g.label), leading: <GlassSwatch id={g.id} size={20} /> }))]} />
        </div>
      </div>
    </section>
  );
}
