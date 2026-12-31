"use client";
import { SendHorizontal, Smile } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui";
import type { T } from "@/lib/i18n";

const EMOJIS = ["👍", "🙏", "😊", "😂", "👏", "💪", "🔥", "❤️", "✅", "🤝", "📐", "🪟", "🚪", "🛠️", "💰", "⏱️"];

// Champ de commentaire façon réseau social : photo de qui écrit, bulle « Commenter en tant que … », emojis, envoi par Entrée (Maj + Entrée : nouvelle ligne).
export default function CommentBox({ name, avatar, value, onChange, onSubmit, busy, t }: { name: string; avatar?: string; value: string; onChange: (v: string) => void; onSubmit: () => void; busy: boolean; t: T }) {
  const [emojis, setEmojis] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const can = !busy && value.trim().length > 0;
  const insert = (e: string) => {
    const el = area.current;
    const at = el?.selectionStart ?? value.length;
    onChange(value.slice(0, at) + e + value.slice(el?.selectionEnd ?? at));
    setEmojis(false);
    requestAnimationFrame(() => el?.focus());
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (can) onSubmit(); }} className="flex items-start gap-2">
      <Avatar name={name} src={avatar} size={32} round />
      {/* focus sur toute la bulle (texte, emojis, envoi) : liseré fin et halo léger, comme les champs (.input), pas le contour épais du texte seul */}
      <div className="relative min-w-0 flex-1 rounded-2xl border border-transparent bg-surface-2 px-3 pb-1.5 pt-2 transition-[border-color,box-shadow] focus-within:border-[color-mix(in_srgb,var(--text)_28%,var(--border))] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--text)_6%,transparent)]">
        <textarea
          ref={area}
          rows={1}
          maxLength={1000}
          aria-label={t("feed.commentPh")}
          placeholder={t("feed.commentAs").replace("{name}", name)}
          className="bare-focus block max-h-40 w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted [field-sizing:content]"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (can) onSubmit(); } }}
        />
        <div className="mt-1 flex items-center justify-between">
          <button type="button" onClick={() => setEmojis((v) => !v)} aria-expanded={emojis} aria-label={t("feed.emoji")} title={t("feed.emoji")} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink"><Smile size={18} aria-hidden /></button>
          <button type="submit" disabled={!can} aria-label={t("feed.send")} title={t("feed.send")} className="grid size-8 place-items-center rounded-full text-primary disabled:text-muted/50"><SendHorizontal size={18} aria-hidden /></button>
        </div>
        {emojis && (
          <div role="group" aria-label={t("feed.emoji")} className="absolute bottom-full left-0 z-20 mb-1 grid grid-cols-8 gap-0.5 rounded-2xl border border-line bg-surface p-1.5 shadow-overlay">
            {EMOJIS.map((e) => <button key={e} type="button" onClick={() => insert(e)} className="grid size-9 place-items-center rounded-full text-xl hover:bg-surface-2">{e}</button>)}
          </div>
        )}
      </div>
    </form>
  );
}
