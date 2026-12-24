"use client";
import { ExternalLink, LogIn } from "lucide-react";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { Field } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import type { Settings } from "@/lib/model";
import { fillCompany, login, signupUrl, tryWithoutAccount, useGuest } from "../lib/account";
import { go, useRoute } from "../lib/route";
import { useSettings } from "../lib/store";
import { SUPPORT_PHONE_DISPLAY, supportUrl } from "@/lib/support";

const ERRORS = ["invalid_credentials", "not_menuisier", "suspended", "rate_limited", "offline", "invalid_code"] as const;

// Connexion au compte AluMg menuisier, demandée une seule fois au premier lancement (il faut internet) ; ensuite tout marche hors ligne.
// Elle rattache aussi l'abonnement payé sur le site. Les devis du téléphone sont gardés.
// Pas encore de compte : l'inscription s'ouvre sur le site, qui rouvre ensuite l'app déjà connectée (lien mg.alumg.devis://, voir lib/account.ts).
export default function Login({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const { save } = useSettings();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const err = useRoute().params.get("err"); // échec du lien de retour du site (AppShell)
  const [error, setError] = useState(err ? t(`app.login.err.${ERRORS.find((x) => x === err) ?? "offline"}`) : "");
  const [signup, setSignup] = useState("");
  useEffect(() => void signupUrl().then(setSignup), []);
  const [busy, setBusy] = useState(false);
  const first = !useGuest(); // premier lancement ; ouvert depuis les réglages en mode sans compte, le choix est déjà fait

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { account } = await login(identifier.trim(), password);
      try {
        save(fillCompany(settings, account)); // entête des devis préremplie avec le compte
      } catch {} // stockage plein : la connexion reste valable, l'entête se remplit à la main
      go("list");
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(t(`app.login.err.${ERRORS.find((x) => x === code) ?? "offline"}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 py-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <LogoMark size={44} />
        <h1 className="text-2xl font-bold">{t("app.login.title")}</h1>
        <p className="leading-7 text-muted">{t("app.login.text")}</p>
      </div>
      <form onSubmit={submit} className="card space-y-4">
        <Field htmlFor="app-id" label={t("auth.identifier")}>
          <input id="app-id" className="input" autoComplete="username" inputMode="email" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
        </Field>
        <Field htmlFor="app-pw" label={t("auth.password")}>
          <input id="app-pw" type="password" className="input" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
        <button type="submit" className="btn-primary !min-h-12 w-full" disabled={busy}>
          <LogIn size={18} aria-hidden />
          {busy ? t("common.loading") : t("app.login.submit")}
        </button>
      </form>
      {/* essai immédiat, sans internet ni inscription : un calcul faux ou une connexion forcée font désinstaller (étude des avis d'applis de menuiserie) */}
      {first && (
        <button type="button" onClick={() => { tryWithoutAccount(); go("list"); }} className="btn-secondary !min-h-12 w-full">
          {t("app.login.guest")}
        </button>
      )}
      {/* sous le formulaire, deux liens discrets : l'inscription (sur le site) et l'aide (WhatsApp) ; Messenger reste dans les réglages */}
      <div className="flex flex-col items-center gap-3 text-sm">
        <a href={signup || undefined} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-semibold text-primary">
          {t("app.login.signup")}
          <ExternalLink size={14} aria-hidden />
        </a>
        <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener" className="text-muted">{t("support.contact")} · {SUPPORT_PHONE_DISPLAY}</a>
      </div>
    </div>
  );
}
