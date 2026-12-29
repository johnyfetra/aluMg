"use client";
import { openFeedback } from "./FeedbackDialog";
import { BookOpen, Check, ChevronDown, CreditCard, LifeBuoy, LogOut, MessageCircle, Moon, Settings, ShieldCheck, Sun, UserCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Menu, { menuItem } from "./Menu";
import Flag from "./Flag";
import { Avatar } from "./ui";
import { logout, useMe } from "@/lib/client";
import { LOCALES, type Locale, useI18n } from "@/lib/i18n";
import { supportUrl } from "@/lib/support";
import { type Theme, setTheme, useTheme } from "@/lib/theme";

// Commutateur de thème : deux boutons (clair, sombre), l'actif est mis en évidence et annoncé (aria-pressed).
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const opt = (value: Theme, Icon: typeof Sun, label: string) => (
    <button
      type="button"
      aria-pressed={theme === value}
      aria-label={label}
      title={label}
      onClick={() => setTheme(value)}
      className={`grid ${compact ? "size-7" : "size-9"} place-items-center rounded-full transition-colors ${theme === value ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:text-ink"}`}
    >
      <Icon size={compact ? 14 : 16} aria-hidden />
    </button>
  );
  return (
    <div role="group" aria-label={t("theme.toggle")} className="flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5">
      {opt("light", Sun, t("theme.light"))}
      {opt("dark", Moon, t("theme.dark"))}
    </div>
  );
}

export function LangMenu({ compact = false }: { compact?: boolean }) {
  const { t, locale, setLocale } = useI18n();
  return (
    <Menu
      label={`${t("lang.label")}, ${LOCALES[locale]}`}
      width="w-52"
      triggerClass={`flex ${compact ? "h-8 gap-1.5 px-2.5 text-[13px]" : "h-10 gap-2 px-3 text-sm"} items-center rounded-full border border-line bg-surface font-medium transition-colors hover:bg-surface-2`}
      trigger={
        <>
          <Flag code={locale} size={compact ? 18 : 22} />
          <span className="hidden sm:inline">{LOCALES[locale]}</span>
          <span className="text-[11px] font-bold uppercase text-muted sm:hidden">{locale}</span>
          <ChevronDown size={14} aria-hidden className="text-muted" />
        </>
      }
    >
      {(close) => (
        <>
          <p className="pop-label">{t("lang.label")}</p>
          {(Object.entries(LOCALES) as [Locale, string][]).map(([k, name]) => (
            <button
              key={k}
              type="button"
              role="menuitemradio"
              aria-checked={k === locale}
              lang={k}
              className={`${menuItem} ${k === locale ? "font-semibold" : ""}`}
              onClick={() => {
                setLocale(k);
                close();
              }}
            >
              <Flag code={k} size={26} />
              <span className="flex-1">{name}</span>
              <span className="text-[11px] font-bold uppercase text-muted">{k}</span>
              {k === locale && <Check size={16} strokeWidth={2.5} aria-hidden className="text-accent" />}
            </button>
          ))}
        </>
      )}
    </Menu>
  );
}

// prefs : langue et thème dans le menu à toutes les tailles (application, où la barre du haut porte la recherche)
export function UserMenu({ prefs = false }: { prefs?: boolean }) {
  const { t, locale, setLocale } = useI18n();
  const { data: me } = useMe();
  const router = useRouter();
  const signOut = async () => {
    await logout();
    router.replace("/connexion");
  };
  return (
    <Menu
      label={t("nav.account")}
      width="w-64"
      triggerClass="flex h-10 items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-1 transition-colors hover:bg-surface-2 sm:pr-3"
      trigger={
        <>
          <Avatar name={me?.name ?? "?"} src={me?.avatar} size={32} round />
          <span className={`hidden max-w-36 truncate text-sm font-medium ${prefs ? "2xl:block" : "md:block"}`}>{me?.name}</span>
          <ChevronDown size={14} aria-hidden className="hidden text-muted sm:block" />
        </>
      }
    >
      {(close) => (
        <>
          <div className="mb-1 flex items-center gap-3 rounded-lg bg-surface-2 p-3">
            <Avatar name={me?.name ?? "?"} src={me?.avatar} size={40} round />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{me?.name}</p>
              <p className="truncate text-xs text-muted">{me?.email || me?.phone}</p>
              {me?.role === "admin" && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  <ShieldCheck size={11} aria-hidden /> Admin
                </span>
              )}
            </div>
          </div>
          {/* langue et thème : dans l'en-tête du site public sur grand écran, ici sur mobile et dans l'application (prefs) pour ne pas surcharger la barre */}
          <div className={`space-y-2 border-t border-line px-1 pb-2 pt-3 ${prefs ? "" : "sm:hidden"}`}>
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("lang.label")}</p>
            <div role="radiogroup" aria-label={t("lang.label")} className="grid grid-cols-3 gap-1.5 px-2">
              {(Object.entries(LOCALES) as [Locale, string][]).map(([k, name]) => (
                <button key={k} type="button" role="radio" aria-checked={k === locale} lang={k} title={name} onClick={() => setLocale(k)} className={`min-h-10 rounded-lg border text-sm font-bold uppercase ${k === locale ? "border-primary bg-primary/10 text-primary" : "border-line text-muted hover:bg-surface-2"}`}>
                  {k}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3 px-2">
              <span className="text-sm font-medium">{t("theme.toggle")}</span>
              <ThemeSwitch />
            </div>
          </div>
          <Link href="/compte" role="menuitem" className={menuItem} onClick={close}><UserCircle size={17} aria-hidden className="text-muted" />{t("nav.account")}</Link>
          {/* l'administrateur n'a pas d'atelier à régler ni de support à contacter : c'est lui, le support */}
          {me?.role !== "admin" && <Link href="/reglages" role="menuitem" className={menuItem} onClick={close}><Settings size={17} aria-hidden className="text-muted" />{t("nav.settings")}</Link>}
          {me?.role === "menuisier" && <Link href="/abonnement" role="menuitem" className={menuItem} onClick={close}><CreditCard size={17} aria-hidden className="text-muted" />{t("pay.title")}</Link>}
          {me?.role === "menuisier" && <Link href="/guide" role="menuitem" className={menuItem} onClick={close}><BookOpen size={17} aria-hidden className="text-muted" />{t("nav.guide")}</Link>}
          {me?.role !== "admin" && <button type="button" role="menuitem" className={menuItem} onClick={() => { close(); openFeedback(); }}><LifeBuoy size={17} aria-hidden className="text-muted" />{t("fb.open")}</button>}
          {me?.role !== "admin" && <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener noreferrer" role="menuitem" className={menuItem} onClick={close}><MessageCircle size={17} aria-hidden className="text-muted" />{t("support.contact")}</a>}
          <div className="my-1 border-t border-line" />
          <button type="button" role="menuitem" className={`${menuItem} text-danger`} onClick={signOut}><LogOut size={17} aria-hidden />{t("menu.logout")}</button>
        </>
      )}
    </Menu>
  );
}
