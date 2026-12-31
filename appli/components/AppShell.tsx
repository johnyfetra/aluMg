"use client";
import { ArrowLeft, Building2, ClipboardList, MessageCircle, Moon, Newspaper, Sun, FileText, Plus, RotateCw, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { LogoMark } from "@/components/Logo";
import { useI18n } from "@/lib/i18n";
import type { Messages } from "@/lib/messages/fr";
import { setTheme, useTheme } from "@/lib/theme";
import type { WorkType } from "@/lib/model";
import { go, href, useRoute } from "../lib/route";
import { fillFromAccount, useQuotes, useSettings } from "../lib/store";
import { isClient, loginWithLink, refreshAccount, useAccount, useGuest } from "../lib/account";
import { refreshLicence, seeNow } from "../lib/licence";
import { appReady, checkUpdate, installNow } from "../lib/update";
import Editor from "./Editor";
import { useToast } from "@/components/Toast";
import { fileText } from "@/components/quote/importFile";
import { IMPORT_ENABLED } from "@/lib/features";
import { importDraft } from "@/lib/import-draft";
import { learnedAliases } from "../lib/remote";
import FeedScreen from "./FeedScreen";
import { useHideOnScroll } from "@/components/useHideOnScroll";
import MessagesScreen from "./MessagesScreen";
import { readAlerts, startAlerts, useFeedAlerts } from "../lib/alerts";
import { startInbox, useUnread } from "../lib/chat";
import Preview from "./Preview";
import QuoteList, { blankQuote } from "./QuoteList";
import SettingsScreen from "./SettingsScreen";
import WorkPicker, { lineOf } from "@/components/quote/WorkPicker";
import WorkshopScreen from "./WorkshopScreen";
import Login from "./Login";
import AppMenu from "./AppMenu";
import { ClientAccount, ClientQuoteScreen, ClientRequests, NewRequest } from "./ClientSpace";
import { PlanChip, useQuoteGate, useTrialNotice } from "./Plan";

// Cadre de l'application, organisé comme un réseau social : le fil en accueil, barre d'onglets en bas (pouce) avec la création au centre.
export default function AppShell() {
  const { t } = useI18n();
  const { screen, params } = useRoute();
  const { settings } = useSettings();
  const { quotes, save } = useQuotes();
  const saved = useAccount();
  const guest = useGuest();
  const gate = useQuoteGate();
  const toast = useToast();
  useTrialNotice();
  const theme = useTheme();
  const unread = useUnread();
  const feedAlerts = useFeedAlerts();
  const tabsHidden = useHideOnScroll(`${screen}|${params.get("id") ?? ""}`);
  const [update, setUpdate] = useState<string | null>(null); // paquet téléchargé : proposer de redémarrer
  const id = params.get("id") ?? "";
  // nouvel écran : on repart du haut (la navigation par ancre garderait la position de l'écran précédent)
  // corps en bloc : les WebView récents font renvoyer une promesse à scrollTo, que React prendrait pour la fonction de nettoyage
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, id]);
  // impression : window.print() ne fait rien dans le WebView, le pont natif (MainActivity) ouvre le service d'impression d'Android
  useEffect(() => {
    const native = (window as { AluMgPrint?: { print: (title: string) => void } }).AluMgPrint;
    if (native) window.print = () => native.print(document.title);
  }, []);
  // compte et licence relus à l'ouverture et à chaque retour du réseau (données mobiles, Wi-Fi) ; hors ligne, le dernier contrôle reste valable
  // et nouvelle version du contenu téléchargée en arrière-plan (lib/update.ts)
  useEffect(() => {
    appReady();
    const check = () => void Promise.all([refreshAccount(), refreshLicence(), checkUpdate().then((u) => u && setUpdate(u))]);
    seeNow();
    check();
    window.addEventListener("online", check);
    return () => window.removeEventListener("online", check);
  }, []);
  // messages relevés tant que l'application tourne, notification Android pour un nouveau message (lib/chat.ts)
  const connected = !!saved;
  const client = isClient(saved); // compte client : son espace (demandes, devis reçus), pas les écrans de travail du menuisier
  useEffect(() => (connected ? startInbox((c) => go("messages", { id: c })) : undefined), [connected]);
  // menuisier : demandes de devis du fil (nouvelle, relance sans devis), vues dès que le fil est à l'écran ;
  // client : nouvelles de ses devis, vues dès que ses demandes sont à l'écran (lib/alerts.ts)
  useEffect(() => (connected ? startAlerts((k) => t(`notif.${k}` as keyof Messages), (x) => (client && x.quote ? go("demande", { id: x.quote }) : go("fil")), client) : undefined), [connected, client]); // eslint-disable-line react-hooks/exhaustive-deps
  const alertsScreen = client ? screen === "demandes" || screen === "demande" : screen === "fil";
  useEffect(() => { if (alertsScreen && feedAlerts) readAlerts(); }, [alertsScreen, feedAlerts]);
  // retour du site après inscription (mg.alumg.devis://connexion?code=…) : app déjà ouverte (appUrlOpen) ou lancée par le lien (getLaunchUrl)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let last = ""; // au lancement par le lien, getLaunchUrl et appUrlOpen peuvent rendre le même : un seul échange
    const open = (url = "") =>
      url !== last &&
      void loginWithLink((last = url))
        .then((s) => {
          if (!s) return;
          try {
            fillFromAccount(s.account);
          } catch {} // stockage plein : la connexion reste valable, l'entête se remplit à la main
          go("fil");
        })
        .catch((e: Error) => go("connexion", { err: e.message }));
    // coques 1.12 (sans le plugin App) mises à jour par le contenu : pas de lien de retour, la connexion par mot de passe reste
    App.getLaunchUrl().then((r) => open(r?.url), () => {});
    const sub = App.addListener("appUrlOpen", (e) => open(e.url)).catch(() => null);
    return () => void sub.then((h) => h?.remove());
  }, []);
  if (!settings || !quotes || saved === undefined) return <Splash />; // prérendu
  // premier lancement : se connecter (internet requis une fois) ou essayer sans compte, hors ligne compris ; le compte reste gardé dans le téléphone
  if (saved === null && !guest)
    return (
      <main className="mx-auto min-h-dvh w-full max-w-3xl px-2.5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1rem)]">
        <Login />
      </main>
    );
  // le devis n'est créé qu'une fois l'ouvrage choisi : pas de devis vide laissé dans la liste
  const create = async (w: WorkType) => {
    if (!(await gate())) return;
    const q = blankQuote(settings, quotes, lineOf(w, settings));
    save(q);
    go("devis", { id: q.id });
  };
  // devis depuis une demande importée (photo, PDF, Word, Excel) : lue dans le téléphone, hors ligne compris ; vocabulaire appris relu quand il y a du réseau
  const fromImport = async (file: File) => {
    if (!(await gate())) return;
    try {
      const [text, learned] = await Promise.all([fileText(file), learnedAliases()]);
      const d = importDraft(text, settings, learned);
      if (!d) return toast.error(t("photo.title"), t("photo.none"));
      const q = { ...blankQuote(settings, quotes, d.lines[0]), lines: d.lines, request: d.request };
      save(q);
      go("devis", { id: q.id });
    } catch (e) {
      const code = (e as Error).message;
      toast.error(t("photo.title"), t(code === "bad_file" ? "photo.badFile" : code === "too_big" ? "photo.tooBig" : "photo.failed"));
    }
  };
  const quote = quotes.find((q) => q.id === id);
  const needsQuote = !client && (screen === "devis" || screen === "atelier" || screen === "apercu");
  const thread = screen === "messages" && !!id; // discussion ouverte : plein écran, sans barre d'onglets
  // configuration et fournisseurs : dans le menu du haut
  const tabs = client ? ([
    { to: "fil", label: t("app.tab.feed"), Icon: Newspaper, on: screen === "fil", badge: 0 },
    { to: "demandes", label: t("app.cl.tabRequests"), Icon: ClipboardList, on: screen === "demandes" || screen === "demande", badge: alertsScreen ? 0 : feedAlerts },
    { to: "demander", label: t("app.cl.tabAsk"), Icon: Plus, on: screen === "demander", badge: 0 },
    { to: "messages", label: t("app.tab.messages"), Icon: MessageCircle, on: screen === "messages", badge: unread },
    { to: "compte", label: t("app.cl.tabAccount"), Icon: UserRound, on: screen === "compte", badge: 0 },
  ] as const) : ([
    { to: "fil", label: t("app.tab.feed"), Icon: Newspaper, on: screen === "fil" || screen === "connexion", badge: screen === "fil" ? 0 : feedAlerts },
    { to: "list", label: t("nav.quotes"), Icon: FileText, on: screen === "list", badge: 0 },
    { to: "nouveau", label: t("app.tab.create"), Icon: Plus, on: screen === "nouveau", badge: 0 },
    { to: "messages", label: t("app.tab.messages"), Icon: MessageCircle, on: screen === "messages", badge: unread },
    { to: "profil", label: t("app.menu.profileShort"), Icon: Building2, on: screen === "profil", badge: 0 },
  ] as const);
  const center = client ? "demander" : "nouveau"; // bouton en relief au centre : créer un devis, ou demander un devis

  return (
    // Barres en verre liquide (.liquid) qui flottent au-dessus du contenu : capsule en haut, capsule d'onglets en bas.
    // --head : hauteur de la zone de la capsule du haut (3.5rem), sous laquelle se collent l'aperçu de l'ouvrage et le zoom du PDF.
    // Marges latérales réduites : les blocs prennent presque toute la largeur du téléphone.
    <div className="flex min-h-dvh flex-col" style={{ "--head": "3.5rem" } as React.CSSProperties}>
      <header className="sticky top-0 z-30 px-2 pb-1.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] print:hidden">
        <div className="liquid flex h-11 items-center gap-2 rounded-full pl-3 pr-1.5">
        {/* logo : retour à l'accueil de l'app (le fil) */}
        <a href={href("fil")} className="flex min-w-0 items-center gap-2">
          <LogoMark size={19} />
          <span className="truncate text-sm font-bold">AluMg <span className="font-medium text-muted">Devis</span></span>
        </a>
        {client ? <span className="ml-auto" /> : <PlanChip />}
        <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={t("theme.toggle")} title={t("theme.toggle")} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2/70">
          {theme === "dark" ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
        </button>
        <AppMenu client={client} />
        </div>
      </header>
      {/* écrans d'un devis (édition, atelier, aperçu) : pas de barre d'onglets, l'éditeur a sa propre barre d'actions en bas */}
      <main className={`mx-auto w-full max-w-3xl flex-1 px-2.5 pt-3 ${thread ? "" : needsQuote && screen !== "devis" ? "pb-[calc(env(safe-area-inset-bottom)+1.5rem)]" : "pb-[calc(env(safe-area-inset-bottom)+5rem)]"}`}>
        {client ? (
          screen === "demandes" ? <ClientRequests />
            : screen === "demande" ? <ClientQuoteScreen key={id} id={id} />
            : screen === "demander" ? <NewRequest />
            : screen === "compte" ? <ClientAccount />
            : screen === "messages" ? <MessagesScreen id={id} />
            : screen === "connexion" ? <Login />
            : <FeedScreen settings={settings} canCreate={gate} />
        ) : needsQuote && !quote ? (
          <p className="card">
            {t("editor.notFound")}{" "}
            <a href={href("list")} className="text-primary underline">{t("common.back")}</a>
          </p>
        ) : screen === "devis" ? (
          <Editor key={quote!.id} quote={quote!} settings={settings} />
        ) : screen === "atelier" ? (
          <WorkshopScreen quote={quote!} settings={settings} />
        ) : screen === "apercu" ? (
          <Preview quote={quote!} settings={settings} />
        ) : screen === "nouveau" ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <a href={href("list")} className="btn-secondary !min-h-10 !px-2.5" aria-label={t("common.back")}>
                <ArrowLeft size={18} aria-hidden />
              </a>
              <h1 className="text-xl font-bold">{t("editor.titleNew")}</h1>
            </div>
            <WorkPicker onPick={create} onImport={IMPORT_ENABLED ? fromImport : undefined} />
          </div>
        ) : screen === "connexion" ? (
          <Login />
        ) : screen === "reglages" ? (
          <SettingsScreen key={`reglages-${params.get("tab") ?? ""}`} settings={settings} initialTab={params.get("tab")} />
        ) : screen === "profil" ? (
          <SettingsScreen key="profil" settings={settings} profile />
        ) : screen === "fournisseurs" ? (
          <SettingsScreen key="fournisseurs" settings={settings} suppliers />
        ) : screen === "messages" ? (
          <MessagesScreen id={id} />
        ) : screen === "list" ? (
          <QuoteList quotes={quotes} canCreate={gate} />
        ) : (
          <FeedScreen settings={settings} canCreate={gate} />
        )}
      </main>
      {/* nouvelle version prête : redémarrer maintenant ou au prochain lancement ; jamais sur un devis ouvert, pour ne pas couper une saisie */}
      {update && !needsQuote && (
        // fond plein couleur de l'application : en verre translucide, la bannière disparaissait sur la liste des devis
        <div role="status" className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex w-[min(24rem,calc(100%-1.5rem))] items-center gap-2 rounded-2xl bg-primary p-2 pl-3 text-on-primary shadow-[0_18px_40px_-12px_rgba(0,0,0,.6)] ring-1 ring-black/10 print:hidden">
          <RotateCw size={18} aria-hidden className="shrink-0" />
          <p className="min-w-0 flex-1 text-xs font-medium">{t("app.upd.ready")}</p>
          <button type="button" className="min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold hover:bg-white/15" onClick={() => setUpdate(null)}>{t("app.update.later")}</button>
          <button type="button" className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-primary" onClick={() => installNow(update)}>
            <RotateCw size={14} aria-hidden />
            {t("app.upd.restartShort")}
          </button>
        </div>
      )}
      {/* barre d'onglets collée au bas de l'écran, sur toute la largeur, comme une application mobile */}
      {!needsQuote && !thread && <nav aria-label={t("nav.main")} className={`fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none print:hidden ${tabsHidden ? "translate-y-full" : ""}`}>
        {tabs.map(({ to, label, Icon, on, badge }) =>
          to === center ? (
            // création d'un devis au centre, en relief, comme la publication sur un réseau social
            <a key={to} href={href(to)} aria-current={on ? "page" : undefined} aria-label={client ? t("app.cl.ask") : t("nav.new")} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted">
              <span className="grid h-9 w-12 place-items-center rounded-2xl bg-primary text-on-primary shadow-[0_6px_16px_-6px_rgb(0_0_0/0.45)] transition-transform active:scale-95"><Icon size={22} strokeWidth={2.5} aria-hidden /></span>
              {label}
            </a>
          ) : (
            <a key={to} href={href(to)} aria-current={on ? "page" : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${on ? "text-primary" : "text-muted"}`}>
              {on && <span aria-hidden className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-primary" />}
              <span className="relative">
                <Icon size={21} aria-hidden />
                {badge > 0 && <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white">{badge > 99 ? "99+" : badge}<span className="sr-only"> {t("app.msg.unread")}</span></span>}
              </span>
              {label}
            </a>
          ),
        )}
      </nav>}
    </div>
  );
}

// Écran de chargement : rendu dans le HTML exporté, il s'affiche dès l'ouverture, avant que l'application ne lise ses données.
function Splash() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg" aria-busy="true">
      <div className="splash-logo flex flex-col items-center gap-4">
        <span className="grid size-24 place-items-center rounded-[1.75rem] bg-[#1A74C7] shadow-[0_20px_50px_-12px_rgb(26_116_199/0.6)]">
          <svg viewBox="0 0 32 32" className="size-14" aria-hidden><path d="M4 4h8v16h16v8H4z" fill="#EEF3F8" /><path d="M16 4h12v12H16z" fill="#FF9F43" /></svg>
        </span>
        <p className="text-xl font-bold">AluMg <span className="font-medium text-muted">Devis</span></p>
      </div>
      <span className="h-1 w-32 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="AluMg Devis">
        <span className="splash-bar block h-full w-2/5 rounded-full bg-primary" />
      </span>
    </main>
  );
}
