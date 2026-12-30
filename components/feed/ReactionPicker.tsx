"use client";
import { Plus, ThumbsUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { REACTIONS, reactionEmoji, type Reaction } from "@/lib/feed-model";
import type { T } from "@/lib/i18n";
import ReactionBadge from "./ReactionBadge";

const MORE = ["🎉", "🙏", "👌", "✅", "🏠", "🪟", "🚪", "🛠️", "📐", "💰", "⏱️", "⭐", "😂", "🤔", "😢", "😡", "👀", "💯", "🙌", "🤩", "😎", "🥳", "❤️", "💙"];
const FAVORITES = 6;
const USE_KEY = "alumg.reactions.use";

// Réactions les plus utilisées par ce compte sur cet appareil (simple confort : rien d'important n'en dépend).
const readUse = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(USE_KEY) ?? "{}"); } catch { return {}; } };
const noteUse = (k: string) => { try { const u = readUse(); u[k] = (u[k] ?? 0) + 1; localStorage.setItem(USE_KEY, JSON.stringify(u)); } catch {} };
export const favorites = (use: Record<string, number>): string[] => {
  const known = REACTIONS.map((r) => r.key as string);
  const all = [...known, ...Object.keys(use).filter((k) => !known.includes(k))];
  return all.map((k, i) => ({ k, n: use[k] ?? 0, i })).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, FAVORITES).map((x) => x.k);
};
const label = (k: string, t: T) => (REACTIONS.some((r) => r.key === k) ? t(`feed.react.${k as (typeof REACTIONS)[number]["key"]}`) : k);

// Survol, appui long ou flèche haut : le choix s'ouvre ; un clic simple met ou retire ma réaction favorite.
export default function ReactionPicker({ counts, mine, onReact, disabled, t }: { counts: Record<string, number>; mine: Reaction | null; onReact: (k: Reaction | null) => void; disabled?: boolean; t: T }) {
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [favs, setFavs] = useState<string[]>(() => favorites({}));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const longPress = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const show = () => { setFavs(favorites(readUse())); setOpen(true); };
  const close = () => { setOpen(false); setMore(false); };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const shut = () => { setOpen(false); setMore(false); };
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && shut();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && shut();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const later = (fn: () => void, ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(fn, ms); };
  const pick = (k: string) => { noteUse(k); onReact(k === mine ? null : k); close(); };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
  const shown = mine ? [mine, ...top.filter((k) => k !== mine)].slice(0, 3) : top;
  const choice = (k: string) => (
    <button key={k} type="button" onClick={() => pick(k)} aria-label={label(k, t)} aria-pressed={mine === k} title={label(k, t)} className="grid size-10 place-items-center rounded-full text-2xl transition-transform hover:-translate-y-1 hover:scale-125 aria-pressed:bg-primary/15">
      <span aria-hidden>{reactionEmoji(k)}</span>
    </button>
  );

  return (
    <div ref={box} className="relative" onPointerEnter={(e) => e.pointerType === "mouse" && !disabled && later(show, 350)} onPointerLeave={(e) => e.pointerType === "mouse" && later(close, 400)}>
      <button
        type="button"
        disabled={disabled}
        aria-label={mine ? `${t("feed.react.mine")} : ${label(mine, t)}` : t("feed.react")}
        aria-haspopup="true"
        aria-expanded={open}
        onPointerDown={(e) => { if (e.pointerType !== "mouse") { longPress.current = false; later(() => { longPress.current = true; show(); }, 450); } }}
        onPointerUp={() => clearTimeout(timer.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (longPress.current) { longPress.current = false; return; } pick(mine ?? favs[0]); }}
        onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); show(); } }}
        className={`flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums hover:bg-surface-2 disabled:opacity-50 ${mine ? "text-primary" : "text-muted"}`}
      >
        {shown.length ? <span aria-hidden className="flex -space-x-1">{shown.map((k) => <ReactionBadge key={k} k={k} />)}</span> : <ThumbsUp size={20} aria-hidden />}
        {total > 0 && <span>{total}</span>}
      </button>
      {open && (
        <div role="group" aria-label={t("feed.react")} onPointerEnter={() => clearTimeout(timer.current)} className="absolute bottom-full left-0 z-20 mb-2 w-max max-w-[calc(100vw-2rem)] rounded-3xl border border-line bg-surface p-1.5 shadow-overlay">
          <div className="flex items-center">
            {favs.map(choice)}
            <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} aria-label={t("feed.react.more")} title={t("feed.react.more")} className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2"><Plus size={20} aria-hidden /></button>
          </div>
          {more && (
            <div className="mt-1 grid max-w-[19rem] grid-cols-7 gap-0.5 border-t border-line pt-1">
              {[...REACTIONS.map((r) => r.key as string).filter((k) => !favs.includes(k)), ...MORE.filter((k) => !favs.includes(k))].map(choice)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
