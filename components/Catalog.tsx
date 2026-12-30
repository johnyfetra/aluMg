"use client";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import Select from "./Select";
import { Field, Switch } from "./ui";
import { fmt } from "@/lib/calc";
import type { T } from "@/lib/i18n";
import { ACCESSORIES, type CatalogItem, DEFAULT_MARKET, GLASSES, GLASS_PRICE_DEFAULTS, HIDDEN_GLASSES, ITEM_UNITS, isRefItem, itemUnitFor, type Market, type Offer, PROFILE_KEYS, profileOn } from "@/lib/model";

// Champ numérique avec son unité à droite : on sait toujours ce qu'on saisit.
export function NumField({ value, onChange, unit, label, width = "w-full" }: { value: number | string; onChange: (v: number) => void; unit: string; label: string; width?: string }) {
  return (
    <span className={`relative block ${width}`}>
      <input type="number" inputMode="decimal" aria-label={label} className={`input !min-h-10 text-right tabular-nums ${unit.length > 5 ? "!pr-[4.75rem] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" : "!pr-11"}`} value={value === 0 ? "" : value} placeholder="0" onChange={(e) => onChange(Number(e.target.value) || 0)} />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted">{unit}</span>
    </span>
  );
}

// Longueurs vendues à Madagascar, proposées dans l'ordre pour une nouvelle barre : jamais deux fois la même.
const BAR_LENGTHS = [6000, 5800, 6500, 4000, 3000];
const MAX_BARS = 5;
const nextLength = (l: Offer[]) => BAR_LENGTHS.find((n) => !l.some((o) => o.length === n)) ?? 6000;
const perM = (o: Offer) => (o.length ? Math.round((o.price / o.length) * 1000) : 0);

