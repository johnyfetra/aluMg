"use client";
import { UserCheck, UserPlus } from "lucide-react";
import { mutate } from "swr";
import { request, useAcquaintance } from "@/lib/client";
import type { T } from "@/lib/i18n";

export default function AcquaintButton({ userId, t }: { userId: string; t: T }) {
  const { data, mutate: refresh } = useAcquaintance(userId);
  const state = data?.state;
  if (!state) return null;
  const act = async (method: "POST" | "DELETE") => {
    await refresh(request<{ state: typeof state }>(method, `/api/acquaintances/${userId}`), { revalidate: false });
    await mutate("/api/acquaintances");
  };
  if (state === "known") return <button type="button" onClick={() => void act("DELETE")} className="flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-ok hover:bg-surface-2" title={t("acq.remove")}><UserCheck size={14} aria-hidden />{t("acq.known")}</button>;
  if (state === "sent") return <button type="button" onClick={() => void act("DELETE")} className="min-h-8 rounded-full px-2.5 text-xs font-medium text-muted hover:bg-surface-2" title={t("acq.remove")}>{t("acq.sent")}</button>;
  return (
    <button type="button" onClick={() => void act("POST")} className="flex min-h-8 items-center gap-1 rounded-full border border-primary/40 px-2.5 text-xs font-semibold text-primary hover:bg-primary/10">
      <UserPlus size={14} aria-hidden />
      {state === "received" ? t("acq.accept") : t("acq.meet")}
    </button>
  );
}
