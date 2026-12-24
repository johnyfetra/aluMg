"use client";
import { Building2, LogIn, LogOut, Menu, Settings2, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useConfirm } from "@/components/ConfirmDialog";
import { useI18n } from "@/lib/i18n";
import { logout, useAccount } from "../lib/account";
import { href } from "../lib/route";

// Menu de la barre du haut : le compte, le profil de l'entreprise (entête des devis), la configuration et la déconnexion.
export default function AppMenu() {
  const { t } = useI18n();
  const saved = useAccount();
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("hashchange", close); // un lien du menu change d'écran : le menu se referme
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("hashchange", close);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const item = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium active:bg-surface-2";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t("app.menu.open")} aria-expanded={open} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2/70">
        <Menu size={18} aria-hidden />
      </button>
      {/* dans <body> : la barre du haut (verre, backdrop-filter) enfermerait un panneau « fixed » */}
      {open && createPortal(
        <div className="fixed inset-0 z-50 print:hidden" role="dialog" aria-modal="true" aria-label={t("app.menu.title")}>
          <button type="button" aria-label={t("viewer.close")} className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <nav className="absolute right-2 top-[calc(env(safe-area-inset-top)+0.5rem)] w-[min(20rem,calc(100%-1rem))] space-y-1 rounded-2xl border border-line bg-surface p-2 shadow-xl">
            <div className="flex items-center gap-3 px-3 py-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><UserRound size={18} aria-hidden /></span>
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{saved ? saved.account.name : t("app.menu.guest")}</p>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("viewer.close")} className="grid size-8 place-items-center rounded-full text-muted"><X size={18} aria-hidden /></button>
            </div>
            <a href={href("profil")} className={item}><Building2 size={19} aria-hidden className="text-muted" />{t("app.menu.profile")}</a>
            <a href={href("reglages")} className={item}><Settings2 size={19} aria-hidden className="text-muted" />{t("app.menu.config")}</a>
            <div className="my-1 h-px bg-line" />
            {saved ? (
              <button
                type="button"
                className={`${item} text-danger`}
                onClick={async () => {
                  setOpen(false);
                  if (await ask({ message: t("app.account.logoutConfirm"), confirmLabel: t("app.account.logout"), tone: "danger" })) logout();
                }}
              >
                <LogOut size={19} aria-hidden />
                {t("app.account.logout")}
              </button>
            ) : (
              <a href={href("connexion")} className={item}><LogIn size={19} aria-hidden className="text-muted" />{t("app.login.submit")}</a>
            )}
          </nav>
        </div>,
        document.body,
      )}
    </>
  );
}
