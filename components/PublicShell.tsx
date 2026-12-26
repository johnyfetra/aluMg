"use client";
import { BlueprintGrid, ProfileSection } from "./marketing/Decor";
import FloatingActions from "./marketing/FloatingActions";
import VisitBeacon from "./marketing/VisitBeacon";
import Brand from "./Brand";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUp, ArrowUpRight, Box, ChevronRight, LayoutGrid, MessageCircle, Moon, Smartphone, Sun, Tag } from "lucide-react";
import { ThemeSwitch, UserMenu } from "./Controls";
import IconButton from "./IconButton";
import NotificationBell from "./NotificationBell";
import { setTheme, useTheme } from "@/lib/theme";
import { homeFor, usePublicSocial, useSession } from "@/lib/client";
import SocialIcon from "./SocialIcon";
import { LOCALES, type Locale, useI18n } from "@/lib/i18n";
import { marketing } from "@/lib/marketing";
import { devisCopy } from "@/lib/marketing-devis";
import { SUPPORT_PHONE_DISPLAY, supportUrl } from "@/lib/support";

// Le logo mène à l'accueil ; déjà sur l'accueil, il remonte en haut de page (un lien vers la page courante ne fait rien de lui-même).
// L'adresse est lue au clic plutôt qu'avec usePathname : le pied de page se prérend sans Suspense.
function HomeLink({ className, ...rest }: Omit<React.ComponentProps<typeof Link>, "href">) {
  return <Link href="/" className={className} onClick={(e) => { if (location.pathname === "/") { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); } }} {...rest} />;
}

// Liens de la vitrine, partagés par la barre du haut, le menu burger et le pied de page : les sections de l'accueil AluMg Devis, le dernier mène au téléchargement.
// Les pages de la place de marché (/application, /menuisiers, /realisations-menuiserie) restent en ligne sans lien, en attendant la partie client.
const navLinks = (d: (typeof devisCopy)[Locale]) => [["/#fonctions", d.navFeatures, LayoutGrid], ["/#3d", d.nav3d, Box], ["/#tarif", d.navPrice, Tag], ["/#telecharger", d.navInstall, Smartphone]] as const;

// Section de l'accueil sous la ligne de lecture (bande au milieu de l'écran) : le lien de la barre suit le défilement.
// Hors de l'accueil, ou entre deux sections sans lien (héros, FAQ…), aucun lien n'est actif.
function useActiveSection() {
  const path = usePathname(); const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (path !== "/") return;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      const href = "/#" + e.target.id;
      if (e.isIntersecting) setActive(href); else setActive((a) => (a === href ? null : a));
    }), { rootMargin: "-45% 0px -50% 0px" });
    ["fonctions", "3d", "tarif", "telecharger"].forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [path]);
  return path === "/" ? active : null;
}

// Liens dans un rail, comme un châssis coulissant : le vantail (pastille claire) glisse jusqu'à la section lue, sa coupe d'onglet orange dessous.
function PublicNavigation() {
  const { locale, t } = useI18n(); const active = useActiveSection();
  const rail = useRef<HTMLElement>(null); const [sash, setSash] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => { const a = rail.current?.querySelector<HTMLElement>('[aria-current="location"]'); setSash(a ? { x: a.offsetLeft, w: a.offsetWidth } : null); };
    place(); window.addEventListener("resize", place); return () => window.removeEventListener("resize", place);
  }, [active, locale]);
  return <nav ref={rail} aria-label={t("nav.main")} className="rail text-sm">
    <span aria-hidden className="rail-sash" style={{ transform: `translateX(${sash?.x ?? 0}px)`, width: sash?.w ?? 0, opacity: sash ? 1 : 0 }} />
    {navLinks(devisCopy[locale]).map(([href, label]) => <Link key={href} href={href} aria-current={active === href ? "location" : undefined} className="relative z-10 inline-flex h-9 items-center whitespace-nowrap rounded-[0.3125rem] px-4 font-medium text-muted transition-colors hover:text-ink aria-[current=location]:text-ink">
      {label}
    </Link>)}
  </nav>;
}

