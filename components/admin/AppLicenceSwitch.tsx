"use client";
import { useState } from "react";
import useSWR from "swr";
import { useToast } from "@/components/Toast";
import { Choice, Field, Switch } from "@/components/ui";
import { fetcher, request } from "@/lib/client";
import { DATE_LOCALE, useI18n } from "@/lib/i18n";

type Config = { on: boolean; days: number; startsAt: string | null };
const DAY = 864e5;

// Licence de l'application AluMg Devis : éteinte, l'app est gratuite sans limite et ne connaît aucune date d'expiration ;
// allumée, chaque téléphone reçoit sa date de fin d'essai (durée et début réglés ici) dès qu'il se connecte, puis l'abonnement est demandé.
export default function AppLicenceSwitch() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { data, mutate } = useSWR<Config>("/api/admin/app-licence", fetcher);
  const [days, setDays] = useState<string | null>(null); // saisie en cours, enregistrée à la sortie du champ
  const change = async (patch: Partial<Config>) => {
    if (!data) return;
    try {
      await mutate(request<Config>("PATCH", "/api/admin/app-licence", patch), { optimisticData: { ...data, ...patch }, rollbackOnError: true });
      if (!("on" in patch)) toast.success(t("admin.licence.saved"));
    } catch {
      toast.error(t("toast.errorTitle"), t("admin.licence.failed"));
    }
  };
  const commitDays = () => {
    const n = Math.round(Number(days));
    if (days !== null && n >= 1 && n <= 365 && n !== data?.days) void change({ days: n });
    setDays(null);
  };
  const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(DATE_LOCALE[locale], { dateStyle: "long" });
  const end = data?.startsAt ? new Date(Date.parse(`${data.startsAt}T00:00:00`) + data.days * DAY).toISOString().slice(0, 10) : "";
  const start = !data?.startsAt ? t("admin.licence.fromFirst") : t("admin.licence.fromDate").replace("{date}", fmt(data.startsAt)).replace("{end}", fmt(end));
  return (
    <section className="card space-y-4 !p-4">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{t("admin.licence.title")}</h2>
          <p className="text-sm text-muted">{data?.on ? t("admin.licence.on").replace("{days}", String(data.days)).replace("{start}", start) : t("admin.licence.off")}</p>
        </div>
        <Switch checked={!!data?.on} onChange={(on) => change({ on })} label={t("admin.licence.title")} disabled={!data} />
      </div>
      {data && (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-line pt-4">
          <Field htmlFor="lic-days" label={t("admin.licence.days")}>
            <input id="lic-days" type="number" inputMode="numeric" min={1} max={365} className="input !w-28" value={days ?? data.days} onChange={(e) => setDays(e.target.value)} onBlur={commitDays} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
          </Field>
          <Choice dense name="lic-start" legend={t("admin.licence.start")} value={data.startsAt ? "date" : "first"} options={[{ value: "first", label: t("admin.licence.startFirst") }, { value: "date", label: t("admin.licence.startDate") }]} onChange={(v) => change({ startsAt: v === "first" ? null : (data.startsAt ?? new Date().toISOString().slice(0, 10)) })} /* date du jour lue au clic : jamais pendant le rendu (prérendu) */ />
          {data.startsAt && (
            <Field htmlFor="lic-date" label={t("admin.licence.startDate")}>
              <input id="lic-date" type="date" className="input !w-44" value={data.startsAt} onChange={(e) => e.target.value && change({ startsAt: e.target.value })} />
            </Field>
          )}
        </div>
      )}
    </section>
  );
}
