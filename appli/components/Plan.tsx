"use client";
import { Crown } from "lucide-react";
import { useConfirm } from "@/components/ConfirmDialog";
import { useI18n } from "@/lib/i18n";
import { quotesLeft, type Saved, takeQuote, useCount, WEB_UPGRADE } from "../lib/account";

// Lien externe ouvert par le code (dialogue de limite) : même chemin qu'un lien <a target="_blank">, que Capacitor ouvre dans le navigateur.
function openExternal(url: string) {
  const a = Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener" });
  a.click();
}

// Pastille de la barre du haut : devis gratuits restant ce mois-ci, ou « Illimité » ; un appui mène à l'abonnement.
export function PlanChip({ saved }: { saved: Saved }) {
  const { t } = useI18n();
  const left = quotesLeft(saved.account, useCount(), new Date());
  if (left === null) return <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok"><Crown size={13} aria-hidden />{t("app.plan.unlimited")}</span>;
  return (
    <a href={WEB_UPGRADE} target="_blank" rel="noopener" title={t("app.plan.upgrade")} className={`ml-auto whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${left === 0 ? "bg-danger/15 text-danger" : "bg-warn/15 text-warn"}`}>
      {t("app.plan.left").replace("{n}", String(left)).replace("{max}", String(saved.account.freeQuotes))}
    </a>
  );
}

// Avant de créer un devis (nouveau ou copie) : prend une place dans le quota du mois ; limite atteinte, propose l'abonnement.
export function useQuoteGate() {
  const { t } = useI18n();
  const ask = useConfirm();
  return async (freeQuotes: number) => {
    if (takeQuote()) return true;
    if (await ask({ title: t("app.plan.limitTitle"), message: t("app.plan.limitText").replace("{max}", String(freeQuotes)), confirmLabel: t("app.plan.upgrade") })) openExternal(WEB_UPGRADE);
    return false;
  };
}