// Thème : un bouton qui bascule, soleil et lune pivotent l'un dans l'autre (en-tête des visiteurs non connectés ; connecté, il est dans le menu du compte).
function ThemeToggle() {
  const { t } = useI18n(); const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark"; const label = t(next === "dark" ? "theme.dark" : "theme.light");
  return <button type="button" aria-label={label} data-tooltip={label} onClick={() => setTheme(next)} className="theme-btn"><Sun size={16} aria-hidden className="theme-sun" /><Moon size={16} aria-hidden className="theme-moon" /></button>;
}

// Réglages dans le même rail que les liens : langue en trois codes (le vantail glisse sur la langue choisie), puis le thème.
function SettingsRail() {
  const { t, locale, setLocale } = useI18n(); const keys = Object.keys(LOCALES) as Locale[];
  return <div className="rail">
    <div role="group" aria-label={t("lang.label")} className="flex">
      <span aria-hidden className="rail-sash" style={{ left: "0.25rem", width: "2.5rem", transform: `translateX(${keys.indexOf(locale) * 100}%)` }} />
      {keys.map((k) => <button key={k} type="button" lang={k} aria-pressed={k === locale} title={LOCALES[k]} onClick={() => setLocale(k)} className="relative z-10 h-9 w-10 rounded-[0.3125rem] text-[11px] font-bold uppercase tracking-[0.08em] text-muted transition-colors hover:text-ink aria-pressed:text-ink">{k}</button>)}
    </div>
    <span aria-hidden className="mx-1 h-5 w-px bg-line" />
    <ThemeToggle />
  </div>;
}

// Menu burger : sous 1280 px la barre de liens ne tient plus. Fermé par Échap, un clic à côté, un clic sur un lien ou un retour au grand écran.
// Langue, thème et connexion y sont repris sur petit écran, où l'en-tête n'a plus la place de les afficher.
function PanelLinks({ onNavigate }: { onNavigate: () => void }) {
  const { locale, t } = useI18n(); const c = marketing[locale]; const active = useActiveSection();
  const links = navLinks(devisCopy[locale]); const app = links[links.length - 1]; const pages = links.slice(0, -1); const AppIcon = app[2];
  const here = (href: string) => active === href;
  return <nav aria-label={t("nav.main")}>
    {/* liens en tuiles : icône dans un carré, texte lisible, page courante surlignée */}
    <ul className="space-y-0.5">{pages.map(([href, label, Icon], n) => <li key={href} className="menu-item" style={{ "--i": n + 1 } as CSSProperties}>
      <Link href={href} onClick={onNavigate} aria-current={here(href) ? "location" : undefined} className="group flex min-h-12 items-center gap-3 rounded-xl px-2 text-[15px] font-semibold text-ink transition-colors hover:bg-surface-2 aria-[current=location]:bg-surface-2">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted transition-colors group-hover:text-ink group-aria-[current=location]:bg-accent/15 group-aria-[current=location]:text-accent"><Icon size={17} aria-hidden /></span>
        <span className="flex-1">{label}</span>
        <ChevronRight size={16} aria-hidden className="shrink-0 text-muted/60 transition-transform group-hover:translate-x-0.5" />
      </Link></li>)}</ul>
    <Link href={app[0]} onClick={onNavigate} aria-current={here(app[0]) ? "location" : undefined} className="menu-item group mt-2 flex items-center gap-3 rounded-xl bg-accent/10 p-2.5 transition-colors hover:bg-accent/15" style={{ "--i": pages.length + 1 } as CSSProperties}>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-black/80"><AppIcon size={19} aria-hidden /></span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-ink">{app[1]}</span><span className="block truncate text-xs text-muted">{c.getAppSub}</span></span>
      <ArrowUpRight size={18} aria-hidden className="shrink-0 text-accent transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  </nav>;
}

