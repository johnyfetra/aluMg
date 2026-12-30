import { Heart, ThumbsUp } from "lucide-react";
import { reactionEmoji } from "@/lib/feed-model";

// Pastille d'une réaction : disposition des réseaux sociaux, dessin des réactions Apple (couleurs système iOS en dégradé, symbole blanc) ;
// les autres réactions gardent l'emoji natif (dessin Apple sur Mac et iPhone).
const TONE: Record<string, string> = {
  useful: "bg-[linear-gradient(180deg,#5ac8fa_0%,#007aff_100%)]",
  love: "bg-[linear-gradient(180deg,#ff6482_0%,#ff2d55_100%)]",
};
export default function ReactionBadge({ k, size = 18 }: { k: string; size?: number }) {
  const ring = "grid shrink-0 place-items-center rounded-full ring-2 ring-surface shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]";
  const icon = Math.round(size * 0.56);
  const Icon = k === "useful" ? ThumbsUp : k === "love" ? Heart : null;
  if (Icon) return <span aria-hidden className={`${ring} ${TONE[k]} text-white`} style={{ width: size, height: size }}><Icon size={icon} fill="currentColor" strokeWidth={0} /></span>;
  return <span aria-hidden className={`${ring} bg-surface-2 leading-none`} style={{ width: size, height: size, fontSize: size * 0.72 }}>{reactionEmoji(k)}</span>;
}
