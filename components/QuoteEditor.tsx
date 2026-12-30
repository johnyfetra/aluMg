"use client";
import { BadgePercent, Check, ChevronUp, Mail, Plus, Pencil, Phone, ReceiptText, Save, UserCheck, Eye, Inbox, LayoutGrid, Rows3, Table2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { mutate } from "swr";
import ProfileNeeds from "./ProfileNeeds";
import QuoteDiscussion from "./QuoteDiscussion";
import QuoteStatusBar from "./QuoteStatusBar";
import { useToast } from "./Toast";
import { IMPORT_ENABLED } from "@/lib/features";
import { importDraft } from "@/lib/import-draft";
import type { Aliases } from "@/lib/request-reader";
import { fileText } from "./quote/importFile";
import { openTariffs } from "./TariffsPanel";
import ClientDirectory from "./ClientDirectory";
import ClientMessage from "./quote/ClientMessage";
import ServicesEditor from "./ServicesEditor";
import LinesTable from "./LinesTable";
import { Avatar, Field } from "./ui";
import { isPhone } from "@/lib/phone";
import { marginBasis, productionDays, quoteMargin } from "@/lib/costing";
import { initSim, simulate } from "@/lib/procure";
import { useContacts } from "@/lib/client";
import RequestOrigin from "./quote/RequestOrigin";
import { ApiError, request, trackDownload, useQuoteCatalog, useQuotes, useSettings } from "@/lib/client";
import { useI18n } from "@/lib/i18n";
import { type EditMode, editMode, type Line, lineMarks, type Quote, type Settings, lineSchema, type WorkType } from "@/lib/model";
import Select from "./Select";
import { activeLines, totals } from "@/lib/totals";
import { useConfirm } from "@/components/ConfirmDialog";
import WorkPicker, { lineOf, patchLine } from "./quote/WorkPicker";
import { useDraft } from "./quote/useDraft";
import { useLeaveGuard } from "./useLeaveGuard";
import WhatsAppButton from "./quote/WhatsAppButton";
import { LineCard } from "./quote/LineCard";
import TwinsNotice from "./quote/TwinsNotice";
import SummaryAside from "./quote/SummaryAside";
import { errorText } from "@/lib/errors";

export default function QuoteEditor({ id }: { id?: string }) {
  const { t } = useI18n();
  const { quotes, loading } = useQuotes();
  const { settings } = useSettings();
  if (loading || !settings || !quotes) return null;
  const existing = id ? quotes.find((q) => q.id === id) : undefined;
  if (id && !existing) {
    return (
      <p className="card">
        {t("editor.notFound")}{" "}
        <Link href="/devis" className="text-primary underline">
          {t("common.back")}
        </Link>
      </p>
    );
  }
  return <Form key={id ?? "new"} existing={existing} settings={settings} />;
}

function Form({ existing, settings }: { existing?: Quote; settings: Settings }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const ask = useConfirm();
  const toast = useToast();
  const { save } = useQuotes();
  // gammes et couleurs proposées : celles du catalogue de ce devis s'il en a un, sinon du catalogue général
  const catalog = useQuoteCatalog(existing?.id);
  const eff = catalog.market ? { ...settings, market: catalog.market } : settings;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [persisted, setPersisted] = useState(!!existing);
  // Ouvrages : cartes dépliables ou tableau. Un devis à un seul ouvrage s'ouvre déplié, un devis plus long s'ouvre replié.
  const [layout, setLayout] = useState<"cards" | "table">("cards");
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(existing && existing.lines.length === 1 ? [existing.lines[0].id] : []));
  // Ce que devient une modification selon l'état du devis (voir `editMode` dans lib/model.ts) : seul un chantier terminé est figé.
  // ouvrages créés pendant cette session : saisie guidée (les ouvrages d'un devis existant s'ouvrent en récapitulatif)
  const [focusId, setFocusId] = useState<string | null>(null);
  const { q, setQ, commit, discard, dirty, restored } = useDraft(existing, () => ({
    id: crypto.randomUUID(),
    number: "",
    date: new Date().toISOString(),
    status: "draft",
    client: { name: "", phone: "", address: "", email: "" },
    project: "",
    delay: "",
    notes: "",
    lines: [], // l'ouvrage est choisi d'abord (WorkPicker), ses réglages viennent ensuite
    services: [],
    warranty: 12,
    discount: 0,
    progress: 0,
    rev: 0,
    terms: { tva: 0, deposit: settings.deposit, validityDays: settings.validityDays },
  }));
  useEffect(() => {
    if (restored) toast.info(t("offline.restored"));
  }, [restored]); // eslint-disable-line react-hooks/exhaustive-deps -- une seule fois à l'ouverture
  const mode: EditMode = existing ? editMode(q.status, !!q.clientId) : "free";
  const revisable = mode === "revise" || mode === "reconfirm" || mode === "amend";
  const locked = mode === "locked";

  const setLine = (i: number, patch: Partial<Line>) => setQ((cur) => ({ ...cur, lines: cur.lines.map((l, j) => (j === i ? patchLine(l, patch, settings) : l)) }));
  const [picking, setPicking] = useState(false);
  const addLine = (w: WorkType) => {
    const nl = lineOf(w, eff);
    setQ((c) => ({ ...c, lines: [...c.lines, nl] }));
    setOpenIds((o) => new Set(o).add(nl.id));
    setLayout("cards");
    setPicking(false);
  };
  // demande importée (photo, PDF, Word, Excel), lue sur l'appareil : ouvrages ajoutés avec leurs points à vérifier (une demande de client garde la sienne)
  const fromImport = async (file: File) => {
    try {
      const [text, learned] = await Promise.all([fileText(file), request<{ aliases: Aliases }>("GET", "/api/import-aliases").then((r) => r.aliases, () => ({}))]);
      const d = importDraft(text, eff, learned);
      if (!d) return toast.error(t("photo.title"), t("photo.none"));
      setQ((c) => ({ ...c, lines: [...c.lines, ...d.lines], request: c.request ?? d.request }));
      setOpenIds((o) => new Set([...o, ...d.lines.map((l) => l.id)]));
      setLayout("cards");
      setPicking(false);
      toast.success(t("photo.title"), t("photo.added").replace("{n}", String(d.lines.length)));
    } catch (e) {
      const code = (e as Error).message;
      toast.error(t("photo.title"), t(code === "bad_file" ? "photo.badFile" : code === "too_big" ? "photo.tooBig" : "photo.failed"));
    }
  };
  const marks = lineMarks(q.lines);
  const allOpen = q.lines.every((l) => openIds.has(l.id));
  const toggleOpen = (id: string) =>
    setOpenIds((o) => {
      const n = new Set(o);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const duplicate = (i: number) => {
    const copy = { ...q.lines[i], id: crypto.randomUUID() };
    setQ((c) => ({ ...c, lines: [...c.lines.slice(0, i + 1), copy, ...c.lines.slice(i + 1)] }));
    setOpenIds((o) => new Set(o).add(copy.id));
  };
  // Ouvre un ouvrage (vue en cartes) et s'y rend : copie restée identique à régler (TwinsNotice).
  const editLine = (id: string) => {
    setLayout("cards");
    setOpenIds((o) => new Set(o).add(id));
    setFocusId(id);
    requestAnimationFrame(() => document.getElementById(`line-${id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  // Lien profond d'une notification (?ligne=…) : on déplie l'ouvrage visé et on s'y rend.
  const deepLinked = useRef(false);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("ligne");
    if (deepLinked.current || !id || !existing?.lines.some((l) => l.id === id)) return;
    deepLinked.current = true;
    setOpenIds(new Set([id]));
    setFocusId(id);
    requestAnimationFrame(() => document.getElementById(`line-${id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }, [existing]);
  // Carnet de clients : choisir un client remplit nom, téléphone et e-mail ; ?contact=<id> préremplit un nouveau devis.
  const { data: contacts = [] } = useContacts();
  const PLATFORM = "__platform"; // entrée de la liste qui ouvre la recherche parmi tous les clients d'AluMg
  const pickContact = (id: string) => {
    const c = contacts.find((x) => x.id === id);
    if (!c) return;
    const withDiscount = c.discount > 0 && !q.discount; // remise habituelle du client, sauf si une remise a déjà été saisie
    setQ((cur) => ({ ...cur, client: { ...cur.client, name: c.name, phone: c.phone, email: c.email }, ...(withDiscount ? { discount: c.discount } : {}) }));
    if (withDiscount) toast.info(t("toast.discountApplied"), `${c.discount} % · ${c.name}`);
  };
  // fiche client et chantier : repliée par défaut ; elle s'ouvre pour ajouter ou modifier, ou quand il manque le client à l'enregistrement
  const [editClient, setEditClient] = useState(false);
  const prefilled = useRef(false);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("contact");
    if (prefilled.current || existing || !id || !contacts.length) return;
    prefilled.current = true;
    pickContact(id);
    setEditClient(false); // client connu : on affiche sa fiche compacte
  }, [contacts, existing]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fiche client : résumé compact une fois renseignée ; le formulaire ne s'ouvre que pour ajouter ou modifier.
  const clientReady = q.client.name.trim().length > 0;
  const linked = !!q.client.accountId || contacts.some((c) => c.account && c.email && c.email === (q.client.email ?? "").trim().toLowerCase());
  const facts = ([[t("editor.project"), q.project], [t("editor.clientAddress"), q.client.address], [t("editor.delay"), q.delay], [t("svc.warranty"), q.warranty ? `${q.warranty} ${t("svc.months")}` : ""], [t("editor.notes"), q.notes]] as [string, string][]).filter(([, v]) => v.trim());
  const [directory, setDirectory] = useState(false);
  // client choisi dans l'annuaire de la plateforme : son nom et son compte ; ses coordonnées restent privées (le compte est retrouvé par le serveur à l'envoi)
  const pickAccount = (c: { id: string; name: string }) => {
    setQ((cur) => ({ ...cur, client: { ...cur.client, name: c.name, accountId: c.id } }));
    setDirectory(false);
    toast.success(t("ct.added"), c.name);
  };
  const setClient = (patch: Partial<Quote["client"]>) => setQ((c) => ({ ...c, client: { ...c.client, ...patch } }));
  const num = (v: string) => Number(v) || 0;

  const valid = (l: Line) => lineSchema.safeParse(l).success;
  const validLines = q.lines.filter(valid);
  // après acceptation, les ouvrages mis en attente par le client sont hors chantier : ni total, ni matière, ni marge
  const live = activeLines({ lines: validLines, status: q.status, lineReviews: q.lineReviews });
  const { discount, ht, tva, ttc } = totals({ lines: live, terms: q.terms, discount: q.discount, services: q.services });
  // achats aux longueurs et prix des fournisseurs (catalogue de ce devis s'il en a un) : barres à couper, chute, et coût pour la marge
  const plan = simulate(live, initSim(eff.market), settings.kerf); // React Compiler mémoïse
  const purchases = plan.useCost; // la chute réutilisable reste en stock : elle ne pèse pas sur la marge
  const days = productionDays(live, eff); // temps d'atelier : dépend du nombre et de la taille des ouvrages
  const margin = quoteMargin({ lines: validLines, terms: q.terms, discount: q.discount, services: q.services, status: q.status, lineReviews: q.lineReviews }, marginBasis(eff), purchases);

  // Enregistre le devis (création ou mise à jour) ; renvoie le devis enregistré, ou null si une ligne est invalide / si l'envoi échoue.
  const persist = async (): Promise<Quote | null> => {
    if (locked) return q;
    if (validLines.length !== q.lines.length || q.lines.length === 0) {
      setMsg({ ok: false, text: t("editor.needLine") });
      return null;
    }
    if (!q.client.name.trim()) {
      // enregistrer ou envoyer sans client : on ouvre la fiche et on y place le curseur
      setEditClient(true);
      setMsg({ ok: false, text: t("editor.needClient") });
      toast.warning(t("editor.needClientTitle"), t("editor.needClient"));
      requestAnimationFrame(() => { const el = document.getElementById("cn"); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus({ preventScroll: true }); });
      return null;
    }
    try {
      const saved = await save(q, !persisted);
      setPersisted(true);
      commit(saved);
      return saved;
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) {
        setMsg({ ok: false, text: t("offline.kept") });
        toast.warning(t("offline.keptTitle"), t("offline.kept"));
        return null;
      }
      console.error("[alumg] enregistrement en échec", e);
      setMsg({ ok: false, text: errorText(e, t) });
      toast.error(t("toast.errorTitle"), t("toast.errorText"));
      return null;
    }
  };

  // Enregistrement voulu par l'utilisateur (bouton, ou en quittant la page), avec son message.
  const saveByUser = async (): Promise<Quote | null> => {
    // modifier un devis accepté annule l'acceptation : on demande confirmation avant
    if (mode === "reconfirm" && JSON.stringify(q) !== JSON.stringify(existing) && !(await ask({ message: t("editor.confirmReconfirm"), tone: "danger", confirmLabel: t("editor.saveReconfirm") }))) return null;
    const saved = await persist();
    if (!saved) return null;
    setMsg(null);
    if (mode === "reconfirm") toast.warning(t("toast.reconfirm"), t("toast.reconfirmText"));
    else if (revisable) toast.success(t("toast.revSaved"), t("toast.revSavedText"));
    else toast.success(t("toast.quoteSaved"), [saved.number, saved.client.name].filter(Boolean).join(" · "));
    return saved;
  };

  useLeaveGuard(dirty && !locked, async (href) => {
    const answer = await ask({ title: t("editor.leaveTitle"), message: t("editor.leaveText"), confirmLabel: t("editor.leaveSave"), altLabel: t("editor.leaveDiscard") });
    if (answer === "alt") discard();
    else if (!answer || !(await saveByUser())) return;
    router.push(href);
  });

  const submit = async (withPdf: boolean) => {
    const saved = await saveByUser();
    if (!saved) return;
    try {
      if (withPdf) {
        const { quotePdf } = await import("@/lib/pdf");
        await quotePdf(saved, settings, t, locale);
        trackDownload(saved.id);
        toast.success(t("toast.pdf"), t("toast.pdfText"));
      }
    } catch (e) {
      console.error("[alumg] génération du PDF en échec", e);
      toast.error(t("toast.errorTitle"), t("toast.errorText"));
      return;
    }
    if (!existing) router.replace(`/devis/${saved.id}`);
  };

  // Demande d'un client : le menuisier vérifie les prix puis envoie le devis (ou décline la demande).
  // Un devis saisi par le menuisier s'envoie au compte client retrouvé par e-mail ; une demande de client est déjà liée.
  // (disponible dès la création : l'envoi enregistre d'abord le devis)
  const canAct = ["requested", "draft", "negotiation"].includes(q.status) || (q.status === "rejected" && !!q.clientId); // « rejected » : renvoyer le devis adapté
  const [note, setNote] = useState("");
  const act = async (type: "send" | "decline") => {
    if (type === "decline" && !(await ask({ message: t("editor.confirmDecline"), tone: "danger", confirmLabel: t("editor.decline") }))) return;
    if (type === "send" && !q.clientId && !q.client.accountId && !(q.client.email ?? "").trim()) return setMsg({ ok: false, text: t("editor.needEmail") });
    const saved = await persist();
    if (!saved) return;
    try {
      await request("POST", `/api/quotes/${saved.id}/actions`, { type, ...(note.trim() ? { message: note.trim() } : {}) });
      await mutate("/api/quotes");
      toast.success(type === "decline" ? t("toast.declined") : q.status === "rejected" ? t("toast.resent") : t("toast.sent"), `${saved.number} · ${saved.client.name} · ${t(`toast.text.${type}`)}`);
      router.push("/devis");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError && e.code === "incomplete" ? t("editor.incompletePrices") : e instanceof ApiError && e.code === "no_client_account" ? t("editor.noClientAccount") : errorText(e, t) });
    }
  };

  // Devis sans compte client déjà envoyé : on repart d'une copie en brouillon (l'original reste tel qu'il a été remis).
  const newVersion = async () => {
    try {
      const copy = await save({ ...q, id: crypto.randomUUID(), number: "", status: "draft", progress: 0, date: new Date().toISOString() }, true);
      router.push(`/devis/${copy.id}`);
    } catch {
      setMsg({ ok: false, text: t("common.error") });
    }
  };

  // Ouvre la page de détail des profilés (du devis, ou d'un ouvrage) après avoir enregistré.
  const openNeeds = async (lineId?: string) => {
    const saved = await persist();
    if (saved) router.push(`/devis/${saved.id}/profils${lineId ? `/${lineId}` : ""}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{q.number ? `${t("editor.titleEdit")} ${q.number}` : t("editor.titleNew")}</h1>
        <div className="flex flex-wrap gap-2">
          {persisted && <WhatsAppButton q={q} />}
          {persisted && (
            <Link href={`/devis/${q.id}/apercu`} className="btn-secondary">
              <Eye size={16} aria-hidden />
              {t("preview.open")}
            </Link>
          )}
          {persisted && ["accepted", "in_progress", "completed"].includes(q.status) && (
            <Link href={`/devis/${q.id}/facture`} className="btn-secondary">
              <ReceiptText size={16} aria-hidden />
              {t("inv.page")}
            </Link>
          )}
          <button type="button" className="btn-secondary lg:hidden" onClick={openTariffs}>
            <BadgePercent size={16} aria-hidden />
            {t("tariffs.title")}
          </button>
          {/* même enregistrement que le bouton du récapitulatif, sans descendre jusqu'à lui */}
          {!locked && (
            <button type="button" className="btn-primary" onClick={() => submit(false)}>
              <Save size={16} aria-hidden />
              {mode === "reconfirm" ? t("editor.saveReconfirm") : revisable ? t("editor.saveRevision") : mode === "negotiate" || mode === "reopen" ? t("editor.saveChanges") : t("editor.saveDraft")}
            </button>
          )}
          <Link href="/devis" className="btn-secondary">
            {t("common.back")}
          </Link>
        </div>
      </div>

      {existing && <QuoteStatusBar quote={{ number: q.number, status: q.status, rev: q.rev, progress: q.progress }} total={ttc} side="menuisier" />}

      {!settings.company && (
        <p className="rounded-lg border border-warn/50 bg-warn/10 px-3 py-2 text-[13px]" role="note">
          {t("editor.setupHint")}{" "}
          <Link href="/reglages" className="font-semibold text-primary underline">
            {t("editor.setupLink")}
          </Link>
        </p>
      )}

      {existing && mode !== "free" && (
        <p role="note" className={`rounded-lg border px-3 py-2 text-[13px] ${mode === "reconfirm" ? "border-warn/50 bg-warn/10" : "border-primary/40 bg-primary/5"}`}>
          {t(`editor.mode.${mode}`)}
          {mode === "negotiate" && q.changeTopic && <strong> {t("editor.changeTopic")} {t(`act.topic.${q.changeTopic}`)}.</strong>}
          {mode === "reopen" && q.lostReason && q.lostReason !== "declined" && <strong> {t("editor.lostWhy")} {t(`loss.${q.lostReason}`)}.</strong>}
          {revisable && ` (${t("editor.revision")} ${q.rev ?? 0})`}
        </p>
      )}

      {q.request && (
        <section className="card space-y-2 border-c3" aria-labelledby="h-req" role="note">
          <h2 id="h-req" className="flex items-center gap-2 text-lg font-semibold">
            <Inbox size={20} aria-hidden className="text-c3" />
            {t(q.request.fromImport ? "photo.requestTitle" : q.request.fromFeed ? "feed.requestTitle" : "editor.requestTitle")}
          </h2>
          <p className="text-sm text-muted">{t(q.request.fromImport ? "photo.requestHint" : "editor.requestHint")}</p>
          <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            <div><dt className="inline text-muted">{t("editor.clientName")} : </dt><dd className="inline font-medium">{q.client.name}</dd></div>
            <div><dt className="inline text-muted">{t("editor.clientPhone")} : </dt><dd className="inline font-medium">{q.client.phone}</dd></div>
            {q.request.siteAddress && <div><dt className="inline text-muted">{t("editor.clientAddress")} : </dt><dd className="inline font-medium">{q.request.siteAddress}</dd></div>}
            {q.request.wantedDate && <div><dt className="inline text-muted">{t("req.wantedDate")} : </dt><dd className="inline font-medium">{q.request.wantedDate}</dd></div>}
          </dl>
          {q.request.message && <p className="max-h-48 overflow-y-auto whitespace-pre-line rounded-lg bg-surface-2 px-3 py-2 text-sm">{q.request.message}</p>}
          {q.request.postId && <RequestOrigin postId={q.request.postId} t={t} />}
          {q.request.intake?.auto && (
            <div className="space-y-1.5 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5 text-sm" role="note">
              <p className="font-semibold">{t("intake.checks")}</p>
              {q.request.intake.checks.length === 0 && <p className="text-muted">{t("intake.checksNone")}</p>}
              <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
                {groupChecks(q.request.intake.checks, q.lines).map((g) => <li key={g.keys}><strong>{g.marks.join(", ")}</strong> · {g.keys.split("|").map((k) => t(`intake.as.${k as "size"}`)).join(", ")}</li>)}
              </ul>
              {q.request.intake.unsupported.length > 0 && <p className="text-[13px]">{t("intake.unsupported")} : {q.request.intake.unsupported.join(", ")}.</p>}
              {q.request.intake.urgent && <p className="text-[13px] font-semibold text-warn">{t("intake.urgent")}</p>}
            </div>
          )}
        </section>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {directory && <ClientDirectory onPick={pickAccount} onClose={() => setDirectory(false)} />}
          <section className="card space-y-3 !p-4" aria-labelledby="h-client">
            <div className="flex items-center justify-between gap-3">
              <h2 id="h-client" className="text-base font-semibold">
                {t("editor.client")}
              </h2>
              {!editClient && !locked && clientReady && (
                <button type="button" className="btn-secondary !min-h-8 !px-2.5 text-xs" onClick={() => setEditClient(true)}>
                  <Pencil size={14} aria-hidden />
                  {t("editor.clientEdit")}
                </button>
              )}
              {editClient && (
                <button type="button" className={`${clientReady ? "btn-primary" : "btn-secondary"} !min-h-8 !px-3 text-xs`} onClick={() => setEditClient(false)}>
                  {clientReady ? <Check size={14} aria-hidden /> : <ChevronUp size={14} aria-hidden />}
                  {t(clientReady ? "editor.clientDone" : "editor.clientClose")}
                </button>
              )}
            </div>
            {editClient ? (
              <fieldset disabled={locked} className="m-0 min-w-0 space-y-4 border-0 p-0">
              <div>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink"><span aria-hidden className="h-4 w-1 rounded-full bg-primary" />{t("editor.groupClient")}</h3>
                {!q.clientId && (
                  <div className="mb-3 space-y-2">
                    {/* un seul choix : mes clients enregistrés, puis « chercher sur AluMg » en dernier */}
                    <div className="max-w-sm">
                      <Field htmlFor="ct-pick" label={t("ct.pick")}>
                        <Select id="ct-pick" searchable value="" onChange={(id) => (id === PLATFORM ? setDirectory(true) : pickContact(id))} options={[{ value: "", label: t("ct.pickNone") }, ...contacts.map((c) => ({
                          value: c.id, label: c.name, description: [c.phone, c.email].filter(Boolean).join(" · ") || undefined,
                          leading: <Avatar name={c.account?.name || c.name} src={c.account?.avatar ?? ""} size={32} round />,
                          meta: c.discount > 0 ? `−${c.discount} %` : undefined,
                        })), { value: PLATFORM, label: t("ct.searchMore"), leading: <Users size={18} aria-hidden className="text-primary" /> }]} />
                      </Field>
                    </div>
                    {q.client.accountId && (
                      <span className="inline-flex items-center gap-2 rounded-full bg-ok/15 px-3 py-1 text-xs font-semibold text-ok">
                        <UserCheck size={13} aria-hidden />{t("ct.accountLinked")}
                        <button type="button" className="underline" onClick={() => setClient({ accountId: undefined })}>{t("ct.unlink")}</button>
                      </span>
                    )}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field required htmlFor="cn" label={t("editor.clientName")}>
                    <input id="cn" className="input" autoComplete="name" maxLength={120} value={q.client.name} onChange={(e) => setClient({ name: e.target.value })} />
                  </Field>
                  <Field htmlFor="cp" label={t("editor.clientPhone")} error={q.client.phone.trim() !== "" && !isPhone(q.client.phone) ? t("auth.err.phone") : undefined}>
                    <input id="cp" className="input" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} placeholder="034 00 000 00" aria-invalid={q.client.phone.trim() !== "" && !isPhone(q.client.phone) || undefined} aria-describedby={q.client.phone.trim() !== "" && !isPhone(q.client.phone) ? "cp-error" : undefined} value={q.client.phone} onChange={(e) => setClient({ phone: e.target.value })} />
                  </Field>
                  <Field htmlFor="ce" label={t("editor.clientEmail")}>
                    <input id="ce" className="input" type="email" autoComplete="email" maxLength={160} title={t("editor.clientEmailHint")} placeholder={q.clientId ? "" : "client@exemple.mg"} value={q.client.email ?? ""} disabled={!!q.clientId} onChange={(e) => setClient({ email: e.target.value })} />
                  </Field>
                </div>
                {!q.clientId && <p className="mt-1.5 text-xs text-muted">{t("editor.clientEmailHint")}</p>}
              </div>
              <div>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink"><span aria-hidden className="h-4 w-1 rounded-full bg-primary" />{t("editor.groupSite")}</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field htmlFor="pj" label={t("editor.project")}>
                    <input id="pj" className="input" maxLength={200} value={q.project} onChange={(e) => setQ({ ...q, project: e.target.value })} />
                  </Field>
                  <Field htmlFor="ca" label={t("editor.clientAddress")}>
                    <input id="ca" className="input" maxLength={200} value={q.client.address} onChange={(e) => setClient({ address: e.target.value })} />
                  </Field>
                </div>
              </div>
              <div>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink"><span aria-hidden className="h-4 w-1 rounded-full bg-primary" />{t("editor.groupTerms")}</h3>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem] lg:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1.4fr)]">
                  <Field htmlFor="dl" label={t("editor.delay")}>
                    <>
                      <input id="dl" className="input" maxLength={120} placeholder={t("editor.delayPlaceholder")} value={q.delay} onChange={(e) => setQ({ ...q, delay: e.target.value })} />
                      {days > 0 && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                          {t("editor.delayEstimate").replace("{n}", String(days))}
                          <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setQ({ ...q, delay: t("editor.delayValue").replace("{n}", String(days)) })}>{t("editor.delayUse")}</button>
                        </p>
                      )}
                    </>
                  </Field>
                  <Field htmlFor="wr" label={t("svc.warranty")}>
                    <>
                    <input id="wr" className="input" type="number" inputMode="numeric" min={0} max={240} title={t("svc.warrantyHint")} value={q.warranty ?? ""} onChange={(e) => setQ({ ...q, warranty: e.target.value === "" ? undefined : Math.min(240, Math.max(0, Math.round(Number(e.target.value) || 0))) })} />
                    <label className="mt-1 flex items-center gap-2 text-xs text-muted"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={(q.warranty ?? 0) > 0} onChange={(e) => setQ({ ...q, warranty: e.target.checked ? 12 : undefined })} />{t("svc.warrantyShow")}</label>
                    </>
                  </Field>
                  <div className="sm:col-span-2 lg:col-span-1">
                    <Field htmlFor="nt" label={t("editor.notes")}>
                      <input id="nt" className="input" maxLength={600} value={q.notes} onChange={(e) => setQ({ ...q, notes: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </div>
            </fieldset>
            ) : !clientReady ? (
              <button type="button" disabled={locked} onClick={() => setEditClient(true)} className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-left text-sm text-muted hover:border-primary hover:text-ink">
                <Plus size={16} aria-hidden className="text-primary" />
                {t("editor.clientAdd")}
              </button>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <Avatar name={q.client.name} src="" size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate text-sm font-semibold">{q.client.name}</span>
                      {(q.clientId || linked) && <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 text-[11px] font-semibold text-ok"><UserCheck size={11} aria-hidden />{t("editor.clientLinked")}</span>}
                    </p>
                    <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-muted">
                      {q.client.phone && <a href={`tel:${q.client.phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1 hover:underline"><Phone size={12} aria-hidden />{q.client.phone}</a>}
                      {q.client.email && <span className="inline-flex items-center gap-1"><Mail size={12} aria-hidden />{q.client.email}</span>}
                    </p>
                  </div>
                </div>
                {!q.project.trim() && !locked && (
                  <button type="button" className="text-[13px] font-medium text-primary hover:underline" onClick={() => setEditClient(true)}>
                    + {t("editor.addSite")}
                  </button>
                )}
                {facts.length > 0 && (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-surface-2/50 px-3 py-2 text-[13px] md:grid-cols-4">
                    {facts.map(([k, v]) => (
                      <div key={k} className="min-w-0">
                        <dt className="text-[11px] uppercase tracking-wide text-muted">{k}</dt>
                        <dd className="truncate font-medium" title={v}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </section>

          <section className="space-y-4" aria-labelledby="h-lines">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="h-lines" className="text-lg font-semibold">
                {t("editor.lines")} <span className="text-sm font-normal text-muted">({q.lines.length})</span>
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {layout === "cards" && q.lines.length > 1 && (
                  <button type="button" className="btn-secondary !min-h-9 !px-3" onClick={() => setOpenIds(allOpen ? new Set() : new Set(q.lines.map((l) => l.id)))}>
                    <Rows3 size={15} aria-hidden />
                    {allOpen ? t("editor.collapseAll") : t("editor.expandAll")}
                  </button>
                )}
                <div role="group" aria-label={t("editor.layout")} className="flex gap-0.5 rounded-full border border-line bg-surface p-0.5">
                  {([["cards", LayoutGrid, "editor.viewCards"], ["table", Table2, "editor.viewTable"]] as const).map(([k, Icon, label]) => (
                    <button key={k} type="button" aria-pressed={layout === k} onClick={() => setLayout(k)} className={`flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${layout === k ? "bg-primary text-on-primary" : "text-muted hover:text-ink"}`}>
                      <Icon size={14} aria-hidden />
                      {t(label)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {!locked && <TwinsNotice t={t} lines={q.lines} onLines={(lines) => setQ((c) => ({ ...c, lines }))} onEdit={editLine} />}
            {layout === "table" ? (
              <LinesTable
                lines={q.lines}
                t={t}
                marks={marks}
                validIds={new Set(validLines.map((l) => l.id))}
                locked={locked}
                onEdit={(i) => {
                  setOpenIds(new Set([q.lines[i].id]));
                  setLayout("cards");
                  requestAnimationFrame(() => document.getElementById(`line-${q.lines[i].id}`)?.scrollIntoView({ block: "start" }));
                }}
                onDuplicate={(i) => duplicate(i)}
                onRemove={q.lines.length > 1 ? (i) => setQ({ ...q, lines: q.lines.filter((_, j) => j !== i) }) : undefined}
              />
            ) : (
              q.lines.map((l, i) => (
                <LineCard
                  key={l.id}
                  l={l}
                  i={i}
                  t={t}
                  settings={eff}
                  valid={valid(l)}
                  locked={locked}
                  mark={marks[i]}
                  quoteId={q.clientId && persisted ? q.id : undefined}
                  focused={focusId === l.id}
                  review={q.lineReviews?.[l.id]}
                  open={openIds.has(l.id)}
                  onToggle={() => toggleOpen(l.id)}
                  onChange={(p) => setLine(i, p)}
                  onRemove={q.lines.length > 1 ? () => setQ({ ...q, lines: q.lines.filter((_, j) => j !== i) }) : undefined}
                  onDuplicate={() => duplicate(i)}
                  onNeeds={() => openNeeds(l.id)}
                  num={num}
                />
              ))
            )}
            {!locked &&
              (picking || q.lines.length === 0 ? (
                <div data-tour="add-line" className="card space-y-3">
                  <WorkPicker onPick={addLine} onImport={IMPORT_ENABLED ? fromImport : undefined} />
                  {q.lines.length > 0 && <button type="button" className="btn-secondary w-full" onClick={() => setPicking(false)}>{t("dlg.cancel")}</button>}
                </div>
              ) : (
                <button type="button" data-tour="add-line" className="btn-secondary" onClick={() => setPicking(true)}>
                  + {t("editor.addLine")}
                </button>
              ))}
          </section>

          <ServicesEditor services={q.services ?? []} onChange={(services) => setQ((c) => ({ ...c, services }))} prices={settings.servicePrices} items={eff.market.items} t={t} locked={locked} />

          <fieldset disabled={locked} className="m-0 min-w-0 space-y-6 border-0 p-0">
            <ProfileNeeds lines={live} plan={plan} quoteId={persisted ? q.id : undefined} t={t} />
            <ClientMessage q={q} persisted={persisted} />
            {q.clientId && persisted && <QuoteDiscussion quoteId={q.id} me="menuisier" />}
          </fieldset>
        </div>

        <SummaryAside
          t={t}
          q={q}
          setQ={setQ}
          totals={{ discount, ht, tva, ttc }}
          margin={validLines.length ? margin : null}
          plan={plan}
          persisted={persisted}
          canAct={canAct}
          locked={locked}
          revisable={revisable}
          mode={mode}
          note={note}
          setNote={setNote}
          msg={msg}
          settings={settings}
          onNeeds={() => openNeeds()}
          onAct={act}
          onSubmit={submit}
          onNewVersion={newVersion}
        />
      </div>
    </div>
  );
}

// Ouvrages qui ont les mêmes points à vérifier : une seule ligne (« F-01, F-02, P-01 · Couleur à confirmer »).
function groupChecks(checks: { lineId: string; keys: string[] }[], lines: Line[]) {
  const marks = lineMarks(lines);
  const groups = new Map<string, string[]>();
  for (const c of checks) {
    const i = lines.findIndex((l) => l.id === c.lineId);
    if (i < 0) continue;
    const k = c.keys.join("|");
    groups.set(k, [...(groups.get(k) ?? []), marks[i]]);
  }
  return [...groups].map(([keys, m]) => ({ keys, marks: m }));
}