function MobileMenu({ myHref }: { myHref: string | null }) {
  const { t, locale } = useI18n(); const c = marketing[locale];
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null); const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const wide = window.matchMedia("(min-width: 1280px)"); const grow = () => wide.matches && setOpen(false);
    // menu ouvert : la page derrière ne défile plus (état d'origine rétabli à la fermeture)
    const html = document.documentElement; const was = html.style.overflow; html.style.overflow = "hidden";
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key); wide.addEventListener("change", grow);
    return () => { html.style.overflow = was; document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); wide.removeEventListener("change", grow); };
  }, [open]);
  const close = () => setOpen(false);
  // trois lames de volet roulant : la lame du milieu rentre, les deux autres se croisent
  const lame = "absolute left-0 h-0.5 rounded-full bg-current transition-all duration-300";
  return <div ref={root} className="xl:hidden">
    <IconButton ref={btn} label={t("pub.menu")} tip={false} aria-expanded={open} aria-controls="public-menu" onClick={() => setOpen((o) => !o)} className="!size-11 !text-ink ring-1 ring-inset ring-line">
      <span aria-hidden className="relative block h-3.5 w-5"><span className={`${lame} top-0 w-5 ${open ? "translate-y-[6px] rotate-45" : ""}`} /><span className={`${lame} top-[6px] ${open ? "w-0 opacity-0" : "w-3.5"}`} /><span className={`${lame} top-3 w-5 ${open ? "-translate-y-[6px] -rotate-45" : ""}`} /></span>
    </IconButton>
    {open && <>
      {/* voile derrière l'en-tête : hors de l'en-tête, dont le flou limiterait un élément fixed à sa propre taille */}
      {createPortal(<div aria-hidden onClick={close} className="fixed inset-0 z-[25] bg-black/35 backdrop-blur-[2px]" />, document.body)}
      {/* un seul panneau net : liens, appli, puis compte (côte à côte), et une ligne de réglages (langue, thème, aide WhatsApp) */}
      <div id="public-menu" className="menu-shutter absolute inset-x-3 top-full z-40 mt-2 max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain rounded-3xl border border-line bg-surface p-2.5 shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
        <Suspense fallback={null}><PanelLinks onNavigate={close} /></Suspense>
        <div className={`menu-item mt-2.5 grid gap-2 md:hidden ${myHref ? "" : "grid-cols-2"}`} style={{ "--i": 5 } as CSSProperties}>
          {myHref ? <Link href={myHref} onClick={close} className="btn-accent !min-h-11 !rounded-full">{t("pub.myspace")}<ArrowUpRight size={15} aria-hidden /></Link> : <>
            <Link href="/connexion" onClick={close} className="btn-secondary !min-h-11 !rounded-full">{t("pub.login")}</Link>
            <Link href="/inscription" onClick={close} className="btn-accent !min-h-11 !rounded-full">{c.start}</Link></>}
        </div>
        <div className="menu-item mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5" style={{ "--i": 6 } as CSSProperties}>
          <SettingsRail />
          <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener noreferrer" onClick={close} aria-label={`${t("support.contact")} · WhatsApp`} title={`${t("support.contact")} · ${SUPPORT_PHONE_DISPLAY}`} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink">
            <MessageCircle size={15} aria-hidden />WhatsApp
          </a>
        </div>
      </div>
    </>}
  </div>;
}

