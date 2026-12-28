"use client";
import { useState } from "react";
import { CW_MIN, cwGrid, cwRef, setSize } from "@/lib/calc";
import type { T } from "@/lib/i18n";
import { CW_SYSTEMS, type Line } from "@/lib/model";
import { Choice } from "@/components/ui";

const CHIP = "min-h-8 rounded-full border border-line px-3 text-xs font-medium hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary";

// Cote d'une trame : saisie libre, appliquée à la sortie du champ (une valeur en cours de frappe, « 1 » pour 1200, serait refusée).
function SizeInput({ label, value, onCommit, disabled }: { label: string; value: number; onCommit: (v: number) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) onCommit(Number(draft)); // cote refusée : le champ revient à la valeur en place
    setDraft(null);
  };
  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      disabled={disabled}
      className="input !min-h-9 !w-full !px-1.5 !py-0 text-center text-xs tabular-nums disabled:opacity-60"
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
    />
  );
}

// Mur-rideau : système (VEC ou capot) puis la grille des trames, repérée comme un tableur : colonnes A, B, C… (largeur en tête),
// rangs 1, 2, 3… depuis le haut (hauteur en tête de rang). Chaque case se touche pour devenir un soufflet ; la grille défile seule sur un petit écran.
export default function CurtainWallFields({ l, id, t, onChange }: { l: Line; id: string; t: T; onChange: (p: Partial<Line>) => void }) {
  const g = cwGrid(l);
  const vents = new Set(l.cwVents ?? []);
  const nc = g.cols.length;
  const edit = (key: "cwColW" | "cwRowH", sizes: number[], i: number) => (v: number) => {
    const next = setSize(sizes, i, v);
    if (next) onChange({ [key]: next });
  };
  const head = "grid place-items-center text-[11px] font-semibold text-muted";
  return (
    <div className="space-y-4">
      <Choice dense name={`${id}-cws`} legend={t("editor.cwSystem")} value={g.system} options={CW_SYSTEMS.map((x) => ({ value: x, label: t(`cw.${x}`) }))} onChange={(cwSystem) => onChange({ cwSystem })} />
      <fieldset className="min-w-0 space-y-1.5">
        <legend className="text-sm font-semibold text-label field-label">{t("editor.cwGrid")}</legend>
        <p className="text-xs text-muted">{t("editor.cwGridHint").replace("{min}", String(CW_MIN))}</p>
        <div className="overflow-x-auto overscroll-x-contain pb-1">
          <div role="grid" aria-label={t("editor.cwGrid")} className="grid w-max gap-1" style={{ gridTemplateColumns: `1.5rem 4.25rem repeat(${nc}, 4.25rem)` }}>
            {/* rang des lettres, puis rang des largeurs */}
            <span />
            <span />
            {g.cols.map((_, c) => <span key={`L${c}`} className={head}>{String.fromCharCode(65 + c)}</span>)}
            <span />
            <span className={`${head} text-[10px] font-normal`}>{t("editor.cwWH")}</span>
            {g.cols.map((w, c) => <SizeInput key={`W${c}-${w}`} label={`${t("editor.cwUnitW")} ${String.fromCharCode(65 + c)}`} value={w} onCommit={edit("cwColW", g.cols, c)} disabled={nc < 2} />)}
            {g.rows.map((h, r) => [
              <span key={`N${r}`} className={head}>{r + 1}</span>,
              <SizeInput key={`H${r}-${h}`} label={`${t("editor.cwUnitH")} ${r + 1}`} value={h} onCommit={edit("cwRowH", g.rows, r)} disabled={g.rows.length < 2} />,
              ...g.cols.map((w, c) => {
                const k = r * nc + c;
                const ref = cwRef(k, nc);
                return (
                  <button
                    key={ref}
                    type="button"
                    aria-pressed={vents.has(k)}
                    aria-label={`${ref} : ${w} × ${h} mm${vents.has(k) ? `, ${t("cw.vent")}` : ""}`}
                    onClick={() => onChange({ cwVents: vents.has(k) ? [...vents].filter((x) => x !== k) : [...vents, k] })}
                    className="grid min-h-9 place-items-center rounded border border-line bg-sky-100/60 text-xs font-semibold tabular-nums text-ink hover:bg-sky-200/70 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary dark:bg-sky-900/30"
                  >
                    {vents.has(k) ? `▲ ${ref}` : ref}
                  </button>
                );
              }),
            ])}
          </div>
        </div>
        {(l.cwColW || l.cwRowH) && <button type="button" className={CHIP} onClick={() => onChange({ cwColW: undefined, cwRowH: undefined })}>{t("editor.cwEqual")}</button>}
      </fieldset>
    </div>
  );
}
