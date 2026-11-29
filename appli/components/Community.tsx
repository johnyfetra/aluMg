"use client";
import { MessageCircle, Send } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { useI18n } from "@/lib/i18n";
import { SUPPORT_PHONE_DISPLAY, supportUrl } from "@/lib/support";
import { sendToTeam, useAccount } from "../lib/account";

// Messenger : conversation directe avec la page Facebook d'AluMg (m.me suivi de l'identifiant de la page) ; en dur, l'application marche hors ligne.
const MESSENGER = "https://m.me/61595904374968";

// Contacter AluMg : message écrit dans l'app (compte connecté, lu dans l'administration), Messenger, WhatsApp.
export default function Community() {
  const { t } = useI18n();
  const toast = useToast();
  const saved = useAccount();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const row = "card flex items-center gap-3 !p-3.5 active:scale-[0.99]";

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await sendToTeam(text.trim());
    setBusy(false);
    if (ok) {
      setText("");
      toast.success(t("app.contact.sent"), t("app.contact.sentText"));
    } else toast.error(t("toast.errorTitle"), t("app.contact.failed"));
  };

  return (
    <div className="space-y-2">
      {saved && (
        <form onSubmit={send} className="card space-y-3 !p-3.5">
          <label htmlFor="app-msg" className="block font-semibold">{t("app.contact.title")}</label>
          <textarea id="app-msg" className="input min-h-20" required minLength={2} maxLength={2000} placeholder={t("app.contact.placeholder")} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn-primary w-full" disabled={busy || text.trim().length < 2}>
            <Send size={16} aria-hidden />
            {t("app.contact.send")}
          </button>
        </form>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <a href={MESSENGER} target="_blank" rel="noopener" className={row}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#0084ff] text-white"><MessageCircle size={18} aria-hidden /></span>
          <span className="min-w-0"><span className="block font-semibold">{t("app.messenger")}</span><span className="block text-xs text-muted">{t("app.messengerSub")}</span></span>
        </a>
        <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener" className={row}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#25D366] text-white"><MessageCircle size={18} aria-hidden /></span>
          <span className="min-w-0"><span className="block font-semibold">{t("support.contact")}</span><span className="block text-xs text-muted">{t("support.via")} · {SUPPORT_PHONE_DISPLAY}</span></span>
        </a>
      </div>
    </div>
  );
}
