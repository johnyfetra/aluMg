"use client";
import { Crown } from "lucide-react";
import { useEffect } from "react";
import { useConfirm } from "@/components/ConfirmDialog";
import { DATE_LOCALE, useI18n } from "@/lib/i18n";
import { isClient, unlimited, useAccount, WEB_UPGRADE } from "../lib/account";
import { go } from "../lib/route";
import { type Licence, licenceState, markWarned, useLicenceCache } from "../lib/licence";

// Lien externe ouvert par le code (dialogues) : même chemin qu'un lien <a target="_blank">, que Capacitor ouvre dans le navigateur.
function openExternal(url: string) {
  const a = Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener" });
  a.click();
}

// Formule du moment : abonnement en cours (illimité), sinon l'état de la licence (gratuit, essai, essai fini).
export function usePlan(): Licence | { state: "paid" } {
  const saved = useAccount();
  const cache = useLicenceCache();
  const now = new Date();
  if (saved && unlimited(saved.account, now)) return { state: "paid" };
  return licenceState(cache, now.getTime());
}

// Pastille de la barre du haut : rien en gratuit, jours d'essai restants, essai fini ou « Illimité ». Un appui mène à l'abonnement.
export function PlanChip() {
  const { t } = useI18n();
  const plan = usePlan();
  if (plan.state === "free") return <span className="ml-auto" />;
  if (plan.state === "paid") return <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok"><Crown size={13} aria-hidden />{t("app.plan.unlimited")}</span>;
  return (
    <a href={WEB_UPGRADE} target="_blank" rel="noopener" title={t("app.plan.upgrade")} className={`ml-auto whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${plan.state === "expired" ? "bg-danger/15 text-danger" : "bg-warn/15 text-warn"}`}>
      {plan.state === "expired" ? t("app.plan.activate") : t("app.plan.trialLeft").replace("{n}", String(plan.left))}
    </a>
  );
}

// Premier contrôle qui trouve la licence activée : prévient une fois que l'essai gratuit dure un mois, puis que l'activation se fait sur le site.
export function useTrialNotice() {
  const { t, locale } = useI18n();
  const ask = useConfirm();
  const cache = useLicenceCache();
  const plan = usePlan();
  const client = isClient(useAccount()); // l'abonnement ne concerne que le menuisier
  const show = !client && !!cache?.enforced && !cache.warned && plan.state !== "paid";
  useEffect(() => {
    if (!show) return;
    markWarned();
    const end = plan.state === "trial" ? new Date(plan.endsAt).toLocaleDateString(DATE_LOCALE[locale], { dateStyle: "long" }) : "";
    void ask({
      title: t("app.trial.title"),
      message: (plan.state === "trial" ? t("app.trial.text") : t("app.trial.ended")).replace("{days}", String(cache?.days ?? 30)).replace("{date}", end),
      confirmLabel: t("app.plan.activate"),
    }).then((ok) => ok && openExternal(WEB_UPGRADE));
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
}

// Avant de créer un devis (nouveau ou copie) : refusé seulement quand la licence est activée, l'essai fini et sans abonnement.
export function useQuoteGate() {
  const { t } = useI18n();
  const ask = useConfirm();
  const plan = usePlan();
  const saved = useAccount();
  return async () => {
    if (plan.state !== "expired") return true;
    // sans compte : connexion dans l'app d'abord, c'est elle qui rattache l'abonnement payé sur le site
    if (await ask({ title: t("app.plan.limitTitle"), message: t("app.plan.limitText"), confirmLabel: t("app.plan.activate") })) {
      if (saved) openExternal(WEB_UPGRADE);
      else go("connexion");
    }
    return false;
  };
}
