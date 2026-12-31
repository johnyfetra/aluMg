"use client";
import { Building2, LifeBuoy, LogIn, LogOut, Menu, MessageCircle, Settings2, Truck, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useConfirm } from "@/components/ConfirmDialog";
import { useI18n } from "@/lib/i18n";
import { SUPPORT_PHONE_DISPLAY, supportUrl } from "@/lib/support";
import { logout, useAccount } from "../lib/account";
import { href } from "../lib/route";

// Menu de la barre du haut : le compte, le profil de l'entreprise (entête des devis), la configuration et la déconnexion.
// Client : son compte, l'aide et la déconnexion seulement.
export default function AppMenu({ client = false }: { client?: boolean }) {
  const { t } = useI18n();
  const saved = useAccount();
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("hashchange", close); // retour arrière d'Android : le menu se referme aussi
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
          <nav onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)} className="absolute right-2 top-[calc(env(safe-area-inset-top)+0.5rem)] w-[min(20rem,calc(100%-1rem))] space-y-1 rounded-2xl border border-line bg-surface p-2 shadow-xl">
            <div className="flex items-center gap-3 px-3 py-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><UserRound size={18} aria-hidden /></span>
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{saved ? saved.account.name : t("app.menu.guest")}</p>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("viewer.close")} className="grid size-8 place-items-center rounded-full text-muted"><X size={18} aria-hidden /></button>
            </div>
            {client ? (
              <a href={href("compte")} className={item}><UserRound size={19} aria-hidden className="text-muted" />{t("nav.account")}</a>
            ) : (
              <>
                <a href={href("profil")} className={item}><Building2 size={19} aria-hidden className="text-muted" />{t("app.menu.profile")}</a>
                <a href={href("fournisseurs")} className={item}><Truck size={19} aria-hidden className="text-muted" />{t("app.tab.suppliers")}</a>
                <a href={href("reglages")} className={item}><Settings2 size={19} aria-hidden className="text-muted" />{t("app.menu.config")}</a>
              </>
            )}
            <div className="my-1 h-px bg-line" />
            {/* support à un toucher : WhatsApp direct ; message à l'équipe et Messenger dans Configuration › Application */}
            <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener" className={item}>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#25D366] text-white"><MessageCircle size={15} aria-hidden /></span>
              <span className="min-w-0"><span className="block">{t("support.contact")}</span><span className="block text-xs text-muted">{t("support.via")} · {SUPPORT_PHONE_DISPLAY}</span></span>
            </a>
            {!client && <a href={href("reglages", { tab: "app" })} className={item}><LifeBuoy size={19} aria-hidden className="text-muted" />{t("app.menu.help")}</a>}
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