export default function PublicShell({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n(); const c = marketing[locale]; const { data: me } = useSession(); const { data: social } = usePublicSocial();
  return <div className="flex min-h-screen flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:p-3">{t("nav.skip")}</a>
    {/* barre pleine largeur collée en haut, son chant bas gradué comme un mètre (voir .pub-nav) */}
    <header className="sticky top-0 z-30">
      <div className="pub-nav relative">
        <div className="public-container flex min-h-16 items-center justify-between gap-x-3 py-2">
          <HomeLink aria-label={`AluMg, ${c.home}`} className="shrink-0"><Brand /></HomeLink>
          <div className="hidden xl:block"><Suspense fallback={null}><PublicNavigation /></Suspense></div>
          {/* l'essentiel seulement : connecté, l'espace, la cloche et le compte (langue et thème dans son menu) ; sinon la langue, la connexion et l'inscription */}
          <div className="flex items-center gap-1.5 sm:gap-2">{me ? <><Link href={homeFor(me.role)} className="cta-pill is-primary hidden sm:inline-flex">{t("pub.myspace")}<span className="cta-knob"><ArrowUpRight size={16} aria-hidden /></span></Link><NotificationBell /><UserMenu prefs /></> : <><div className="hidden sm:block"><SettingsRail /></div><Link href="/connexion" className="hidden h-11 items-center rounded-md px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-2/70 hover:text-ink sm:inline-flex">{t("pub.login")}</Link><Link href="/inscription" className="cta-pill hidden md:inline-flex">{c.start}<span className="cta-knob"><ArrowUpRight size={16} aria-hidden /></span></Link></>}<MobileMenu myHref={me ? homeFor(me.role) : null} /></div>
        </div>
        {/* mètre de lecture : la graduation orange avance avec le défilement de la page */}
        <span aria-hidden className="pub-progress" />
      </div>
    </header>
    <main id="main" className="vitrine min-w-0 flex-1">{children}</main>
    <Suspense fallback={null}><FloatingActions /><VisitBeacon /></Suspense>
    <footer className="relative isolate overflow-hidden border-t border-line bg-bg pb-20 sm:pb-0">
      {/* décor du pied de page : quadrillage de calque et coupe de profilé qui déborde du coin, pâles, sous le contenu */}
      <BlueprintGrid className="-z-10 text-ink opacity-[.04]" />
      <ProfileSection className="pointer-events-none absolute -bottom-6 -right-8 -z-10 w-40 text-ink opacity-[.10] sm:w-56 lg:-bottom-10 lg:right-6 lg:w-80" />
      <div className="public-container grid gap-8 py-10 md:grid-cols-[2fr_1fr_1fr] md:gap-10 md:py-14">
        <div className="flex flex-col items-center text-center md:items-start md:text-left">
          <HomeLink><Brand /></HomeLink>
          <p className="mt-4 max-w-xs text-sm leading-7 text-muted">{c.footer}</p>
          {/* réseaux de la plateforme, puis WhatsApp du support (toujours là) avec son numéro en clair */}
          <ul aria-label={t("pub.follow")} className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">
              {(social ?? []).filter((s) => s.network !== "whatsapp").map((s) => (
                <li key={s.id}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${s.label} (${t(`social.${s.network}`)})`} data-tooltip={s.label} className="social-btn grid size-11 place-items-center rounded-full border border-[color-mix(in_srgb,var(--text)_30%,var(--border))] text-ink">
                    <SocialIcon network={s.network} size={20} />
                  </a>
                </li>
              ))}
              <li>
                <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${SUPPORT_PHONE_DISPLAY}`} data-tooltip={SUPPORT_PHONE_DISPLAY} className="social-btn grid size-11 place-items-center rounded-full border border-[color-mix(in_srgb,var(--text)_30%,var(--border))] text-ink">
                  <SocialIcon network="whatsapp" size={20} />
                </a>
              </li>
          </ul>
          <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener noreferrer" className="mt-3 text-sm text-muted hover:text-primary hover:underline">WhatsApp · <span className="tabular-nums">{SUPPORT_PHONE_DISPLAY}</span></a>
        </div>
        {/* mobile : deux colonnes centrées séparées par un filet vertical ; bureau : colonnes à plat dans la grille */}
        <div className="grid grid-cols-2 divide-x divide-line border-y border-line py-8 text-center md:contents md:divide-x-0 md:border-0 md:py-0 md:text-left">
          <nav aria-label={c.explore} className="px-3 md:px-0"><h2 className="eyebrow">{c.explore}</h2><ul className="mt-5 space-y-3 text-sm">{navLinks(devisCopy[locale]).map(([href,label])=><li key={href}><Link href={href} className="text-muted hover:text-primary hover:underline">{label}</Link></li>)}</ul></nav>
          <nav aria-label={c.account} className="px-3 md:px-0"><h2 className="eyebrow">{c.account}</h2><ul className="mt-5 space-y-3 text-sm">{[["/connexion",t("pub.login")],["/inscription?role=client",c.client],["/inscription?role=menuisier",c.pro]].map(([href,label])=><li key={href}><Link href={href} className="text-muted hover:text-primary hover:underline">{label}</Link></li>)}<li><a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener noreferrer" title={`WhatsApp ${SUPPORT_PHONE_DISPLAY}`} className="inline-flex items-center gap-1.5 text-muted hover:text-primary hover:underline"><MessageCircle size={14} aria-hidden />{t("support.contact")}</a></li></ul></nav>
        </div>
        <div className="flex flex-col items-center gap-3 text-xs text-muted md:col-span-3 md:flex-row md:justify-between md:border-t md:border-line md:pt-6">
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">© AluMg<Link href="/mentions-legales" className="hover:text-ink hover:underline">Mentions légales</Link><Link href="/confidentialite" className="hover:text-ink hover:underline">Confidentialité</Link></p>
          <div className="flex items-center gap-3"><ThemeSwitch compact /><a href="#main" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition-colors hover:text-ink"><ArrowUp size={14} aria-hidden />{t("pub.top")}</a></div>
        </div>
      </div>
    </footer>
  </div>;
}
