import { Check, CheckCheck } from "lucide-react";
import type { Receipt } from "@/lib/chat";
import type { T } from "@/lib/i18n";

// Accusés d'un message envoyé : une coche (envoyé), deux (reçu), deux en couleur (lu).
export function Ticks({ receipt, t, onPrimary = true }: { receipt: Receipt; t: T; onPrimary?: boolean }) {
  const Icon = receipt === "sent" ? Check : CheckCheck;
  const tone = receipt === "read" ? (onPrimary ? "text-primary" : "text-primary") : onPrimary ? "text-on-mine/60" : "text-muted";
  return (
    <span className={`inline-flex items-center ${tone}`} title={t(`msg.receipt.${receipt}`)}>
      <Icon size={14} aria-hidden strokeWidth={2.4} />
      <span className="sr-only">{t(`msg.receipt.${receipt}`)}</span>
    </span>
  );
}
