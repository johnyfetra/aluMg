"use client";
import { ExternalLink, LogIn } from "lucide-react";
import { useState } from "react";
import { LogoMark } from "@/components/Logo";
import { Field } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import type { Settings } from "@/lib/model";
import { fillCompany, login, WEB_SIGNUP } from "../lib/account";
import { useSettings } from "../lib/store";
import { SUPPORT_PHONE_DISPLAY, supportUrl } from "@/lib/support";

const ERRORS = ["invalid_credentials", "not_menuisier", "suspended", "rate_limited", "offline"] as const;

// Première ouverture : connexion au compte AluMg (une seule fois, il faut internet). Les devis déjà faits dans le téléphone sont gardés.
// Pas encore de compte : l'inscription s'ouvre sur le site, puis le menuisier revient se connecter ici.
export default function Login({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const { save } = useSettings();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { account } = await login(identifier.trim(), password);
      try {
        save(fillCompany(settings, account)); // entête des devis préremplie avec le compte
      } catch {} // stockage plein : la connexion reste valable, l'entête se remplit à la main
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(t(`app.login.err.${ERRORS.find((x) => x === code) ?? "offline"}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-10">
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
      {/* sous le formulaire, deux liens discrets : l'inscription (sur le site) et l'aide (WhatsApp) ; Messenger reste dans les réglages */}
      <div className="flex flex-col items-center gap-3 text-sm">
        <a href={WEB_SIGNUP} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-semibold text-primary">
          {t("app.login.signup")}
          <ExternalLink size={14} aria-hidden />
        </a>
        <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener" className="text-muted">{t("support.contact")} · {SUPPORT_PHONE_DISPLAY}</a>
      </div>
    </main>
  );
}