// Liste des profilés, tout visible : pour chaque profilé, les barres vendues sur le marché (longueur en mètres, prix de la barre).
// Le calcul choisit seul les barres les moins chères pour chaque devis.
export function ProfilesEditor({ market, onChange, t }: { market: Market; onChange: (m: Market) => void; t: T }) {
  const setOffers = (key: string, fn: (o: Offer[]) => Offer[]) => onChange({ ...market, offers: { ...market.offers, [key]: fn(market.offers[key] ?? []) } });
  // modifier une barre la remet en vente (ancienne option « en stock »)
  const edit = (key: string, i: number, patch: Partial<Offer>) => setOffers(key, (l) => l.map((x, j) => (j === i ? { ...x, ...patch, off: undefined } : x)));
  const setSold = (key: string, sold: boolean) => {
    const list = (market.off?.profiles ?? []).filter((x) => x !== key);
    onChange({ ...market, off: { ...market.off, profiles: sold ? list : [...list, key] } });
  };

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {PROFILE_KEYS.map((k) => {
        const offers = market.offers[k] ?? [];
        const sold = profileOn(market, k);
        const usable = offers.filter((o) => !o.off && o.length > 0 && o.price > 0); // même règle que le calcul (lib/procure.ts, priced)
        const best = usable.length ? Math.min(...usable.map(perM)) : 0;
        return (
          <li key={k} className={`grid gap-3 px-4 py-3 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-center ${sold ? "" : "bg-surface-2/40"}`}>
            <div className="flex items-center gap-3">
              <Switch checked={sold} label={`${t(k)}, ${t("cat.sold")}`} onChange={(v) => setSold(k, v)} />
              <span className="min-w-0">
                <span className="block font-semibold">{t(k)}</span>
                <span className="block text-xs text-muted tabular-nums">{!sold ? t("cat.notSold") : usable.length ? `${t("cat.bar.from")} ${fmt(best)} ${t("cat.unit.ml")}` : <span className="text-warn">{t("cat.bar.none")}</span>}</span>
              </span>
            </div>
            {sold && (
              <div className="flex flex-wrap items-center gap-2">
                {offers.map((o, i) => (
                  <span key={i} title={!o.price ? t("cat.bar.noPrice") : offers.findIndex((x) => x.length === o.length) !== i ? t("cat.bar.dup") : undefined} className={`flex w-full min-w-0 items-center gap-1 rounded-xl border bg-surface-2/40 p-1 sm:w-auto ${!o.price || offers.findIndex((x) => x.length === o.length) !== i ? "border-warn" : "border-line"} ${o.off ? "opacity-60" : ""}`}>
                    <NumField label={`${t(k)}, ${t("cat.bar.length")}`} unit="m" width="w-20 shrink-0 sm:w-24" value={o.length / 1000} onChange={(v) => edit(k, i, { length: Math.round(v * 1000) })} />
                    <NumField label={`${t(k)}, ${t("cat.bar.price")}`} unit="Ar" width="min-w-0 flex-1 sm:w-36 sm:flex-none" value={o.price} onChange={(v) => edit(k, i, { price: v })} />
                    <button type="button" className="shrink-0 rounded-lg p-2 text-muted hover:bg-surface hover:text-danger" aria-label={`${t("cat.bar.remove")} ${o.length / 1000} m`} data-tooltip={t("cat.bar.remove")} onClick={() => setOffers(k, (l) => l.filter((_, j) => j !== i))}>
                      <Trash2 size={15} aria-hidden />
                    </button>
                  </span>
                ))}
                <button type="button" className="btn-secondary !min-h-10 !px-3" disabled={offers.length >= MAX_BARS} aria-label={`${t("cat.bar.add")}, ${t(k)}`} data-tooltip={t("cat.bar.add")} onClick={() => setOffers(k, (l) => [...l, { length: nextLength(l), price: 0 }])}>
                  <Plus size={15} aria-hidden />
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PriceRow({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className="w-full sm:w-44 sm:shrink-0">{children}</span>
    </li>
  );
}

// Accessoires : un prix par ligne, avec la règle de quantité en clair.
export function AccessoriesEditor({ market, onChange, t }: { market: Market; onChange: (m: Market) => void; t: T }) {
  return (
    <ul className="max-w-3xl divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {ACCESSORIES.map((a) => (
        <PriceRow key={a.key} title={t(a.key)} hint={t(`${a.key}.use` as "acc.handle.use")}>
          <NumField label={`${t(a.key)}, ${t("cat.price")}`} unit={a.unit === "ml" ? "Ar/m" : "Ar"} value={market.accessories?.[a.key] ?? a.def} onChange={(v) => onChange({ ...market, accessories: { ...market.accessories, [a.key]: v } })} />
        </PriceRow>
      ))}
      <PriceRow title={t("cat.panel")} hint={t("cat.panel.hint")}>
        <NumField label={`${t("cat.panel")}, ${t("cat.price")}`} unit="Ar/m²" value={market.panel ?? DEFAULT_MARKET.panel ?? 0} onChange={(v) => onChange({ ...market, panel: v })} />
      </PriceRow>
      <PriceRow title={t("cat.glassWaste")} hint={t("cat.glassWaste.hint")}>
        <NumField label={t("cat.glassWaste")} unit="%" value={market.glassWaste ?? DEFAULT_MARKET.glassWaste ?? 0} onChange={(v) => onChange({ ...market, glassWaste: Math.min(100, v) })} />
      </PriceRow>
    </ul>
  );
}

export function GlassEditor({ market, onChange, t }: { market: Market; onChange: (m: Market) => void; t: T }) {
  return (
    <ul className="max-w-3xl divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {GLASSES.filter((g) => !HIDDEN_GLASSES.includes(g.id)).map((g) => (
        <PriceRow key={g.id} title={t(g.label)}>
          <NumField label={`${t(g.label)}, ${t("cat.price")}`} unit="Ar/m²" value={market.glass?.[g.id] ?? GLASS_PRICE_DEFAULTS[g.id] ?? 0} onChange={(v) => onChange({ ...market, glass: { ...market.glass, [g.id]: v } })} />
        </PriceRow>
      ))}
    </ul>
  );
}

// Nouvel article : unité la plus courante de l'onglet (barre de 6 m pour un profilé, m² pour un verre, pièce pour un accessoire), chez le fournisseur de référence.
export const newItem = (tab: CatalogItem["tab"], supplier = ""): CatalogItem => ({
  id: crypto.randomUUID(), tab, name: "", price: 0, supplier: supplier.trim(),
  ...(tab === "profiles" ? { unit: "bar" as const, length: 6000 } : { unit: tab === "glass" ? ("m2" as const) : ("piece" as const) }),
});

// Articles du menuisier absents de la liste (autre profilé, accessoire, verre, matériau), ou autre offre d'une ligne de la liste (même article chez un autre
// fournisseur). En liste, lecture seule ; l'ajout et la modification passent par ItemDialog. Ils s'ajoutent aux devis depuis les prestations.
export function CustomItems({ tab, market, onChange, onAdd, onEdit, t }: { tab: CatalogItem["tab"]; market: Market; onChange: (m: Market) => void; onAdd: () => void; onEdit: (x: CatalogItem) => void; t: T }) {
  const items = market.items ?? [];
  const mine = items.filter((x) => x.tab === tab);
  return (
    <section className="max-w-4xl space-y-2" aria-labelledby={`h-items-${tab}`}>
      <h2 id={`h-items-${tab}`} className="text-base font-semibold">{t("cat.items.title")}</h2>
      <p className="text-sm text-muted">{t("cat.items.hint")}</p>
      {mine.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {mine.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {x.name}
                  {isRefItem(market, x) && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">{t("cat.items.refBadge")}</span>}
                </span>
                <span className="block text-xs text-muted">{[x.supplier, x.of && `${t("cat.items.of")} : ${ofLabel(tab, x.of, t)}`].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="text-right text-sm tabular-nums">
                <span className="block font-semibold">{fmt(x.price)} {t(`cat.items.p.${x.unit}`)}</span>
                {x.unit === "bar" && x.length ? <span className="block text-xs text-muted">{x.length / 1000} m · {fmt(perM({ length: x.length, price: x.price }))} {t("cat.unit.ml")}</span> : null}
              </span>
              <span className="flex shrink-0 gap-1">
                <button type="button" className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink" aria-label={`${t("common.edit")} ${x.name}`} data-tooltip={t("common.edit")} onClick={() => onEdit(x)}>
                  <Pencil size={15} aria-hidden />
                </button>
                <button type="button" className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-danger" aria-label={`${t("cat.items.remove")} ${x.name}`} data-tooltip={t("cat.items.remove")} onClick={() => onChange({ ...market, items: items.filter((y) => y.id !== x.id) })}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn-secondary !min-h-10" disabled={items.length >= 100} onClick={onAdd}>
        <Plus size={15} aria-hidden />
        {t("cat.items.add")}
      </button>
    </section>
  );
}

// Lignes de la liste du calcul auxquelles un article peut correspondre, par onglet.
const ofOptions = (tab: CatalogItem["tab"], t: T) =>
  tab === "profiles" ? PROFILE_KEYS.map((k) => ({ value: k as string, label: t(k) })) : tab === "glass" ? GLASSES.filter((g) => !HIDDEN_GLASSES.includes(g.id)).map((g) => ({ value: g.id as string, label: t(g.label) })) : ACCESSORIES.map((a) => ({ value: a.key as string, label: t(a.key) }));
const ofLabel = (tab: CatalogItem["tab"], of: string, t: T) => ofOptions(tab, t).find((o) => o.value === of)?.label ?? of;

// Fenêtre d'un article, un à la fois : Enregistrer l'ajoute (ou le modifie), Annuler ou Échap le laisse tel quel. Pas de <form> : l'éditeur est déjà dans le formulaire de la page.
type ItemProps = { market: Market; onSave: (x: CatalogItem, asRef: boolean) => void; onCancel: () => void; t: T };
export function ItemDialog({ item, ...props }: ItemProps & { item: CatalogItem | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (item && d && !d.open) {
      d.showModal();
      d.querySelector<HTMLInputElement>("#it-name")?.focus(); // showModal donne sinon le focus au bouton de fermeture
    }
    if (!item && d?.open) d.close();
  }, [item]);
  return (
    <dialog ref={dialog} onClose={props.onCancel} aria-labelledby="item-title" className="m-auto w-[min(34rem,94vw)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-[0_24px_64px_rgba(0,0,0,0.4)] backdrop:bg-black/60">
      {item && <ItemForm key={item.id} item={item} {...props} />}
    </dialog>
  );
}

// Contenu de la fenêtre : repart de l'article ouvert à chaque ouverture (key).
function ItemForm({ item, market, onSave, onCancel, t }: ItemProps & { item: CatalogItem }) {
  const [x, setX] = useState(item);
  const [asRef, setAsRef] = useState(() => isRefItem(market, item));
  const [error, setError] = useState(false);
  const set = (patch: Partial<CatalogItem>) => setX((cur) => ({ ...cur, ...patch }));
  const setOf = (of: string) => (of ? set({ of, unit: itemUnitFor(x.tab, of), length: x.tab === "profiles" ? (x.length ?? 6000) : undefined }) : set({ of: undefined }));
  const setUnit = (unit: CatalogItem["unit"]) => set({ unit, length: unit === "bar" ? (x.length ?? 6000) : undefined });
  const save = () => {
    if (!x.name.trim()) return setError(true);
    onSave({ ...x, name: x.name.trim(), supplier: x.supplier?.trim() || undefined }, asRef && !!x.of);
  };
  const isNew = !market.items?.some((y) => y.id === x.id);
  const bar = x.unit === "bar";
  return (
    <div className="space-y-4 p-5 sm:p-6" onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && (e.preventDefault(), save())}>
      <div className="flex items-start justify-between gap-4">
        <h2 id="item-title" className="text-lg font-semibold">{t(isNew ? "cat.items.dialogNew" : "cat.items.dialogEdit")}</h2>
        <button type="button" onClick={onCancel} aria-label={t("common.cancel")} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>
      <Field required htmlFor="it-name" label={t("cat.items.name")} error={error ? t("cat.items.nameRequired") : undefined}>
        <input id="it-name" className="input" maxLength={120} aria-invalid={error} value={x.name} onChange={(e) => { set({ name: e.target.value }); setError(false); }} />
      </Field>
      <Field htmlFor="it-sup" label={t("cat.items.supplier")}>
        <input id="it-sup" className="input" maxLength={120} value={x.supplier ?? ""} onChange={(e) => set({ supplier: e.target.value })} />
      </Field>
      <Field htmlFor="it-of" label={t("cat.items.of")}>
        <Select id="it-of" value={x.of ?? ""} onChange={setOf} searchable options={[{ value: "", label: t("cat.items.ofNone") }, ...ofOptions(x.tab, t)]} />
      </Field>
      <div className={`grid gap-3 ${bar ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <Field htmlFor="it-unit" label={t("cat.items.unit")}>
          <Select id="it-unit" value={x.unit} disabled={!!x.of} onChange={(v) => setUnit(v as CatalogItem["unit"])} options={ITEM_UNITS.map((u) => ({ value: u, label: t(`cat.items.u.${u}`) }))} />
        </Field>
        {bar && (
          <Field htmlFor="it-len" label={t("cat.bar.length")}>
            <NumField label={t("cat.bar.length")} unit="m" value={(x.length ?? 0) / 1000} onChange={(v) => set({ length: Math.round(v * 1000) })} />
          </Field>
        )}
        <Field htmlFor="it-price" label={t(bar ? "cat.bar.price" : "cat.price")} hint={bar && x.length && x.price ? `= ${fmt(perM({ length: x.length, price: x.price }))} ${t("cat.unit.ml")}` : undefined}>
          <NumField label={t(bar ? "cat.bar.price" : "cat.price")} unit={t(`cat.items.p.${x.unit}`)} value={x.price} onChange={(v) => set({ price: v })} />
        </Field>
      </div>
      {x.of && (
        <label className="flex items-start gap-3 rounded-xl border border-line bg-surface-2/40 p-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={asRef} onChange={(e) => setAsRef(e.target.checked)} />
          <span>
            <span className="block font-semibold">{t("cat.items.ref")}</span>
            <span className="block text-xs text-muted">{t("cat.items.refHint")}</span>
          </span>
        </label>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>{t("common.cancel")}</button>
        <button type="button" className="btn-primary" onClick={save}>{t("common.save")}</button>
      </div>
    </div>
  );
}
