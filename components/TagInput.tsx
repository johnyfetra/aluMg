"use client";
import { MapPin, Plus, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Champ à badges : chaque valeur est un badge dans le champ, la saisie filtre les suggestions et Entrée (ou la virgule) ajoute
// la suggestion en surbrillance, ou le texte tapé s'il n'y en a pas (valeur libre : un quartier, une ville). Retour arrière retire le dernier badge.
// `quick` : choix fréquents affichés en badges sous le champ, ajoutés d'un clic.
// `all` : valeur qui couvre toutes les autres (« Madagascar ») : choisie, elle les remplace et le champ n'en propose plus.
export default function TagInput({ id, value, onChange, suggestions, quick = [], quickLabel, all, allNote, max = 10, placeholder, "aria-describedby": describedBy }: {
  id: string; value: string[]; onChange: (v: string[]) => void; suggestions: readonly string[]; quick?: readonly { value: string; label: string }[]; quickLabel?: string; all?: string; allNote?: string; max?: number; placeholder?: string; "aria-describedby"?: string;
}) {
  const { t } = useI18n();
  const uid = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const covered = !!all && value.some((v) => fold(v) === fold(all));
  const full = value.length >= max || covered;
  const shown = useMemo(() => {
    const q = fold(text.trim());
    return suggestions.filter((s) => !value.some((v) => fold(v) === fold(s)) && (!q || fold(s).includes(q)));
  }, [suggestions, value, text]);

  const add = (raw: string) => {
    const v = raw.trim().slice(0, 60);
    if (all && fold(v) === fold(all)) onChange([all]);
    else if (v && !full && !value.some((x) => fold(x) === fold(v))) onChange([...value, v]);
    setText("");
    setActive(0);
  };
  const remove = (v: string) => { onChange(value.filter((x) => x !== v)); input.current?.focus(); };

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(shown.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter" || e.key === ",") {
      if (!text.trim() && !(open && shown[active])) return;
      e.preventDefault();
      add(open && shown[active] && (e.key === "Enter" || !text.trim()) ? shown[active] : text);
    } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Tab") { if (text.trim()) add(text); setOpen(false); }
  };

  const list = open && !full && shown.length > 0;
  return (
    <div ref={box} className="relative">
      <div onClick={() => input.current?.focus()} className={`input flex !h-auto min-h-11 cursor-text flex-wrap items-center gap-1.5 !py-1.5 ${open ? "!border-accent ring-[3px] ring-accent/20" : ""}`}>
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-primary/12 py-1 pl-2.5 pr-1 text-xs font-semibold text-primary">
            {v}
            <button type="button" onClick={(e) => { e.stopPropagation(); remove(v); }} aria-label={`${t("common.delete")} ${v}`} className="grid size-5 place-items-center rounded-full hover:bg-primary/20"><X size={12} aria-hidden /></button>
          </span>
        ))}
        <input
          ref={input} id={id} value={text} disabled={full} autoComplete="off" role="combobox" aria-expanded={list} aria-controls={list ? `${uid}-list` : undefined} aria-autocomplete="list" aria-describedby={describedBy}
          aria-activedescendant={list && shown[active] ? `${uid}-${active}` : undefined}
          placeholder={full ? "" : value.length ? t("tags.more") : placeholder} maxLength={60}
          onChange={(e) => { setText(e.target.value.replace(",", "")); setActive(0); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
          className="bare-focus min-w-32 flex-1 bg-transparent py-1 text-base outline-none placeholder:text-muted sm:text-sm"
        />
      </div>
      {list && (
        <ul id={`${uid}-list`} role="listbox" className="select-pop absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-auto rounded-2xl border border-line bg-surface p-1.5 text-sm shadow-[0_18px_48px_rgba(0,0,0,0.25)]">
          {shown.map((s, i) => (
            <li key={s} id={`${uid}-${i}`} role="option" aria-selected={false} data-active={i === active} onPointerEnter={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => add(s)} className="pop-item min-h-10 py-1.5">
              <MapPin size={15} aria-hidden className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate font-medium">{s}</span>
            </li>
          ))}
        </ul>
      )}
      {quick.some((q) => !value.some((v) => fold(v) === fold(q.value))) && !full && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={quickLabel}>
          {quickLabel && <span className="text-xs text-muted">{quickLabel}</span>}
          {quick.filter((q) => !value.some((v) => fold(v) === fold(q.value))).map((q) => (
            <button key={q.value} type="button" onClick={() => add(q.value)} className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-surface px-2.5 text-xs font-medium hover:border-primary hover:text-primary"><Plus size={12} aria-hidden />{q.label}</button>
          ))}
        </div>
      )}
      {covered && allNote && <p className="mt-1.5 text-xs font-medium text-ok">{allNote}</p>}
      <p className="sr-only" aria-live="polite">{value.length} / {max}</p>
    </div>
  );
}
