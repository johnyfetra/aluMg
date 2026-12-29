"use client";
import { Capacitor } from "@capacitor/core";
import { ArrowLeft, Link2, MessageCircle, PenLine, Printer, Share2 } from "lucide-react";
import { useState } from "react";
import QuotePaper from "@/components/QuotePaper";
import { useConfirm } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import { useI18n } from "@/lib/i18n";
import { type Quote, type Settings, lineSchema } from "@/lib/model";
import { normalizePhone } from "@/lib/phone";
import { syncQuote } from "../lib/account";
import { go, href } from "../lib/route";
import { sharePdf, sharePdfWhatsApp } from "../lib/share";
import ZoomBox from "./ZoomBox";

// Aperçu du devis tel qu'il sera imprimé, puis PDF envoyé par la feuille de partage d'Android (WhatsApp, e-mail…).
export default function Preview({ quote, settings }: { quote: Quote; settings: Settings }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const q = { ...quote, lines: quote.lines.filter((l) => lineSchema.safeParse(l).success) };
  const pdf = async (send: typeof sharePdf = sharePdf) => {
    setBusy(true);
    try {
      const { buildQuotePdf } = await import("@/lib/pdf");
      await send(await buildQuotePdf(q, settings, t, locale), `${q.number}.pdf`, `${t("editor.titleEdit")} ${q.number}`);
    } catch (e) {
      // l'utilisateur qui ferme la feuille de partage n'est pas une erreur
      if (!String(e).includes("cancel")) toast.error(t("toast.errorTitle"), t("toast.errorText"));
    } finally {
      setBusy(false);
    }
  };
  // lien du devis pour le client : synchronisé avec le compte (internet requis), puis envoyé par WhatsApp au numéro du client s'il est connu
  const ask = useConfirm();
  const answer = !!quote.request?.postId; // réponse à une demande du fil : le site l'envoie au client dans sa demande
  const link = async () => {
    setBusy(true);
    try {
      const { url, sent } = await syncQuote(quote, settings);
      if (sent || (answer && !q.client.phone)) {
        toast.success(t(sent ? "app.sync.sent" : "app.sync.done"), sent ? t("app.sync.sentText") : url);
        return;
      }
      const text = `${t("msg.clientHello")} ${q.client.name.trim()}, ${t("share.msg")} ${url}`.replace(/\s+/g, " ");
      const phone = (normalizePhone(q.client.phone) ?? "").replace(/\D/g, "");
      const a = Object.assign(document.createElement("a"), { href: `https://wa.me/${phone}?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener" });
      a.click(); // même chemin qu'un lien : Capacitor ouvre WhatsApp
      toast.success(t("app.sync.done"), url);
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      if (code === "no_account") {
        if (await ask({ title: t("app.sync.title"), message: t("app.sync.needAccount"), confirmLabel: t("app.login.submit") })) go("connexion");
      } else toast.error(t("toast.errorTitle"), t(code === "offline" ? "app.login.err.offline" : code === "locked" ? "app.sync.locked" : code === "incomplete" ? "app.sync.incomplete" : "toast.errorText"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <a href={href("devis", { id: q.id })} className="btn-secondary !min-h-10 !px-2.5" aria-label={t("common.back")}>
          <ArrowLeft size={18} aria-hidden />
        </a>
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{q.number}</h1>
        {/* iOS : pas d'impression dans le WebView, la feuille de partage du PDF propose « Imprimer » */}
        {Capacitor.getPlatform() !== "ios" && (
          <button type="button" className="btn-secondary !min-h-10 !px-2.5" onClick={() => window.print()} aria-label={t("app.print")} title={t("app.print")}>
            <Printer size={18} aria-hidden />
          </button>
        )}
        <button type="button" className="btn-secondary !min-h-10 !px-2.5" disabled={busy} onClick={() => pdf()} aria-label={t("app.sharePdf")} title={t("app.sharePdf")}>
          <Share2 size={18} aria-hidden />
        </button>
        <button type="button" className="btn-primary !min-h-10 !bg-[#25D366] !text-white" disabled={busy} onClick={() => pdf(sharePdfWhatsApp)}>
          <MessageCircle size={16} aria-hidden />
          WhatsApp
        </button>
      </div>
      <div className="card space-y-2">
        <button type="button" className="btn-primary !min-h-12 w-full" disabled={busy} onClick={link}>
          <Link2 size={18} aria-hidden />
          {t(answer ? "app.sync.answer" : "app.sync.share")}
        </button>
        <p className="text-xs text-muted">{t(answer ? "app.sync.answerHint" : "app.sync.hint")}</p>
      </div>
      <a href={href("profil")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
        <PenLine size={15} aria-hidden />
        {t("app.editHeader")}
      </a>
      <ZoomBox>
        <QuotePaper q={q} s={settings} t={t} locale={locale} />
      </ZoomBox>
    </div>
  );
}
