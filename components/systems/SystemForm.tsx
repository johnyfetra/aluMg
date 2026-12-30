"use client";
import { Calculator, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { fmt } from "@/lib/calc";
import { tariffLabel } from "@/lib/describe";
import type { T } from "@/lib/i18n";
import { ANGLES, BASE_VARS, type ProfileSystem, profileSystemSchema, rulesOf, systemParts } from "@/lib/systems";

// Types d'ouvrage où une gamme se propose : ceux qu'on débite par formules (cadres et vantaux) ; volets, garde-corps et murs-rideaux gardent leurs calculs.
export const SYSTEM_TYPES = ["fenetre.coulissant", "fenetre.ouvrant", "fenetre.oscillo", "fenetre.soufflet", "fenetre.fixe", "porte.coulissant", "porte.ouvrant", "cloison.fixe"] as const;

type Issues = Record<string, string>;
const issuesOf = (s: ProfileSystem): Issues => {
  const r = profileSystemSchema.safeParse(s);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
};

const cell = "input !min-h-9 !px-2 !py-1 text-sm";
function Cell({ value, onChange, label, error, mono, width = "min-w-24" }: { value: string; onChange: (v: string) => void; label: string; error?: string; mono?: boolean; width?: string }) {
  return (
    <span className={`block ${width}`}>
      <input aria-label={label} aria-invalid={!!error} title={error} className={`${cell} w-full ${mono ? "font-mono" : ""} ${error ? "!border-danger" : ""}`} value={value} onChange={(e) => onChange(e.target.value)} />
      {error && <span className="mt-0.5 block text-[11px] text-danger">{error}</span>}
    </span>
  );
}

// Tableau de lignes modifiables (variables, profilés, coupes…) : une ligne par élément, un bouton pour en ajouter ou en retirer.
function Rows<R>({ title, hint, rows, head, render, onChange, onTouch, blank, max, t }: { title: string; hint: string; rows: R[]; head: string[]; render: (r: R, i: number, set: (p: Partial<R>) => void) => React.ReactNode; onChange: (rows: R[]) => void; onTouch: (i: number) => void; blank: () => R; max: number; t: T }) {
  return (
    <section className="space-y-2">
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted">
            <tr>{head.map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}<th className="w-10" /></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line [&>td]:align-top">
                {render(r, i, (p) => { onTouch(i); onChange(rows.map((x, j) => (j === i ? { ...x, ...p } : x))); })}
                <td className="px-1 py-1"><button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={t("common.delete")} className="grid size-9 place-items-center rounded-full text-danger hover:bg-danger/10"><Trash2 size={15} aria-hidden /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn-secondary !min-h-9" disabled={rows.length >= max} onClick={() => onChange([...rows, blank()])}><Plus size={15} aria-hidden />{t("sys.addRow")}</button>
    </section>
  );
}

export default function SystemForm({ initial, onSave, onCancel, onDirty, t }: { initial: ProfileSystem; onSave: (s: ProfileSystem) => void; onCancel: () => void; onDirty?: (dirty: boolean) => void; t: T }) {
  const [s, setS] = useState(initial);
  const [dims, setDims] = useState({ width: 1500, height: 1200, leaves: 2 });
  const set = (p: Partial<ProfileSystem>) => setS((cur) => ({ ...cur, ...p }));
  const changed = JSON.stringify(s) !== JSON.stringify(initial);
  useEffect(() => onDirty?.(changed), [changed, onDirty]);
  useEffect(() => () => onDirty?.(false), [onDirty]); // formulaire fermé (autre onglet) : plus rien en cours
  const issues = useMemo(() => issuesOf(s), [s]);
  const valid = Object.keys(issues).length === 0;
  // une erreur s'affiche une fois la ligne modifiée, ou toutes au clic sur Enregistrer : une ligne neuve n'est pas rouge d'emblée
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const touch = (row: string) => setTouched((cur) => (cur.has(row) ? cur : new Set(cur).add(row)));
  const test = useMemo(() => (valid ? systemParts(rulesOf(s), dims) : null), [valid, s, dims]);
  const err = (path: string) => (showAll || touched.has(path.split(".").slice(0, 2).join(".")) ? issues[path] : undefined);
  const refs = s.profiles.map((p) => p.ref);
  const names = [...BASE_VARS, ...s.vars.map((v) => v.name)].join(", ");

  return (
    // pas de <form> : l'éditeur vit dans le formulaire des réglages de la page
    <div role="group" aria-label={s.name || t("sys.name")} className="card space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">{t("sys.name")}<input className="input" required maxLength={40} placeholder="K56, T55 Max, MGI 50…" value={s.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="space-y-1 text-sm font-medium">{t("cat.supplier")}<input className="input" maxLength={60} value={s.supplier ?? ""} onChange={(e) => set({ supplier: e.target.value || undefined })} /></label>
      </div>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-semibold">{t("sys.applies")}</legend>
        <div className="flex flex-wrap gap-1.5">
          {SYSTEM_TYPES.map((k) => (
            <button key={k} type="button" aria-pressed={s.applies.includes(k)} onClick={() => set({ applies: s.applies.includes(k) ? s.applies.filter((x) => x !== k) : [...s.applies, k] })} className="min-h-9 rounded-full border border-line px-3 text-sm font-medium aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">{tariffLabel(k, t)}</button>
          ))}
        </div>
      </fieldset>

      <Rows title={t("sys.profiles")} hint={t("sys.profilesHint")} rows={s.profiles} max={40} t={t} head={[t("sys.ref"), t("sys.barLen"), t("sys.barPrice")]} blank={() => ({ ref: "", offers: [{ length: 6000, price: 0 }] })} onChange={(profiles) => set({ profiles })} onTouch={(i) => touch(`profiles.${i}`)}
        render={(p, i, up) => (
          <>
            <td className="px-1 py-1"><Cell label={t("sys.ref")} value={p.ref} onChange={(ref) => up({ ref })} error={err(`profiles.${i}.ref`)} width="min-w-40" /></td>
            <td className="px-1 py-1"><Cell label={t("sys.barLen")} mono value={String(p.offers[0]?.length ?? "")} onChange={(v) => up({ offers: [{ length: Number(v) || 0, price: p.offers[0]?.price ?? 0 }, ...p.offers.slice(1)] })} error={err(`profiles.${i}.offers.0.length`)} /></td>
            <td className="px-1 py-1"><Cell label={t("sys.barPrice")} mono value={String(p.offers[0]?.price ?? "")} onChange={(v) => up({ offers: [{ length: p.offers[0]?.length ?? 6000, price: Number(v) || 0 }, ...p.offers.slice(1)] })} /></td>
          </>
        )} />

      <Rows title={t("sys.vars")} hint={t("sys.varsHint")} rows={s.vars} max={20} t={t} head={[t("sys.varName"), t("sys.formula"), t("sys.value")]} blank={() => ({ name: "", f: "" })} onChange={(vars) => set({ vars })} onTouch={(i) => touch(`vars.${i}`)}
        render={(v, i, up) => (
          <>
            <td className="px-1 py-1"><Cell label={t("sys.varName")} mono value={v.name} onChange={(name) => up({ name })} error={err(`vars.${i}.name`)} width="min-w-20" /></td>
            <td className="px-1 py-1"><Cell label={t("sys.formula")} mono value={v.f} onChange={(f) => up({ f })} error={err(`vars.${i}.f`)} width="min-w-48" /></td>
            <td className="px-2 py-2 font-mono tabular-nums text-muted">{test ? fmt(Math.round(test.vars[v.name] * 100) / 100) : "—"}</td>
          </>
        )} />

      <Rows title={t("sys.cuts")} hint={t("sys.cutsHint").replace("{vars}", names)} rows={s.cuts} max={60} t={t} head={[t("sys.ref"), t("sys.element"), t("sys.len"), t("sys.qty"), t("sys.angle")]} blank={() => ({ ref: refs[0] ?? "", element: "", len: "", qty: "1", angle: "90" as const })} onChange={(cuts) => set({ cuts })} onTouch={(i) => touch(`cuts.${i}`)}
        render={(c, i, up) => (
          <>
            <td className="px-1 py-1">
              <select aria-label={t("sys.ref")} className={`${cell} min-w-32 ${err(`cuts.${i}.ref`) ? "!border-danger" : ""}`} value={c.ref} onChange={(e) => up({ ref: e.target.value })}>
                {[...new Set([c.ref, ...refs])].filter(Boolean).map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </td>
            <td className="px-1 py-1"><Cell label={t("sys.element")} value={c.element} onChange={(element) => up({ element })} error={err(`cuts.${i}.element`)} width="min-w-36" /></td>
            <td className="px-1 py-1"><Cell label={t("sys.len")} mono value={c.len} onChange={(len) => up({ len })} error={err(`cuts.${i}.len`)} width="min-w-36" /></td>
            <td className="px-1 py-1"><Cell label={t("sys.qty")} mono value={c.qty} onChange={(qty) => up({ qty })} error={err(`cuts.${i}.qty`)} width="min-w-20" /></td>
            <td className="px-1 py-1">
              <select aria-label={t("sys.angle")} className={`${cell} min-w-20`} value={c.angle} onChange={(e) => up({ angle: e.target.value as (typeof ANGLES)[number] })}>{ANGLES.map((a) => <option key={a} value={a}>{a}°</option>)}</select>
            </td>
          </>
        )} />

      <Rows title={t("sys.fills")} hint={t("sys.fillsHint")} rows={s.fills} max={20} t={t} head={[t("sys.kind"), t("sys.element"), t("sys.fillW"), t("sys.fillH"), t("sys.qty")]} blank={() => ({ kind: "glass" as const, label: t("sys.glass"), w: "", h: "", qty: "N" })} onChange={(fills) => set({ fills })} onTouch={(i) => touch(`fills.${i}`)}
        render={(f, i, up) => (
          <>
            <td className="px-1 py-1">
              <select aria-label={t("sys.kind")} className={`${cell} min-w-24`} value={f.kind} onChange={(e) => up({ kind: e.target.value as "glass" | "panel" })}><option value="glass">{t("sys.glass")}</option><option value="panel">{t("sys.panel")}</option></select>
            </td>
            <td className="px-1 py-1"><Cell label={t("sys.element")} value={f.label} onChange={(label) => up({ label })} error={err(`fills.${i}.label`)} /></td>
            <td className="px-1 py-1"><Cell label={t("sys.fillW")} mono value={f.w} onChange={(w) => up({ w })} error={err(`fills.${i}.w`)} width="min-w-32" /></td>
            <td className="px-1 py-1"><Cell label={t("sys.fillH")} mono value={f.h} onChange={(h) => up({ h })} error={err(`fills.${i}.h`)} width="min-w-32" /></td>
            <td className="px-1 py-1"><Cell label={t("sys.qty")} mono value={f.qty} onChange={(qty) => up({ qty })} error={err(`fills.${i}.qty`)} width="min-w-20" /></td>
          </>
        )} />

      <Rows title={t("sys.acc")} hint={t("sys.accHint")} rows={s.acc} max={40} t={t} head={[t("sys.element"), t("sys.unit"), t("sys.qty"), t("sys.unitPrice")]} blank={() => ({ name: "", unit: "piece" as const, qty: "1", price: 0 })} onChange={(acc) => set({ acc })} onTouch={(i) => touch(`acc.${i}`)}
        render={(a, i, up) => (
          <>
            <td className="px-1 py-1"><Cell label={t("sys.element")} value={a.name} onChange={(name) => up({ name })} error={err(`acc.${i}.name`)} width="min-w-40" /></td>
            <td className="px-1 py-1">
              <select aria-label={t("sys.unit")} className={`${cell} min-w-20`} value={a.unit} onChange={(e) => up({ unit: e.target.value as "piece" | "ml" })}><option value="piece">{t("sys.piece")}</option><option value="ml">{t("unit.ml")}</option></select>
            </td>
            <td className="px-1 py-1"><Cell label={t("sys.qty")} mono value={a.qty} onChange={(qty) => up({ qty })} error={err(`acc.${i}.qty`)} width="min-w-28" /></td>
            <td className="px-1 py-1"><Cell label={t("sys.unitPrice")} mono value={String(a.price)} onChange={(v) => up({ price: Number(v) || 0 })} /></td>
          </>
        )} />

      {/* essai : les formules appliquées à des cotes réelles, avant tout devis */}
      <section className="space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-3" aria-labelledby="sys-test">
        <h3 id="sys-test" className="flex items-center gap-2 font-semibold"><Calculator size={17} aria-hidden />{t("sys.test")}</h3>
        <div className="flex flex-wrap gap-3">
          {([["width", "L (mm)"], ["height", "H (mm)"], ["leaves", "N"]] as const).map(([k, lab]) => (
            <label key={k} className="space-y-1 text-sm font-medium">{lab}<input type="number" inputMode="numeric" className="input !w-28" value={dims[k]} onChange={(e) => setDims((d) => ({ ...d, [k]: Math.max(k === "leaves" ? 1 : 100, Number(e.target.value) || 0) }))} /></label>
          ))}
        </div>
        {!valid && (showAll || touched.size > 0) && <p role="alert" className="text-sm font-medium text-danger">{t("sys.fix")}</p>}
        {test && (
          <div className="space-y-2 text-sm">
            {test.errors.map((e) => <p key={e} className="font-medium text-danger">{e}</p>)}
            <table className="w-full">
              <thead className="text-left text-xs text-muted"><tr><th>{t("sys.ref")}</th><th>{t("sys.element")}</th><th className="text-right">{t("sys.len")}</th><th className="text-right">{t("sys.qty")}</th><th className="text-right">{t("sys.angle")}</th></tr></thead>
              <tbody>
                {test.pieces.map((p, i) => <tr key={i} className="border-t border-line"><td className="py-1">{p.ref}</td><td>{p.element}</td><td className="text-right font-mono font-semibold">{fmt(p.len)} mm</td><td className="text-right tabular-nums">{p.qty}</td><td className="text-right">{p.angle}°</td></tr>)}
                {[...test.glass.map((g) => ({ ...g, k: t("sys.glass") })), ...test.panels.map((g) => ({ ...g, k: t("sys.panel") }))].map((g, i) => <tr key={`g${i}`} className="border-t border-line"><td className="py-1" colSpan={2}>{g.k}</td><td className="text-right font-mono font-semibold">{fmt(g.w)} × {fmt(g.h)}</td><td className="text-right tabular-nums">{g.qty}</td><td /></tr>)}
                {test.acc.map((a) => <tr key={a.name} className="border-t border-line"><td className="py-1" colSpan={2}>{a.name}</td><td className="text-right font-mono">{fmt(a.qty)} {a.unit === "ml" ? t("unit.ml") : ""}</td><td /><td /></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>{t("dlg.cancel")}</button>
        <button type="button" className="btn-primary" onClick={() => (valid ? onSave(s) : setShowAll(true))}>{t("common.save")}</button>
      </div>
    </div>
  );
}
