"use client";
import { FinishSwatch } from "./Swatch";
import { Droplet, Hammer, Layers, Palette, Plus, Ruler } from "lucide-react";
import { useState } from "react";
import { AccessoriesEditor, CustomItems, GlassEditor, ItemDialog, NumField, ProfilesEditor, newItem } from "./Catalog";
import PriceRevision from "./PriceRevision";
import SystemsEditor from "./systems/SystemsEditor";
import { Switch } from "./ui";
import type { T } from "@/lib/i18n";
import { type CatalogItem, saveItem, FINISHES, FINISH_GROUPS, type FinishId, type Market, RANGES, finishMarkup, finishOn, groupMarkup, rangeOn, reviseMarket } from "@/lib/model";

const toggle = <V,>(list: V[] | undefined, v: V, on: boolean) => (on ? (list ?? []).filter((x) => x !== v) : [...(list ?? []).filter((x) => x !== v), v]); // on = devient disponible

const TABS = [
  ["systems", "cat.tab.systems", Ruler],
  ["profiles", "cat.tab.profiles", Layers],
  ["accessories", "cat.tab.accessories", Hammer],
  ["glass", "cat.tab.glass", Droplet],
  ["colors", "cat.tab.colors", Palette],
] as const;


// Catalogue des fournisseurs en quatre onglets (profilés, accessoires, vitrage, couleurs et gammes). Sert au catalogue général et au catalogue propre à un devis.
// onItemSaved : appelé après l'enregistrement d'un article dans sa fenêtre (la page des fournisseurs enregistre alors le catalogue sans attendre).
// onDraft : une série est ouverte avec des changements pas encore ajoutés au catalogue (la page prévient avant de partir).
export default function CatalogEditor({ market: m, onChange, onItemSaved, onDraft, t }: { market: Market; onChange: (m: Market) => void; onItemSaved?: (m: Market) => void; onDraft?: (dirty: boolean) => void; t: T }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("systems");
  const setM = (next: Market | ((cur: Market) => Market)) => onChange(typeof next === "function" ? next(m) : next);
  const setOff = (patch: NonNullable<Market["off"]>) => setM((cur) => ({ ...cur, off: { ...cur.off, ...patch } }));
  const [draft, setDraft] = useState<CatalogItem | null>(null); // article ouvert dans la fenêtre (nouveau ou à modifier)
  const addItem = (tab: CatalogItem["tab"]) => setDraft(newItem(tab, m.supplier));
  const intro = (tab: CatalogItem["tab"], text: string) => (
    <div className="flex max-w-4xl flex-wrap items-start justify-between gap-3">
      <p className="min-w-0 flex-1 basis-80 text-sm text-muted">{text}</p>
      <button type="button" className="btn-secondary !min-h-10 shrink-0" disabled={(m.items?.length ?? 0) >= 100} onClick={() => addItem(tab)}>
        <Plus size={15} aria-hidden />
        {t("cat.items.add")}
      </button>
    </div>
  );
  const rangesOn = RANGES.filter((r) => rangeOn(m, r)).length;
  const colorsOn = FINISHES.filter((f) => finishOn(m, f.id)).length;
  const setPct = (id: FinishId, v: string) =>
    setM((cur) => {
      const next = { ...cur.finishPct };
      if (v.trim() === "") delete next[id];
      else next[id] = Number(v) || 0;
      return { ...cur, finishPct: next };
    });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-3xl">
        <label className="space-y-1 text-sm font-medium">
          {t("cat.supplier")}
          <input className="input" maxLength={120} value={m.supplier ?? ""} onChange={(e) => setM({ ...m, supplier: e.target.value })} />
        </label>
        <label className="space-y-1 text-sm font-medium">
          {t("cat.priceDate")}
          <input className="input" type="date" value={m.priceDate ?? ""} onChange={(e) => setM({ ...m, priceDate: e.target.value })} />
        </label>
        <p className="text-xs text-muted sm:col-span-2">{t("cat.priceHint")}</p>
        <div className="sm:col-span-2"><PriceRevision t={t} onApply={(pct) => setM((cur) => reviseMarket(cur, pct, new Date().toLocaleDateString("en-CA")))} /></div>
      </div>
      <div role="tablist" aria-label={t("market.title")} className="flex flex-wrap gap-1 rounded-2xl border border-line bg-surface p-1">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)} className={`flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold sm:flex-none ${tab === id ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:bg-surface-2 hover:text-ink"}`}>
            <Icon size={16} aria-hidden />
            {t(label)}
          </button>
        ))}
      </div>

      <ItemDialog item={draft} market={m} t={t} onCancel={() => setDraft(null)} onSave={(x, asRef) => { const next = saveItem(m, x, asRef); onChange(next); setDraft(null); onItemSaved?.(next); }} />
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-4">
        {tab === "systems" && <SystemsEditor market={m} onChange={setM} onDraft={onDraft} t={t} />}
        {tab === "profiles" && (
          <>
            {intro("profiles", t("cat.profiles.intro"))}
            <ProfilesEditor market={m} onChange={setM} t={t} />
            <CustomItems tab="profiles" market={m} onChange={setM} onAdd={() => addItem("profiles")} onEdit={setDraft} t={t} />
          </>
        )}
        {tab === "accessories" && (
          <>
            {intro("accessories", t("cat.acc.intro"))}
            <AccessoriesEditor market={m} onChange={setM} t={t} />
            <CustomItems tab="accessories" market={m} onChange={setM} onAdd={() => addItem("accessories")} onEdit={setDraft} t={t} />
          </>
        )}
        {tab === "glass" && (
          <>
            {intro("glass", t("cat.glass.intro"))}
            <GlassEditor market={m} onChange={setM} t={t} />
            <CustomItems tab="glass" market={m} onChange={setM} onAdd={() => addItem("glass")} onEdit={setDraft} t={t} />
          </>
        )}
        {tab === "colors" && (
          <>
          <p className="max-w-3xl rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm">{t("market.colorsIntro")}</p>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
            <section className="space-y-3" aria-labelledby="h-rg">
              <h2 id="h-rg" className="text-lg font-semibold">{t("market.sec.ranges")}</h2>
              <p className="text-sm text-muted">{t("market.rangeBase")}</p>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                {RANGES.map((r) => {
                  const on = rangeOn(m, r);
                  return (
                    <li key={r} className="flex items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{t(`range.${r}`)}</span>
                        {r === "europeen" && <span className="block text-xs text-muted">{t("market.rangeMarkup")}</span>}
                      </span>
                      {r === "europeen" && <NumField label={t("market.rangeMarkup")} unit="%" width="w-24" value={m.rangeMarkup} onChange={(v) => setM({ ...m, rangeMarkup: v })} />}
                      <Switch checked={on} disabled={on && rangesOn === 1} label={`${t(`range.${r}`)}, ${t(on ? "market.available" : "market.unavailable")}`} onChange={(v) => setOff({ ranges: toggle(m.off?.ranges, r, v) })} />
                    </li>
                  );
                })}
              </ul>
              {(rangesOn === 1 || colorsOn === 1) && <p className="text-xs text-warn">{t("market.keepOne")}</p>}
            </section>

            <section className="space-y-3" aria-labelledby="h-co">
              <h2 id="h-co" className="text-lg font-semibold">{t("market.sec.colors")}</h2>
              <p className="text-sm text-muted">{t("market.colorsHint")}</p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(19rem,1fr))] gap-4">
                {FINISH_GROUPS.map(([group, label]) => (
                  <div key={group} className="overflow-hidden rounded-2xl border border-line bg-surface">
                    <h3 className="flex items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-4 py-2.5 text-sm font-semibold">
                      {t(label)}
                      {group !== "laque" && <NumField label={`${t("market.defaultMarkup")}, ${t(label)}`} unit="%" width="w-24" value={m.finishMarkup[group as "anodise" | "fauxbois"]} onChange={(v) => setM({ ...m, finishMarkup: { ...m.finishMarkup, [group]: v } })} />}
                    </h3>
                    <ul className="divide-y divide-line">
                      {FINISHES.filter((f) => f.group === group).map((f) => {
                        const on = finishOn(m, f.id);
                        return (
                          <li key={f.id} className={`flex items-center gap-3 px-4 py-2 ${on ? "" : "opacity-60"}`}>
                            <FinishSwatch id={f.id} size={24} />
                            <span className="min-w-0 flex-1 text-sm">{t(f.label)}</span>
                            <span className="relative block w-24">
                              <input type="number" aria-label={`${t(f.label)}, ${t("market.markupPct")}`} placeholder={String(groupMarkup(m, f.id))} disabled={!on} title={`${t("market.markupPct")} : ${finishMarkup(m, f.id)} %`} className="input !min-h-9 !pr-7 text-right text-sm tabular-nums" value={m.finishPct?.[f.id] ?? ""} onChange={(e) => setPct(f.id, e.target.value)} />
                              <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">%</span>
                            </span>
                            <Switch checked={on} disabled={on && colorsOn === 1} label={`${t(f.label)}, ${t(on ? "market.available" : "market.unavailable")}`} onChange={(v) => setOff({ finishes: toggle(m.off?.finishes, f.id, v) })} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
