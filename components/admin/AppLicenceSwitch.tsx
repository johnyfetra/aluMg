"use client";
import useSWR from "swr";
import { useToast } from "@/components/Toast";
import { Switch } from "@/components/ui";
import { fetcher, request } from "@/lib/client";
import { useI18n } from "@/lib/i18n";

// Interrupteur de licence de l'application AluMg Devis : éteint, l'app est gratuite sans limite ; allumé, chaque téléphone a un mois d'essai dès qu'il se connecte, puis l'abonnement est demandé.
export default function AppLicenceSwitch() {
  const { t } = useI18n();
  const toast = useToast();
  const { data, mutate } = useSWR<{ on: boolean }>("/api/admin/app-licence", fetcher);
  const change = async (on: boolean) => {
    try {
      await mutate(request<{ on: boolean }>("PATCH", "/api/admin/app-licence", { on }), { optimisticData: { on }, rollbackOnError: true });
    } catch {
      toast.error(t("toast.errorTitle"), t("admin.licence.failed"));
    }
  };
  return (
    <section className="card flex items-center gap-4 !p-4">
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold">{t("admin.licence.title")}</h2>
        <p className="text-sm text-muted">{t(data?.on ? "admin.licence.on" : "admin.licence.off")}</p>
      </div>
      <Switch checked={!!data?.on} onChange={change} label={t("admin.licence.title")} disabled={!data} />
    </section>
  );
}
