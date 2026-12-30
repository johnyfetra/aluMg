"use client";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useConfirm } from "@/components/ConfirmDialog";
import { tariffLabel } from "@/lib/describe";
import type { T } from "@/lib/i18n";
import type { Market } from "@/lib/model";
import { type ProfileSystem, SYSTEM_TEMPLATES } from "@/lib/systems";
import SystemForm from "./SystemForm";

const MAX = 30;

// Gammes du menuisier dans le catalogue : liste, création depuis un modèle, modification dans un formulaire avec essai des formules.
// Une gamme n'entre dans le catalogue que valide : le reste des réglages s'enregistre toujours.
export default function SystemsEditor({ market, onChange, onDraft, t }: { market: Market; onChange: (m: Market) => void; onDraft?: (dirty: boolean) => void; t: T }) {
  const ask = useConfirm();
  const [open, setOpen] = useState<ProfileSystem | null>(null);
  const list = market.systems ?? [];
  const save = (s: ProfileSystem) => {
    onChange({ ...market, systems: list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s] });
    setOpen(null);
    onDraft?.(false);
  };
  const remove = async (s: ProfileSystem) => {
    if (await ask({ message: t("sys.deleteConfirm").replace("{name}", s.name), tone: "danger", confirmLabel: t("common.delete") })) onChange({ ...market, systems: list.filter((x) => x.id !== s.id) });
  };
  const create = (kind: keyof typeof SYSTEM_TEMPLATES) => setOpen(SYSTEM_TEMPLATES[kind](crypto.randomUUID(), ""));

  if (open) return <SystemForm key={open.id} initial={open} onSave={save} onCancel={() => { setOpen(null); onDraft?.(false); }} onDirty={onDraft} t={t} />;
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted">{t("sys.intro")}</p>
      <div className="flex flex-wrap gap-2">
        {(["coulissant", "ouvrant", "vide"] as const).map((k) => (
          <button key={k} type="button" className="btn-secondary !min-h-10" disabled={list.length >= MAX} onClick={() => create(k)}><Plus size={15} aria-hidden />{t(`sys.new.${k}`)}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="card text-center text-sm text-muted">{t("sys.empty")}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.name}{s.supplier && <span className="font-normal text-muted"> · {s.supplier}</span>}</span>
                <span className="block text-xs text-muted">{s.applies.map((k) => tariffLabel(k as Parameters<typeof tariffLabel>[0], t)).join(", ") || t("sys.noType")} · {t("sys.summary").replace("{p}", String(s.profiles.length)).replace("{c}", String(s.cuts.length))}</span>
              </span>
              <button type="button" className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={`${t("common.edit")} ${s.name}`} onClick={() => setOpen(s)}><Pencil size={16} aria-hidden /></button>
              <button type="button" className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={`${t("quotes.duplicate")} ${s.name}`} disabled={list.length >= MAX} onClick={() => setOpen({ ...s, id: crypto.randomUUID(), name: `${s.name} (2)`.slice(0, 40) })}><Copy size={16} aria-hidden /></button>
              <button type="button" className="grid size-10 place-items-center rounded-full text-danger hover:bg-danger/10" aria-label={`${t("common.delete")} ${s.name}`} onClick={() => void remove(s)}><Trash2 size={16} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
