"use client";
import { Loader2, Smartphone } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { ApiError, request } from "@/lib/client";
import { mobileOs } from "@/lib/appVersion";
import { useI18n } from "@/lib/i18n";

// Fin de l'inscription (ou de la connexion) ouverte depuis l'application AluMg Devis (?c= : empreinte du secret de l'app, voir lib/app-handoff.ts).
// Un code à usage unique rouvre l'app par mg.alumg.devis://connexion ; sous Android, le lien intent:// ouvre la page de téléchargement si l'app manque.
export default function AppReturn() {
  const { t } = useI18n();
  const challenge = useSearchParams().get("c") ?? "";
  const [link, setLink] = useState("");
  const valid = /^[\w-]{43}$/.test(challenge);
  const [failed, setError] = useState<"" | "app.return.bad" | "app.login.err.not_menuisier">("");
  const error = valid ? failed : "app.return.bad";

  useEffect(() => {
    if (!valid) return;
    request<{ code: string }>("POST", "/api/app/handoff", { challenge })
      .then(({ code }) => {
        const path = `connexion?code=${code}`;
        const android = mobileOs(navigator.userAgent) === "android";
        const url = android ? `intent://${path}#Intent;scheme=mg.alumg.devis;package=mg.alumg.devis;S.browser_fallback_url=${encodeURIComponent(`${location.origin}/telecharger`)};end` : `mg.alumg.devis://${path}`;
        setLink(url);
        location.href = url; // le navigateur peut exiger un toucher : le bouton reste affiché
      })
      .catch((err) => setError(err instanceof ApiError && err.code === "not_menuisier" ? "app.login.err.not_menuisier" : "app.return.bad"));
  }, [challenge, valid]);

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-5 px-5 text-center">
      <LogoMark size={44} />
      <h1 className="text-2xl font-bold">{t("app.return.title")}</h1>
      {error ? (
        <p role="alert" className="font-medium text-danger">{t(error)}</p>
      ) : link ? (
        <>
          <p className="leading-7 text-muted">{t("app.return.text")}</p>
          <a href={link} className="btn-primary !min-h-12 w-full">
            <Smartphone size={18} aria-hidden />
            {t("app.return.open")}
          </a>
          <p className="text-sm text-muted">
            {t("app.return.notInstalled")} <Link href="/telecharger" className="font-semibold text-primary">/telecharger</Link>
          </p>
        </>
      ) : (
        <p className="flex items-center gap-2 text-muted"><Loader2 size={16} aria-hidden className="animate-spin" />{t("app.return.loading")}</p>
      )}
    </div>
  );
}
