"use client";
import { ShieldCheck } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import useSWR from "swr";
import { Field } from "@/components/ui";
import { ApiError, fetcher, request, useSession } from "@/lib/client";
import { useI18n } from "@/lib/i18n";

type State = { enrolled: true; done: boolean } | { enrolled: false; done: boolean; secret: string; uri: string };

// Administration : tant que le second facteur n'est pas validé sur cette session, l'écran du code remplace les pages
// (les routes /api/admin répondent de toute façon 403 « mfa_required », voir requireAdmin).
export default function MfaGate({ children }: { children: ReactNode }) {
  const { data: me, mutate: refresh } = useSession();
  const need = me?.role === "admin" && !me.mfa;
  if (!need) return children;
  return <MfaScreen onDone={() => void refresh()} />;
}

function MfaScreen({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const { data } = useSWR<State>("/api/auth/mfa", fetcher, { revalidateOnFocus: false });
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await request("POST", "/api/auth/mfa", { code });
      onDone();
    } catch (x) {
      setErr(t(x instanceof ApiError && x.code === "too_many_requests" ? "admin.mfa.tooMany" : "admin.mfa.bad"));
      setCode("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-4 py-10">
      <form onSubmit={submit} className="card w-full space-y-4">
        <h1 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck size={22} aria-hidden className="text-primary" />{t("admin.mfa.title")}</h1>
        {data && !data.enrolled && (
          <div className="space-y-3 text-sm">
            <p>{t("admin.mfa.setup")}</p>
            <ol className="list-decimal space-y-2 pl-5">
              <li>{t("admin.mfa.step1")}</li>
              <li>
                {t("admin.mfa.step2")}
                <code className="mt-1 block select-all break-all rounded-lg bg-surface-2 px-3 py-2 font-mono text-base tracking-wider">{data.secret.match(/.{1,4}/g)?.join(" ")}</code>
                <a href={data.uri} className="mt-1 inline-block text-primary underline">{t("admin.mfa.openApp")}</a>
              </li>
              <li>{t("admin.mfa.step3")}</li>
            </ol>
          </div>
        )}
        {data?.enrolled && <p className="text-sm text-muted">{t("admin.mfa.enter")}</p>}
        <Field htmlFor="mfa-code" label={t("admin.mfa.code")} error={err || undefined}>
          <input id="mfa-code" className="input text-center font-mono text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </Field>
        <button type="submit" className="btn-primary w-full" disabled={busy || code.length !== 6}>{t("admin.mfa.submit")}</button>
        <p className="text-xs text-muted">{t("admin.mfa.lost")}</p>
      </form>
    </main>
  );
}
