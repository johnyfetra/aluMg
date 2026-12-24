"use client";
import { BadgePercent, Check, Copy, Link2, Mail, Pencil, Phone, Plus, Search, Trash2, UserCheck, UserX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { usePageSearch, useSearchItems } from "@/components/PageSearch";
import { mutate } from "swr";
import ChatButton from "@/components/ChatButton";
import { useConfirm } from "@/components/ConfirmDialog";
import { Avatar, Field } from "@/components/ui";
import { isPhone } from "@/lib/phone";
import { ApiError, request, useContacts, useProfile } from "@/lib/client";
import type { ContactView } from "@/lib/contacts";
import { useToast } from "@/components/Toast";
import { useI18n } from "@/lib/i18n";
import { errorText } from "@/lib/errors";

type Draft = { name: string; phone: string; email: string; note: string; discount: number };
const EMPTY: Draft = { name: "", phone: "", email: "", note: "", discount: 0 };

// Carnet de clients du menuisier : nom, téléphone, e-mail, compte AluMg ; un clic pour lui créer un devis ou lui écrire.
export default function ClientsPage() {
  const { t } = useI18n();
  const ask = useConfirm();
  const toast = useToast();
  const { data: list = [], isLoading } = useContacts();
  const { profile } = useProfile();
  const [q, setQ] = usePageSearch(t("ct.search"), { scope: "clients" });
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useSearchItems(list.map((c) => ({ id: c.id, title: c.name, sub: [c.phone, c.email].filter(Boolean).join(" · ") })));
  const shown = list.filter((c) => !q.trim() || `${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const origin = typeof location === "undefined" ? "" : location.origin;
  const requestLink = profile ? `${origin}/espace-client/nouvelle?menuisier=${profile.slug}` : "";

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      toast.success(t("toast.linkCopied"), t("toast.linkCopiedText"));
      setTimeout(() => setCopied(""), 2000);
    } catch {
      /* presse-papiers indisponible : le texte reste visible à l'écran */
    }
  };
  const open = (c?: ContactView) => {
    setError("");
    setEditing(c ? c.id : "new");
    setDraft(c ? { name: c.name, phone: c.phone, email: c.email, note: c.note, discount: c.discount } : EMPTY);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (draft.phone.trim() && !isPhone(draft.phone)) return; // message sous le champ
    try {
      await (editing === "new" ? request("POST", "/api/contacts", draft) : request("PUT", `/api/contacts/${editing}`, draft));
      await mutate("/api/contacts");
      toast.success(t("toast.contactSaved"), draft.discount > 0 ? `${draft.name} · ${t("ct.discount")} ${draft.discount} %` : draft.name);
      setEditing(null);
    } catch (err) {
      setError(err instanceof ApiError ? t("ct.error") : errorText(err, t));
    }
  };
  const remove = async (c: ContactView) => {
    if (!(await ask({ message: t("ct.confirmDelete"), tone: "danger", confirmLabel: t("ct.delete") }))) return;
    await request("DELETE", `/api/contacts/${c.id}`);
    await mutate("/api/contacts");
    toast.success(t("toast.contactDeleted"), c.name);
  };

  const form = (
    <form onSubmit={save} className="card space-y-3 border-primary/40">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field required htmlFor="ct-n" label={t("ct.name")}>
          <input id="ct-n" className="input" required maxLength={120} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field htmlFor="ct-p" label={t("ct.phone")} error={draft.phone.trim() !== "" && !isPhone(draft.phone) ? t("auth.err.phone") : undefined}>
          <input id="ct-p" className="input" type="tel" inputMode="tel" maxLength={40} placeholder="034 00 000 00" aria-invalid={draft.phone.trim() !== "" && !isPhone(draft.phone) || undefined} aria-describedby={draft.phone.trim() !== "" && !isPhone(draft.phone) ? "ct-p-error" : undefined} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
        </Field>
        <Field htmlFor="ct-e" label={t("ct.email")}>
          <input id="ct-e" className="input" type="email" maxLength={160} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
        </Field>
      </div>
      <Field htmlFor="ct-o" label={t("ct.note")}>
        <input id="ct-o" className="input" maxLength={500} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
      </Field>
      <Field htmlFor="ct-d" label={t("ct.discount")} hint={t("ct.discountHint")}>
        <input id="ct-d" className="input" type="number" inputMode="numeric" min={0} max={100} value={draft.discount || ""} placeholder="0" onChange={(e) => setDraft({ ...draft, discount: Math.min(100, Math.max(0, Math.round(Number(e.target.value)) || 0)) })} />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary">{t("ct.save")}</button>
        <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>{t("ct.cancel")}</button>
      </div>
    </form>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("ct.title")}</h1>
          <p className="max-w-2xl text-sm text-muted">{t("ct.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {requestLink && (
            <button type="button" className="btn-secondary" onClick={() => copy("link", requestLink)}>
              {copied === "link" ? <Check size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
              {copied === "link" ? t("ct.copied") : t("ct.copyLink")}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={() => open()}>
            <Plus size={16} aria-hidden />
            {t("ct.add")}
          </button>
        </div>
      </div>
      <p className="-mt-3 text-xs text-muted">{t("ct.linkHint")}</p>

      {editing === "new" && form}

      <div className="relative max-w-md lg:hidden">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input !pl-9" type="search" aria-label={t("ct.search")} placeholder={t("ct.search")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {!isLoading && list.length === 0 && editing !== "new" && <p className="card py-10 text-center text-muted">{t("ct.empty")}</p>}

      <ul className="grid gap-3 lg:grid-cols-2">
        {shown.map((c) =>
          editing === c.id ? (
            <li key={c.id} className="lg:col-span-2">{form}</li>
          ) : (
            <li key={c.id} className="card flex flex-col gap-3 !p-4">
              <div className="flex items-start gap-3">
                <Avatar name={c.account?.name || c.name} src={c.account?.avatar ?? ""} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className="truncate">{c.name}</span>
                    {c.discount > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-xs font-semibold text-primary"><BadgePercent size={12} aria-hidden />−{c.discount} %</span>}
                    {c.account ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 text-xs font-semibold text-ok"><UserCheck size={12} aria-hidden />{t("ct.account")}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted"><UserX size={12} aria-hidden />{t("ct.noAccount")}</span>
                    )}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted">
                    {c.phone && <a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1 hover:underline"><Phone size={13} aria-hidden />{c.phone}</a>}
                    {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:underline"><Mail size={13} aria-hidden />{c.email}</a>}
                    <span>{c.quotes} {t("ct.quotes")}</span>
                  </p>
                  {c.note && <p className="mt-1 text-sm">{c.note}</p>}
                  {!c.account && c.email && <p className="mt-1 text-xs text-muted">{t("ct.noAccountHint")}</p>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/devis/nouveau?contact=${c.id}`} className="btn-primary !min-h-9 !px-3 text-xs">
                  <Plus size={14} aria-hidden />
                  {t("ct.newQuote")}
                </Link>
                {c.account && c.quotes > 0 && <ChatButton target={{ client: c.account.id }} label={t("ct.write")} className="btn-chat btn-chat-sm" />}
                {!c.account && c.email && (
                  <button type="button" className="btn-secondary !min-h-9 !px-3 text-xs" onClick={() => copy(c.id, `${t("ct.invite")} ${origin}/inscription?role=client`)}>
                    {copied === c.id ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                    {copied === c.id ? t("ct.copied") : t("ct.copyInvite")}
                  </button>
                )}
                <button type="button" className="btn-secondary !min-h-9 !px-3 text-xs" onClick={() => open(c)}><Pencil size={14} aria-hidden />{t("ct.edit")}</button>
                <button type="button" className="btn-danger !min-h-9 !px-3 text-xs" onClick={() => remove(c)} aria-label={`${t("ct.delete")} ${c.name}`}><Trash2 size={14} aria-hidden /></button>
              </div>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
