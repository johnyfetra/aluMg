"use client";
import { CheckCircle2, Download, RefreshCw, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Switch } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { WEB_HOME } from "../lib/account";
import { autoUpdateOn, BUNDLE, canUpdate, findUpdate, installNow, nativeVersion, setAutoUpdate, type Found } from "../lib/update";

// Réglages > Application : version installée, recherche manuelle (vérifie, télécharge, propose de redémarrer) et choix de l'installation automatique.
export default function UpdatePanel() {
  const { t } = useI18n();
  const [auto, setAuto] = useState(autoUpdateOn);
  const [native, setNative] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "offline" | Found>("idle");
  useEffect(() => {
    nativeVersion().then(setNative, () => {});
  }, []);
  if (!canUpdate()) return null; // navigateur (développement) : rien à mettre à jour
  const check = () => {
    setState("busy");
    findUpdate().then(setState, () => setState("offline"));
  };
  const status =
    state === "busy" ? t("app.upd.checking")
    : state === "offline" ? t("app.upd.offline")
    : state === "idle" ? ""
    : state.kind === "latest" ? t("app.upd.latest")
    : state.kind === "native" ? t("app.upd.native")
    : t("app.upd.ready");
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t("app.upd.title")}</h2>
        <p className="text-xs text-muted tabular-nums">{t("app.upd.version").replace("{v}", native || "-")} · {BUNDLE}</p>
      </div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium">{t("app.upd.auto")}</p>
          <p className="text-xs text-muted">{t("app.upd.autoHint")}</p>
        </div>
        <Switch checked={auto} label={t("app.upd.auto")} onChange={(v) => (setAutoUpdate(v), setAuto(v))} />
      </div>
      {typeof state === "object" && state.kind === "ready" ? (
        <button type="button" className="btn-primary w-full" onClick={() => installNow(state.id)}>
          <RotateCw size={16} aria-hidden />
          {t("app.upd.restart")}
        </button>
      ) : typeof state === "object" && state.kind === "native" ? (
        <a href={`${WEB_HOME}/downloads/AluMg-Devis.apk`} className="btn-primary w-full">
          <Download size={16} aria-hidden />
          {t("app.update.download")}
        </a>
      ) : (
        <button type="button" className="btn-secondary w-full" onClick={check} disabled={state === "busy"}>
          <RefreshCw size={16} aria-hidden className={state === "busy" ? "animate-spin" : ""} />
          {t("app.upd.check")}
        </button>
      )}
      {status && (
        <p role="status" className="flex items-center gap-1.5 text-sm text-muted">
          {typeof state === "object" && state.kind !== "native" && <CheckCircle2 size={15} aria-hidden className="text-ok" />}
          {status}
        </p>
      )}
    </section>
  );
}
