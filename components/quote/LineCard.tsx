"use client";
import { FinishSwatch, GlassSwatch } from "../Swatch";
import { Box, CheckCircle2, ChevronDown, Copy, MessageSquareWarning, PauseCircle, Maximize2, Minus, Plus, Image as ImageIcon, Ruler, Trash2, X } from "lucide-react";
import { createContext, useContext, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import LineComments from "../LineComments";
import Viewer3DLoader from "../Viewer3DLoader";
import InfoTip, { type HelpTerm } from "../InfoTip";
import { Choice, Field, FinishPicker } from "../ui";
import WorksButton from "../WorksDialog";
import SectionView from "../SectionView";
import { allPieces, billed, billedText, cwPriceParts, fmt, lineTotal, nacoBlades, tariffKey, tariffsFor } from "@/lib/calc";
import { procure } from "@/lib/procure";
import { costLine, marginBasis, marginOf } from "@/lib/costing";
import { lineTitle } from "@/lib/describe";
import { drawingSvg } from "@/lib/drawing";
import { type T } from "@/lib/i18n";
import { type LineReview, CW_ROWS_SPEC, HIDDEN_OPENINGS, BOXES, CONTROLS, SLATS_RIDEAU, SLATS_ROULANT, type Slat, EXTRAS, FINISHES, glassChoices, GUARDS, HIDDEN_THICKNESSES, INFILLS, type Line, OPENINGS_BY_CATEGORY, PATTERNS, PATTERN_GLASSES, DIRECTIONS, type LeafMode, hasLeafConfig, rangeOn, leafMarks, leafModes, presetModes, RANGES, THICKNESSES, type Settings, leavesSpec, WORK_TYPES, workType, workPatch, standardSizes, SERIES_HINTS, splitOf } from "@/lib/model";
import CurtainWallFields from "./CurtainWallFields";
import SystemPicker from "./SystemPicker";
import Select from "../Select";
import { cap, price } from "./line";

const PHONE = "(max-width: 639px)";
const onPhone = (cb: () => void) => {
  const m = matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const usePhone = () => useSyncExternalStore(onPhone, () => matchMedia(PHONE).matches, () => false);

// Une carte d'ouvrage : configuration (type, dimensions, finitions, prix), aperçu 2D/3D et commentaires.
export function LineCard({
  l, i, t, settings, valid, onChange, onRemove, onDuplicate, onNeeds, num, clientMode = false, open = true, onToggle, locked = false, mark, quoteId, focused = false, review, slides: slidesProp, onSave,
}: {
  l: Line;
  i: number;
  t: T;
  settings: Settings;
  valid: boolean;
  onChange: (p: Partial<Line>) => void;
  onRemove?: () => void;
  onDuplicate: () => void;
  onNeeds: () => void;
  num: (v: string) => number;
  clientMode?: boolean; // demande d'un client : pas de prix ni de détail des profilés
  open?: boolean;
  onToggle?: () => void; // fourni : la carte est dépliable, avec un en-tête résumé
  locked?: boolean;
  mark?: string; // repère d'ouvrage (F-01…)
  quoteId?: string; // devis lié à un client : affiche le fil de commentaires de l'ouvrage
  focused?: boolean; // ouvrage visé par une notification
  review?: LineReview; // avis du client sur cet ouvrage
  onSave?: () => void; // bouton « Enregistrer l'ouvrage » (mode slides)
  slides?: boolean; // téléphone : aperçu en haut, une section de réglages à la fois, au doigt (par défaut : écran de moins de 640 px)
}) {
  const phone = usePhone();
  const slides = slidesProp ?? phone;
  const [view, setView] = useState<"2d" | "3d" | "section">("2d");
  const [full, setFull] = useState(false); // illustration en plein écran
  const [mini, setMini] = useState(false); // téléphone : aperçu replié, plus de place pour la section en cours
  // toutes les sections sont visibles et repliables ; seule « Configuration » est ouverte au départ (le reste se déplie à la demande)
  const [shut, setShut] = useState<Set<Sec>>(() => new Set<Sec>(["size", "finish", "price"]));
  const [tab, setTab] = useState<Sec>("config");
  const sec = useMemo<SecState>(() => ({ current: slides ? tab : null, shut, toggle: (n) => setShut((o) => { const c = new Set(o); if (!c.delete(n)) c.add(n); return c; }) }), [shut, slides, tab]);
  const cat = l.category;
  const openable = cat === "fenetre" || cat === "porte";
  const hasGlass = cat === "garde-corps" ? l.guard === "verre" : cat !== "volet" && !(cat === "porte" && l.infill === "pleine");
  const canPattern = PATTERN_GLASSES.includes(l.glassType) && cat !== "mur-rideau"; // une façade est en verre lisse
  const sk = valid ? drawingSvg(l, l.id, 360, 280) : null;
  const tooLong = valid && procure(allPieces([l]), settings.market, settings.kerf).groups.some((g) => g.tooLong.length > 0); // pièce plus longue que les barres des fournisseurs
  // prix selon les réglages, sans le prix au m² propre à l'ouvrage (bouton « Recalculer »)
  const auto = valid ? price({ ...l, rate: undefined }, settings) : l.unit;
  const bq = valid ? billed(l, settings) : null;
  // mur-rideau avec soufflets : au m², façade fixe et soufflets ont chacun leur tarif ; au prix de revient, le soufflet est la plus-value
  // de sa fabrication (cadre d'ouvrant, compas, limiteur, poignée, double joint, montage) sur la même façade toute fixe
  const cwParts = !valid || cat !== "mur-rideau" || !l.cwVents?.length || l.rate ? null
    : settings.pricing === "m2" ? cwPriceParts(l, tariffsFor(l, settings), settings.surcharges, settings.minArea, settings.tariffUnits)
    : (() => {
        const flat = price({ ...l, cwVents: undefined }, settings);
        const p = cwPriceParts(l, tariffsFor(l, settings), settings.surcharges, settings.minArea, settings.tariffUnits);
        return { fixed: { ...p.fixed, qty: Math.round(billed(l, settings).qty * 100) / 100, price: flat }, vents: { ...p.vents, price: auto - flat } };
      })();
  // coût de revient d'un ouvrage (jamais montré au client)
  const cost = open && !clientMode && valid ? costLine(l, marginBasis(settings)) : null;
  const margin = cost ? marginOf(l.unit, cost.full) : 0;
  const tone = margin < 0 ? "text-danger" : margin < settings.minMarginPct ? "text-warn" : "text-ok";
  const spec = leavesSpec(l);
  const std = valid ? standardSizes(l) : [];
  const p = (k: string) => `${l.id}-${k}`;
  // impact de l'option sur le prix (majoration des réglages), affiché à côté du choix
  const pct = (key: string) => {
    const v = key ? settings.surcharges[key] : 0;
    return v ? ` (${v > 0 ? "+" : ""}${v} %)` : "";
  };

  const title = `${mark ?? `${t("editor.line")} ${i + 1}`} · ${cap(lineTitle(l, t))}`;
  // Une colonne jusqu'à 2xl (l'illustration passe au-dessus), puis formulaire + illustration fixe à droite.
  const grid = "min-w-0";
  const finishPanel = (
        <Panel name="finish" title={t("editor.sectionFinish")} className="order-4 @2xl:order-none">
          <Choice dense name={p("rg")} legend={t("editor.range")} help="range" value={l.range} options={RANGES.filter((r) => r === l.range || rangeOn(settings.market, r)).map((r) => ({ value: r, label: t(`range.${r}`) }))} onChange={(range) => onChange({ range })} />
          <FinishPicker dense name={p("fn")} legend={t("editor.finish")} help="finish" value={l.finish} onChange={(finish) => onChange({ finish })} t={t} hide={settings.market.off?.finishes} />

          {hasGlass && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
              <Field htmlFor={p("gt")} label={t("editor.glassType")} help="glassType">
                <Select id={p("gt")} value={l.glassType} onChange={(v) => onChange({ glassType: v as Line["glassType"] })} options={glassChoices(cat, l.glassType).map((g) => ({ value: g.id, label: t(g.label), leading: <GlassSwatch id={g.id} size={22} /> }))} />
              </Field>
              </div>
              <Field htmlFor={p("th")} label={t("editor.thickness")} help="thickness">
                <Select id={p("th")} value={l.thickness} onChange={(v) => onChange({ thickness: v as Line["thickness"] })} options={THICKNESSES.filter((x) => !HIDDEN_THICKNESSES.includes(x) || x === l.thickness).map((x) => ({ value: x, label: t(`thickness.${x}`) }))} />
              </Field>
              {cat !== "mur-rideau" && (
              <Field htmlFor={p("pt")} label={t("editor.pattern")} help="pattern">
                <Select id={p("pt")} disabled={!canPattern} value={canPattern ? l.pattern : "none"} onChange={(v) => onChange({ pattern: v as Line["pattern"] })} options={PATTERNS.map((x) => ({ value: x, label: t(`pattern.${x}`) }))} />
              </Field>
              )}
            </div>
          )}

          {/* moustiquaire et grille masquées tant que leur rendu 3D n'est pas présentable : seul un ouvrage qui en a déjà les montre, pour pouvoir les retirer */}
          {openable && l.extras.length > 0 && (
            <fieldset>
              <legend className="mb-1 text-sm font-semibold text-label field-label">{t("editor.extras")}</legend>
              <div className="flex flex-wrap gap-2">
                {EXTRAS.filter((x) => l.extras.includes(x)).map((x) => (
                  <label key={x} className="cursor-pointer">
                    <input type="checkbox" className="peer sr-only" checked={l.extras.includes(x)} onChange={(e) => onChange({ extras: e.target.checked ? [...l.extras, x] : l.extras.filter((y) => y !== x) })} />
                    <span className="flex min-h-9 items-center rounded-lg border border-line bg-surface px-2.5 text-sm font-medium peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-primary">{t(`extra.${x}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </Panel>
  );
  const configPanel = (
        <Panel name="config" title={t("editor.sectionConfig")} className="order-2 @2xl:order-none">
          <Choice dense name={p("cat")} legend={t("editor.category")} help="category" value={workType(l)} options={WORK_TYPES.map((w) => ({ value: w, label: cap(w === "naco" ? t("opening.jalousie") : w === "roulant" || w === "rideau" ? t(`shutter.${w}`) : t(`cat.${w}`)) }))} onChange={(w) => onChange(workPatch(w, l))} />

          {cat === "volet" && (
            <div className="space-y-3">
              <div className="grid gap-3">
                <Choice dense name={p("ct")} legend={t("editor.control")} help="control" value={l.control} options={CONTROLS.map((c) => ({ value: c, label: cap(t(`control.${c}`)) + pct(c === "motorise" ? "control.motorise" : "") }))} onChange={(control) => onChange({ control })} />
              </div>
              <Choice
                dense
                name={p("bx")}
                legend={t("editor.box")}
                value={l.box ?? "apparent"}
                options={BOXES.filter((b) => l.shutter === "roulant" || b !== "tunnel").map((b) => ({ value: b, label: t(`box.${b}`) + pct(`volet.box.${b}`) }))}
                onChange={(box) => onChange({ box })}
              />
              <Choice
                dense
                name={p("sl")}
                legend={t("editor.slat")}
                value={(l.slat ?? (l.shutter === "roulant" ? "39" : "pleine")) as Slat}
                options={(l.shutter === "roulant" ? SLATS_ROULANT : SLATS_RIDEAU).map((s) => ({ value: s as Slat, label: t(`slat.${s}`) + pct(`volet.slat.${s}`) }))}
                onChange={(slat) => onChange({ slat })}
              />
              <label className="flex min-h-9 w-fit cursor-pointer items-center">
                <input type="checkbox" className="peer sr-only" checked={!!l.net} onChange={(e) => onChange({ net: e.target.checked })} />
                <span className="flex min-h-9 items-center rounded-lg border border-line bg-surface px-2.5 text-sm font-medium peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-primary">
                  {t("editor.vnet")}
                  {pct("volet.net")}
                </span>
              </label>
            </div>
          )}
          {cat === "garde-corps" && <Choice dense name={p("gd")} legend={t("editor.guard")} help="guard" value={l.guard} options={GUARDS.map((g) => ({ value: g, label: cap(t(`guard.${g}`)) }))} onChange={(guard) => onChange({ guard })} />}
          {openable && l.opening !== "jalousie" && <Choice dense name={p("op")} legend={t("editor.opening")} help="opening" value={l.opening} options={OPENINGS_BY_CATEGORY[cat].filter((o) => o !== "jalousie" && (!HIDDEN_OPENINGS.includes(o) || o === l.opening)).map((o) => ({ value: o, label: cap(t(`opening.${o}`)) }))} onChange={(opening) => onChange({ opening })} />}

          <SystemPicker l={l} settings={settings} t={t} onChange={onChange} id={p("sys")} />
          {openable && l.opening !== "jalousie" && !l.sys && (
            <Field htmlFor={p("series")} label={t("editor.series")}>
              <input id={p("series")} className="input" list={p("series-list")} maxLength={24} placeholder={t("editor.seriesPh")} value={l.series ?? ""} onChange={(e) => onChange({ series: e.target.value || undefined })} />
              {/* séries courantes et celles dont le menuisier a réglé le prix pour ce type d'ouvrage */}
              <datalist id={p("series-list")}>{[...new Set([...(settings.seriesTariffs ?? []).filter((x) => x.key === tariffKey(l)).map((x) => x.series), ...SERIES_HINTS[l.opening === "coulissant" ? "coulissant" : "ouvrant"]])].map((x) => <option key={x} value={x} />)}</datalist>
            </Field>
          )}

          {(spec && spec.max > spec.min && cat !== "mur-rideau") || cat === "porte" ? (
            <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
              {spec && spec.max > spec.min && (
                <Stepper
                  id={p("lv")}
                  label={cat === "cloison" ? t("editor.panels") : t("editor.leaves")}
                  help="leaves"
                  value={l.leaves}
                  min={spec.min}
                  max={spec.max}
                  hint={t("editor.leavesRange").replace("{min}", String(spec.min)).replace("{max}", String(spec.max))}
                  onChange={(leaves) => onChange({ leaves })}
                />
              )}

              {cat === "porte" && <Choice dense name={p("in")} legend={t("editor.infill")} help="infill" value={l.infill} options={INFILLS.map((x) => ({ value: x, label: t(`infill.${x}`) }))} onChange={(infill) => onChange({ infill })} />}
          {cat === "porte" && (l.infill === "traverse" || l.infill === "semi") && (
            <div role="group" aria-label={t("editor.split")} className="space-y-1.5">
              <p className="text-xs text-muted">{t("editor.split")}</p>
              <div className="flex flex-wrap items-center gap-2">
                {[0.33, 0.4, 0.5, 0.6, 0.67].map((x) => (
                  <button key={x} type="button" aria-pressed={Math.abs(splitOf(l) - x) < 0.005} onClick={() => onChange({ splitAt: x })} className={CHIP}>
                    {x === 0.5 ? t("editor.splitMid") : `${Math.round(x * 100)} %`}
                  </button>
                ))}
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  <input type="number" inputMode="numeric" min={25} max={75} aria-label={t("editor.split")} className="input !min-h-8 !w-16 !px-2 !py-0 text-sm" value={Math.round(splitOf(l) * 100)} onChange={(e) => onChange({ splitAt: Math.min(0.75, Math.max(0.25, num(e.target.value) / 100 || 0.5)) })} />
                  %
                </label>
              </div>
            </div>
          )}
            </div>
          ) : null}

          {!clientMode && openable && l.opening !== "coulissant" && l.opening !== "jalousie" && l.leaves >= 2 && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={!!l.battement} onChange={(e) => onChange({ battement: e.target.checked || undefined })} />{t("editor.battement")}</label>
          )}
          {hasLeafConfig(l) && <LeafConfig l={l} t={t} onChange={onChange} id={l.id} />}
        </Panel>
  );
  const sizePanel = (
        <Panel name="size" title={t("editor.sectionSizePlace")} className="order-3 @2xl:order-none">
          {cat === "mur-rideau" ? (() => {
            // mur-rideau : on saisit une trame (entraxe des montants × hauteur de trame) et leur nombre ; la façade en découle
            const rows = l.rows ?? 1;
            const uw = Math.round(l.width / l.leaves);
            const uh = Math.round(l.height / rows);
            return (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field required htmlFor={p("w")} label={t("editor.cwUnitW")} help="dims">
                    <input id={p("w")} className="input" type="number" inputMode="numeric" value={uw || ""} aria-invalid={!valid} onChange={(e) => onChange({ width: num(e.target.value) * l.leaves, cwColW: undefined })} />
                  </Field>
                  <Field required htmlFor={p("h")} label={t("editor.cwUnitH")} help="dims">
                    <input id={p("h")} className="input" type="number" inputMode="numeric" value={uh || ""} aria-invalid={!valid} onChange={(e) => onChange({ height: num(e.target.value) * rows, cwRowH: undefined })} />
                  </Field>
                </div>
                <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
                  <Stepper id={p("lv")} label={t("editor.cwCols")} value={l.leaves} min={spec?.min ?? 1} max={spec?.max ?? 10} onChange={(leaves) => onChange({ leaves, width: uw * leaves, cwColW: undefined })} />
                  <Stepper id={p("rows")} label={t("editor.cwRows")} value={rows} min={CW_ROWS_SPEC.min} max={CW_ROWS_SPEC.max} onChange={(r) => onChange({ rows: r, height: uh * r, cwRowH: undefined })} />
                </div>
                <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm" role="status">
                  <strong>{t("editor.cwTotal")} : {fmt(l.width)} × {fmt(l.height)} mm</strong> <span className="text-muted">· {fmt(Math.round((l.width * l.height) / 1e4) / 100)} m² · {t("editor.cwHint")}</span>
                </p>
                {valid && <CurtainWallFields l={l} id={l.id} t={t} onChange={onChange} />}
              </div>
            );
          })() : (
          <div className="grid grid-cols-2 gap-3">
            <Field required htmlFor={p("w")} label={cat === "garde-corps" ? t("editor.length") : t("editor.width")} help="dims">
              <input id={p("w")} className="input" type="number" inputMode="numeric" value={l.width || ""} aria-invalid={!valid} onChange={(e) => onChange({ width: num(e.target.value) })} />
            </Field>
            <Field required htmlFor={p("h")} label={t("editor.height")} help="dims">
              <input id={p("h")} className="input" type="number" inputMode="numeric" value={l.height || ""} aria-invalid={!valid} onChange={(e) => onChange({ height: num(e.target.value) })} />
            </Field>
          </div>
          )}
          {l.opening === "jalousie" && valid && (
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm" role="status">
              <strong>{nacoBlades(l.height)} {t("naco.blades")}</strong> <span className="text-muted">· {t("naco.bladesHint")}</span>
            </p>
          )}
          {std.length > 0 && (
            <div role="group" aria-label={t("editor.stdSizes")} className="space-y-1.5">
              <p className="text-xs text-muted">{t("editor.stdSizes")}{cat === "porte" && ` · ${t("editor.doorStd")}`}</p>
              <div className="flex flex-wrap gap-2">
                {std.map((z) => (
                  <button key={`${z.w}x${z.h}`} type="button" aria-pressed={l.width === z.w && l.height === z.h && (!z.leaves || l.leaves === z.leaves)} onClick={() => onChange({ width: z.w, height: z.h, ...(z.leaves ? { leaves: z.leaves } : {}) })} className={CHIP}>
                    {z.w / 10} × {z.h / 10} cm{z.leaves && z.leaves > 1 ? ` · ${z.leaves} ${t("editor.leavesWord")}` : ""}
                  </button>
                ))}
                <button type="button" aria-pressed={!std.some((z) => l.width === z.w && l.height === z.h)} onClick={() => document.getElementById(p("w"))?.focus()} className={CHIP}>
                  {t("editor.customSize")}
                </button>
              </div>
            </div>
          )}
          {!valid && <p role="alert" className="text-sm font-medium text-danger">{t("editor.invalidSize")}</p>}
          {tooLong && <p role="alert" className="text-sm font-medium text-danger">{t("editor.tooLong")}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field htmlFor={p("room")} label={t("editor.room")} help="room">
              <input id={p("room")} className="input" maxLength={60} placeholder={t("editor.roomPlaceholder")} value={l.room ?? ""} onChange={(e) => onChange({ room: e.target.value })} />
            </Field>
            <Field htmlFor={p("note")} label={t("editor.lineNote")}>
              <input id={p("note")} className="input" maxLength={300} value={l.note ?? ""} onChange={(e) => onChange({ note: e.target.value })} />
            </Field>
          </div>
        </Panel>
  );
  const pricePanel = !clientMode && (
          <Panel name="price" title={t("editor.sectionPrice")} className="order-5 @2xl:order-none">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div className="flex flex-wrap items-end gap-3">
                {bq && (
                  <div className="w-44">
                    <Field htmlFor={p("rate")} label={t("editor.rate").replace("{u}", bq.unit)}>
                      <input id={p("rate")} className="input" type="number" inputMode="numeric" min={0} placeholder={fmt(Math.round(auto / bq.qty))} value={l.rate ? Math.round(l.rate) : ""} onChange={(e) => onChange({ rate: num(e.target.value) || undefined })} />
                    </Field>
                  </div>
                )}
                <div className="w-44">
                  <Field htmlFor={p("u")} label={t("editor.unit")}>
                    {/* prix saisi à la main : gardé comme prix au m² de l'ouvrage, pour survivre aux changements de cotes et d'options */}
                    <input id={p("u")} className="input" type="number" inputMode="numeric" min={0} value={l.unit || ""} onChange={(e) => { const u = num(e.target.value); onChange({ unit: u, rate: bq && u ? u / bq.qty : undefined }); }} />
                  </Field>
                </div>
                {(l.rate || auto !== l.unit) && (
                  <button type="button" className="btn-secondary" onClick={() => onChange({ rate: undefined })}>
                    {t("editor.recalc")} ({fmt(auto)})
                  </button>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-muted">{t("editor.lineTotal")}{valid ? ` · ${billedText(l, settings, t)}` : ""}</p>
                <p className="text-xl font-bold tabular-nums">{fmt(lineTotal(l))} {t("common.currency")}</p>
              </div>
            </div>
            {cwParts && (
              // un mur-rideau avec soufflets : deux prix distincts, la façade fixe et les soufflets (par exemplaire)
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 rounded-lg bg-surface-2 px-3 py-2 text-xs">
                <dt className="text-muted">{t("editor.cwFixed")} · {fmt(cwParts.fixed.qty)} {cwParts.fixed.unit}</dt>
                <dd className="text-right font-semibold tabular-nums">{fmt(cwParts.fixed.price)} {t("common.currency")}</dd>
                <dt className="text-muted">{cwParts.vents.count} {t("editor.cwVentsWord")} · {fmt(cwParts.vents.area)} m²</dt>
                <dd className="text-right font-semibold tabular-nums">{fmt(cwParts.vents.price)} {t("common.currency")}</dd>
              </dl>
            )}
            {cost && (
              <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-muted">{t("cost.material")}</dt><dd className="font-semibold tabular-nums">{fmt(cost.material)}</dd></div>
                  {settings.pricing === "cost" ? (
                    <>
                      <div><dt className="text-xs text-muted">{t("cost.labor")}</dt><dd className="font-semibold tabular-nums">{fmt(cost.labor)}</dd></div>
                      <div><dt className="text-xs text-muted">{t("cost.full")}</dt><dd className="font-semibold tabular-nums">{fmt(cost.full)}</dd></div>
                    </>
                  ) : (
                    <>
                      <div><dt className="text-xs text-muted">{t("cost.price")}</dt><dd className="font-semibold tabular-nums">{fmt(l.unit)}</dd></div>
                      <div><dt className="text-xs text-muted">{t("cost.profit")}</dt><dd className={`font-bold tabular-nums ${tone}`}>{fmt(l.unit - cost.full)}</dd></div>
                    </>
                  )}
                  <div><dt className="text-xs text-muted">{t("cost.margin")}</dt><dd className={`font-bold tabular-nums ${tone}`}>{margin > 0 ? "+" : ""}{margin} %</dd></div>
                </dl>
                <p role="status" className={`text-xs font-medium ${tone}`}>
                  {margin < 0 ? t("cost.loss") : margin < settings.minMarginPct ? t("cost.low") : t("cost.ok")}
                </p>
                {cost.incomplete && <p role="alert" className="text-xs font-medium text-warn">{t("cost.incomplete")}</p>}
                <p className="text-[11px] text-muted">{t("cost.shared")}</p>
              </div>
            )}
            <p className="text-xs text-muted">{t(l.rate ? "editor.rateHint" : "editor.unitHint")}</p>
          </Panel>
  );
  const toggles = (
          <div role="group" aria-label={t("editor.preview")} className={`flex gap-0.5 rounded-full border border-line p-0.5 ${slides ? "min-w-0 flex-1 [&>button]:flex-1 [&>button]:justify-center [&>button]:whitespace-nowrap" : ""}`}>
            <button type="button" aria-pressed={view === "2d"} onClick={() => setView("2d")} className={`flex min-h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium ${view === "2d" ? "bg-primary text-on-primary" : "text-muted hover:text-ink"}`}>
              <ImageIcon size={13} aria-hidden />
              {t("viewer.show2d")}
            </button>
            <button type="button" aria-pressed={view === "3d"} disabled={!valid} onClick={() => setView("3d")} className={`flex min-h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium disabled:opacity-50 ${view === "3d" ? "bg-primary text-on-primary" : "text-muted hover:text-ink"}`}>
              <Box size={13} aria-hidden />
              {t("viewer.show3d")}
            </button>
            {(cat === "fenetre" || cat === "porte") && (
              <button type="button" aria-pressed={view === "section"} disabled={!valid} onClick={() => setView("section")} className={`flex min-h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium disabled:opacity-50 ${view === "section" ? "bg-primary text-on-primary" : "text-muted hover:text-ink"}`}>
                <Ruler size={13} aria-hidden />
                {t("viewer.showSection")}
              </button>
            )}
          </div>
  );
  const ICON_BTN = "grid size-10 shrink-0 place-items-center rounded-full border border-line text-muted hover:bg-surface-2 hover:text-ink";
  // big : plein écran, l'illustration prend toute la place disponible
  const stage = (big: boolean) =>
    view === "section" && valid && (cat === "fenetre" || cat === "porte") ? (
      <div className={big ? "h-full overflow-auto rounded-xl bg-white [&_svg]:h-full [&_svg]:w-full" : ""}><SectionView line={l} /></div>
    ) : view === "3d" && valid ? (
      <Viewer3DLoader line={l} onChange={locked ? undefined : onChange} workPicker={false} /* Mesures et Finitions sont juste en dessous : pas de réglages en double sous la vue */ hideFinishes={settings.market.off?.finishes} compact={slides || big} height={big ? "calc(100dvh - 4rem - env(safe-area-inset-top) - env(safe-area-inset-bottom))" : undefined} />
    ) : sk ? (
      <div role="img" aria-label={`${lineTitle(l, t)} ${l.width} × ${l.height} mm`} className={`flex justify-center rounded-xl bg-white p-2 ${big ? "h-full [&>svg]:h-full [&>svg]:w-full" : slides ? "[&>svg]:h-[18vh] [&>svg]:w-auto" : ""}`} dangerouslySetInnerHTML={{ __html: sk.svg }} />
    ) : (
      <div className="h-44 rounded-xl bg-surface-2" />
    );
  const preview = (
        <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          {/* téléphone : pas de titre, les trois vues prennent toute la largeur */}
          {!slides && <p className="text-xs text-muted">{view === "3d" ? t("viewer.title") : t("editor.preview")}</p>}
          <div className={`flex items-center gap-1.5 ${slides ? "w-full" : ""}`}>
            {toggles}
            <button type="button" className={ICON_BTN} onClick={() => setFull(true)} aria-label={t("viewer.fullscreen")} data-tooltip={t("viewer.fullscreen")}>
              <Maximize2 size={14} aria-hidden />
            </button>
          </div>
        </div>
        {stage(false)}
        {full &&
          // portail : le bandeau collant (flou d'arrière-plan) piégerait un « fixed » à l'intérieur
          createPortal(
            <div role="dialog" aria-modal="true" aria-label={t("editor.preview")} onKeyDown={(e) => e.key === "Escape" && setFull(false)} className="fixed inset-0 z-[150] flex flex-col gap-2 bg-bg p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <div className="flex items-center gap-1.5">
                <div className="flex min-w-0 flex-1 [&>div]:w-full [&>div>button]:flex-1 [&>div>button]:justify-center">{toggles}</div>
                <button type="button" autoFocus className={ICON_BTN} onClick={() => setFull(false)} aria-label={t("viewer.close")}>
                  <X size={16} aria-hidden />
                </button>
              </div>
              <div className="min-h-0 flex-1">{stage(true)}</div>
            </div>,
            document.body,
          )}
        </div>
  );
  const actions = (
        <div className="space-y-3">
        {!clientMode && (
          <button type="button" className="btn-secondary w-full" onClick={onNeeds} disabled={!valid}>
            <Ruler size={16} aria-hidden />
            {t("needsPage.open")}
          </button>
        )}
        {valid && <WorksButton line={l} />}
        <div className="flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={onDuplicate} disabled={locked}>
            <Copy size={16} aria-hidden />
            {t("editor.duplicateLine")}
          </button>
          {onRemove && (
            <button type="button" className="btn-danger" onClick={onRemove} disabled={locked} aria-label={t("editor.removeLine")} data-tooltip={t("editor.removeLine")}>
              <Trash2 size={16} aria-hidden />
            </button>
          )}
        </div>
        </div>
  );
  const body = (
    <SecCtx.Provider value={sec}>
      <div className="@container min-w-0">
       <div className="grid gap-3 @2xl:grid-cols-[1.15fr_1fr] @2xl:items-start">
        <div className="contents @2xl:flex @2xl:min-w-0 @2xl:flex-col @2xl:gap-3">
        {configPanel}

        {sizePanel}

        {pricePanel}
        </div>
        <div className="contents @2xl:flex @2xl:min-w-0 @2xl:flex-col @2xl:gap-3">
        <div className="order-1 min-w-0 space-y-3 @2xl:order-none">
        {preview}
        {actions}
      </div>
        {finishPanel}

        </div>
       </div>
      </div>

    </SecCtx.Provider>
  );

  // Slides : l'aperçu et les onglets restent collés sous la barre de l'application pendant qu'on règle ; on passe d'une section à l'autre par onglet ou balayage.
  const tabs: Sec[] = clientMode ? ["config", "size", "finish"] : ["config", "size", "finish", "price"];
  const tabTitle: Record<Sec, string> = { config: t("editor.sectionConfig"), size: t("editor.sectionSizePlace"), finish: t("editor.sectionFinish"), price: t("editor.sectionPrice") };
  // libellés courts : quatre cases tiennent sur la largeur d'un téléphone
  const tabShort: Record<Sec, string> = { ...tabTitle, config: t("editor.tab.config"), size: t("editor.tab.size") };
  const at = tabs.indexOf(tab);
  const move = (d: number) => setTab(tabs[Math.min(tabs.length - 1, Math.max(0, at + d))]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const slidesBody = (
    <SecCtx.Provider value={sec}>
      <div className="min-w-0 space-y-3">
        {/* l'aperçu défile avec la page (on le remonte pour voir tout le détail de la section) ; seuls les onglets restent collés en haut */}
        {!mini && preview}
        <div className="sticky top-[calc(var(--head,3.4rem)+env(safe-area-inset-top))] liquid z-10 -mx-3 !rounded-none border-x-0 border-t-0 px-3 py-2">
        {/* une case par section, 40 px au doigt, libellé entier (deux lignes sur petit écran) ; le chevron replie l'aperçu pour laisser la place aux réglages */}
        <div className="flex items-center gap-1.5">
          <div role="tablist" aria-label={t("editor.lines")} className="grid min-w-0 flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
            {tabs.map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-10 min-w-0 rounded-xl px-1 text-[11px] font-semibold leading-tight [overflow-wrap:anywhere] ${tab === k ? "bg-primary text-on-primary" : "border border-line text-muted hover:text-ink"}`}>
                {tabShort[k]}
              </button>
            ))}
          </div>
          <button type="button" className={ICON_BTN} aria-expanded={!mini} onClick={() => setMini((m) => !m)} aria-label={t(mini ? "editor.previewShow" : "editor.previewHide")}>
            <ChevronDown size={16} aria-hidden className={`transition-transform ${mini ? "" : "rotate-180"}`} />
          </button>
        </div>
        </div>
        <div
          role="tabpanel"
          aria-label={tabTitle[tab]}
          onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={(e) => {
            const s0 = touch.current;
            touch.current = null;
            if (!s0) return;
            const dx = e.changedTouches[0].clientX - s0.x;
            const dy = e.changedTouches[0].clientY - s0.y;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
          }}
        >
          {configPanel}
          {sizePanel}
          {finishPanel}
          {pricePanel}
        </div>
        <span className="flex justify-center gap-1.5" aria-hidden>
          {tabs.map((k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === tab ? "w-5 bg-primary" : "w-1.5 bg-line"}`} />)}
        </span>
        {onSave && (
          <button type="button" className="btn-primary w-full" onClick={onSave} disabled={!valid}>
            <CheckCircle2 size={17} aria-hidden />
            {t("app.saveLine")}
          </button>
        )}
        {actions}
      </div>
    </SecCtx.Provider>
  );

  if (!onToggle)
    return (
      <fieldset className={`card ${slides ? "!p-3" : ""} ${grid}`}>
        <legend className="px-2 text-sm font-semibold text-muted">{title}</legend>
        {slides ? slidesBody : body}
      </fieldset>
    );

  const finish = FINISHES.find((f) => f.id === l.finish);
  const thumb = valid && !open ? drawingSvg(l, `th${l.id}`, 76, 58) : null;
  const leafList = valid && (cat === "fenetre" || cat === "porte" || cat === "cloison" || cat === "mur-rideau") && l.leaves > 1 ? leafMarks(l).join(" · ") : "";
  return (
    <div id={`line-${l.id}`} className={`card scroll-mt-20 !p-0 ${valid ? "" : "border-danger"} ${focused ? "ring-2 ring-primary" : ""}`}>
      <h3 className="m-0">
        <button type="button" aria-expanded={open} aria-controls={`${l.id}-body`} onClick={onToggle} className={`flex w-full items-center rounded-2xl text-left hover:bg-surface-2/60 ${slides ? "gap-2 px-3 py-3" : "gap-3 px-4 py-3.5 sm:px-6"}`}>
          <ChevronDown size={18} aria-hidden className={`shrink-0 text-muted transition-transform ${open ? "" : "-rotate-90"}`} />
          {thumb && <span aria-hidden className="hidden h-14 w-[4.75rem] shrink-0 place-items-center rounded-lg bg-white sm:grid p-0.5 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: thumb.svg }} />}
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold leading-snug sm:truncate">{title}</span>
            {review && (
              <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${review.state === "approved" ? "bg-good/15 text-ok" : review.state === "hold" ? "bg-surface-2 text-muted" : "bg-warn/15 text-warn"}`}>
                {review.state === "approved" ? <CheckCircle2 size={12} aria-hidden /> : review.state === "hold" ? <PauseCircle size={12} aria-hidden /> : <MessageSquareWarning size={12} aria-hidden />}
                {review.state === "approved" ? t("line.approvedByClient") : review.state === "hold" ? t("line.heldByClient") : `${t("line.requestedByClient")}${review.topic ? ` · ${t(`act.topic.${review.topic}`)}` : ""}`}
              </span>
            )}
            <span className="flex flex-wrap items-center gap-x-2 text-sm font-normal text-muted">
              <span>{valid ? `${l.width} × ${l.height} mm` : t("editor.invalidSize")}</span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1.5">
                <FinishSwatch id={finish?.id ?? "blanc"} size={16} />
                {t(`range.${l.range}`)}
              </span>
              {leafList && (
                <>
                  <span aria-hidden>·</span>
                  <span className="font-medium tabular-nums">{leafList}</span>
                </>
              )}
            </span>
          </span>
          {!clientMode && (
            <span className="shrink-0 text-right">
              <span className="block font-semibold tabular-nums">{valid ? fmt(lineTotal(l)) : "-"} {t("common.currency")}</span>
              <span className="text-xs font-normal text-muted">{t("editor.qty")} : {l.qty}</span>
            </span>
          )}
          <span className="sr-only">{open ? t("editor.collapseLine") : t("editor.expandLine")}</span>
        </button>
      </h3>
      {open && (
        // seuls les champs de saisie (les blocs « Panel ») sont verrouillés : l'aperçu 2D/3D et le détail des profilés restent consultables
        <LockedCtx.Provider value={locked}>
          <div id={`${l.id}-body`} className={`border-t border-line ${slides ? "p-3" : "p-4 sm:p-6"} ${grid}`}>
            {review?.message && (
              <p role="note" className={`mb-4 rounded-lg border px-3 py-2 text-sm ${review.state === "request" ? "border-warn/40 bg-warn/10" : review.state === "hold" ? "border-line bg-surface-2" : "border-good/40 bg-good/10"}`}>
                <strong>{review.state === "request" ? t("line.requestedByClient") : review.state === "hold" ? t("line.heldByClient") : t("line.opinion")} :</strong> {review.message}
              </p>
            )}
            {/* quantité en tête de l'ouvrage : plusieurs fenêtres identiques se comptent ici, pas en dupliquant l'ouvrage */}
            <fieldset disabled={locked} className="mb-4">
              <Stepper id={p("q")} label={t("editor.qty")} hint={t("editor.qtyHint")} value={l.qty || 1} min={1} max={999} onChange={(qty) => onChange({ qty })} />
            </fieldset>
            {slides ? slidesBody : body}
          </div>
        </LockedCtx.Provider>
      )}
      {open && quoteId && (
        <div className="border-t border-line p-4 sm:p-6">
          <LineComments quoteId={quoteId} lineId={l.id} me="menuisier" />
        </div>
      )}
    </div>
  );
}


// Bloc de formulaire d'un ouvrage : cadre discret, titre en capitales.
const LockedCtx = createContext(false);
type Sec = "config" | "size" | "finish" | "price";
type SecState = { current: Sec | null; shut: Set<Sec>; toggle: (n: Sec) => void };
const SecCtx = createContext<SecState>({ current: null, shut: new Set(), toggle: () => {} });
const CHIP = "min-h-8 rounded-full border border-line px-3 text-xs font-medium hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary";

function Panel({ name, title, children, className = "" }: { name: Sec; title: string; children: React.ReactNode; className?: string }) {
  const locked = useContext(LockedCtx);
  const { current, shut, toggle } = useContext(SecCtx);
  if (current !== null && current !== name) return null;
  const folded = current === null && shut.has(name);
  if (current !== null)
    return (
      <fieldset disabled={locked} className={`m-0 min-w-0 ${className}`}>
        <div className="steps space-y-3">{children}</div>
      </fieldset>
    );
  const head = (
    <>
      <span aria-hidden className="h-6 w-1.5 rounded-full bg-accent" />
      {title}
    </>
  );
  return (
    <fieldset disabled={locked} className={`m-0 min-w-0 space-y-3 rounded-xl border border-line bg-surface-2/30 p-3.5 sm:p-4 ${className}`}>
      <h4 className={`-mx-3.5 -mt-3.5 bg-accent/15 px-3.5 py-3 text-base font-bold tracking-tight text-accent-ink sm:-mx-4 sm:-mt-4 sm:px-4 ${folded ? "-mb-3.5 rounded-xl sm:-mb-4" : "rounded-t-xl"}`}>
        {current === null ? (
          <button type="button" aria-expanded={!folded} onClick={() => toggle(name)} className="flex w-full items-center gap-2 text-left">
            {head}
            <ChevronDown size={16} aria-hidden className={`ml-auto text-muted transition-transform ${folded ? "-rotate-90" : ""}`} />
          </button>
        ) : (
          <span className="flex items-center gap-2">{head}</span>
        )}
      </h4>
      {!folded && <div className="steps space-y-3">{children}</div>}
    </fieldset>
  );
}

// Nombre entier borné avec − / + (remplace les puces + champ « autre nombre »).
function Stepper({ id, label, help, value, min, max, hint, onChange }: { id: string; label: string; help?: HelpTerm; value: number; min: number; max: number; hint?: string; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Math.round(n) || min)));
  const btn = "grid size-10 place-items-center text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="space-y-1">
      <div className="flex items-center"><label htmlFor={id} className="text-sm font-semibold text-label field-label">{label}</label>{help && <InfoTip term={help} />}</div>
      <div className="inline-flex items-center overflow-hidden rounded-lg border border-line bg-surface">
        <button type="button" className={btn} onClick={() => set(value - 1)} disabled={value <= min} aria-label={`${label} −`}>
          <Minus size={16} aria-hidden />
        </button>
        <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} className="h-10 w-12 border-x border-line bg-transparent text-center text-sm font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
        <button type="button" className={btn} onClick={() => set(value + 1)} disabled={value >= max} aria-label={`${label} +`}>
          <Plus size={16} aria-hidden />
        </button>
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

// Un vantail par tuile : repère professionnel (V1, F1…) et fonction (fixe, coulisse, charnières). Les raccourcis remplissent toutes les tuiles d'un coup.
function LeafConfig({ l, t, onChange, id }: { l: Line; t: T; onChange: (p: Partial<Line>) => void; id: string }) {
  const modes = leafModes(l);
  const marks = leafMarks(l);
  const sliding = l.opening === "coulissant";
  const n = l.leaves;
  const label = (m: LeafMode) => t(m === "F" ? "leaf.F" : m === "B" ? "leaf.B" : l.opening === "soufflet" ? "leaf.mobile" : sliding ? (m === "L" ? "leaf.slideL" : "leaf.slideR") : m === "L" ? "leaf.hingeL" : "leaf.hingeR");
  const allowed = (i: number): LeafMode[] => (sliding ? (["F", ...(i > 0 ? ["L"] : []), ...(i < n - 1 ? ["R"] : [])] as LeafMode[]) : l.opening === "soufflet" ? ["F", "L"] : l.category === "porte" ? ["F", "L", "R", "B"] : ["F", "L", "R"]);
  const same = (a: LeafMode[], b: LeafMode[]) => a.join() === b.join();
  const set = (i: number, m: LeafMode) => onChange({ leafCfg: modes.map((x, j) => (j === i ? m : x)) });
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-semibold text-label field-label">{t("editor.leafConfig")}</legend>
      {sliding && (
        <div role="group" aria-label={t("editor.shortcuts")} className="flex flex-wrap items-center gap-1.5">
          {DIRECTIONS.map((d) => (
            <button key={d} type="button" aria-pressed={same(modes, presetModes(l, d))} onClick={() => onChange({ direction: d, leafCfg: presetModes(l, d) })} className="min-h-8 rounded-full border border-line px-3 text-xs font-medium hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">
              {t(`dir.${d}.slide`)}
            </button>
          ))}
        </div>
      )}
      <ul className="flex flex-wrap gap-2">
        {modes.map((m, i) => (
          <li key={i} className={`flex min-w-[7.5rem] flex-col gap-1 rounded-lg border p-1.5 ${m === "F" ? "border-line bg-surface-2/60" : "border-primary/50 bg-primary/5"}`}>
            <label htmlFor={`${id}-lf${i}`} className="text-xs font-bold tabular-nums">{marks[i]}</label>
            <Select id={`${id}-lf${i}`} className="!min-h-9 !min-w-[11rem] !px-2.5 !py-1" value={m} onChange={(v) => set(i, v as LeafMode)} options={allowed(i).map((x) => ({ value: x, label: label(x) }))} />
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
