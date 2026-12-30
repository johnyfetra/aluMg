"use client";
import { LoadingState, ErrorState } from "@/components/Feedback";
import { Check } from "lucide-react";
import { useState } from "react";
import CatalogEditor from "@/components/CatalogEditor";
import { useSaveGuard } from "@/components/useLeaveGuard";
import { useSettings } from "@/lib/client";
import { useToast } from "@/components/Toast";
import { useI18n } from "@/lib/i18n";
import type { Market, Settings } from "@/lib/model";

export default function SuppliersPage() {
  const { settings, error, retry } = useSettings();
  return error ? <ErrorState error={error} retry={retry} /> : settings ? <Form initial={settings} /> : <LoadingState />;
}

// Menu « Fournisseurs » : le catalogue général du menuisier, utilisé par tous ses devis tant qu'un devis n'a pas son propre catalogue.
function Form({ initial }: { initial: Settings }) {
  const { t } = useI18n();
  const { save } = useSettings();
  const [m, setM] = useState<Market>(initial.market);
  const toast = useToast();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify(m) !== JSON.stringify(initial.market);

  const [draft, setDraft] = useState(false); // série ouverte avec des changements pas encore ajoutés au catalogue
  const persist = async (market: Market) => {
    try {
      await save({ ...initial, market });
      setMsg(null);
      toast.success(t("toast.catalogSaved"), t("market.saved"));
      return true;
    } catch {
      setMsg({ ok: false, text: t("common.error") });
      toast.error(t("toast.errorTitle"), t("toast.errorText"));
      return false;
    }
  };
  useSaveGuard(dirty, () => persist(m), draft);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void persist(m);
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">{t("market.title")}</h1>
          <p className="max-w-3xl text-sm text-muted">{t("market.hint")}</p>
        </div>
        <div className="flex items-center gap-3">
          <p role="status" className={`text-sm font-medium ${msg?.ok ? "text-ok" : "text-danger"}`}>
            {msg?.ok && <Check size={15} aria-hidden className="mr-1 inline" />}
            {msg?.text}
          </p>
          <button type="submit" className="btn-primary" disabled={!dirty}>
            {t("settings.save")}
          </button>
        </div>
      </div>
      <CatalogEditor market={m} onChange={setM} onItemSaved={(next) => void persist(next)} onDraft={setDraft} t={t} />
    </form>
  );
}
