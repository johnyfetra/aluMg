"use client";
import { Copy, Download, KeyRound, ShieldCheck } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import useSWR from "swr";
import { Field } from "@/components/ui";
import { ApiError, fetcher, request, useSession } from "@/lib/client";
import { useI18n } from "@/lib/i18n";

type State = { enrolled: true; done: boolean } | { enrolled: false; done: boolean; secret: string; uri: string; qr: string };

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
  const [useBackup, setUseBackup] = useState(false);
  const [backup, setBackup] = useState<string[] | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await request<{ backup?: string[] }>("POST", "/api/auth/mfa", { code });
      if (r.backup) setBackup(r.backup); // activation : les codes de secours s'affichent une seule fois avant d'entrer
      else onDone();
    } catch (x) {
      setErr(t(x instanceof ApiError && x.code === "too_many_requests" ? "admin.mfa.tooMany" : "admin.mfa.bad"));
      setCode("");
    } finally {
      setBusy(false);
    }
  };
  if (backup) return <BackupCodes codes={backup} onDone={onDone} />;
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-4 py-10">
      <form onSubmit={submit} className="card w-full space-y-4">
        <h1 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck size={22} aria-hidden className="text-primary" />{t("admin.mfa.title")}</h1>
        {data && !data.enrolled && (
          <div className="space-y-3 text-sm">
            <p>{t("admin.mfa.setup")}</p>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                {t("admin.mfa.scan")}
                {/* eslint-disable-next-line @next/next/no-img-element -- QR code SVG fait sur le serveur */}
                <img src={`data:image/svg+xml;utf8,${encodeURIComponent(data.qr)}`} alt={t("admin.mfa.qrAlt")} width={200} height={200} className="mx-auto mt-2 rounded-lg bg-white" />
              </li>
              <li>
                {t("admin.mfa.step1")} {t("admin.mfa.step2")}
                <code className="mt-1 block select-all break-all rounded-lg bg-surface-2 px-3 py-2 font-mono text-base tracking-wider">{data.secret.match(/.{1,4}/g)?.join(" ")}</code>
                <a href={data.uri} className="mt-1 inline-block text-primary underline">{t("admin.mfa.openApp")}</a>
              </li>
              <li>{t("admin.mfa.step3")}</li>
            </ol>
          </div>
        )}
        {data?.enrolled && <p className="text-sm text-muted">{t(useBackup ? "admin.mfa.enterBackup" : "admin.mfa.enter")}</p>}
        {useBackup ? (
          <Field htmlFor="mfa-code" label={t("admin.mfa.backupCode")} error={err || undefined}>
            <input id="mfa-code" className="input text-center font-mono text-xl tracking-widest" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={11} required autoFocus placeholder="abcde-fghij" value={code} onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z2-7-]/g, "").slice(0, 11))} />
          </Field>
        ) : (
          <Field htmlFor="mfa-code" label={t("admin.mfa.code")} error={err || undefined}>
            <input id="mfa-code" className="input text-center font-mono text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          </Field>
        )}
        <button type="submit" className="btn-primary w-full" disabled={busy || code.replace("-", "").length !== (useBackup ? 10 : 6)}>{t("admin.mfa.submit")}</button>
        {data?.enrolled && (
          <button type="button" className="text-sm text-primary underline" onClick={() => { setUseBackup(!useBackup); setCode(""); setErr(""); }}>
            {t(useBackup ? "admin.mfa.useApp" : "admin.mfa.useBackup")}
          </button>
        )}
        <p className="text-xs text-muted">{t("admin.mfa.lost")}</p>
      </form>
    </main>
  );
}

// Montrés une seule fois, juste après l'activation : seule leur empreinte est gardée sur le serveur.
function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const text = `AluMg — ${t("admin.mfa.backupTitle")}\n\n${codes.join("\n")}\n`;
  const copy = async () => {
    await navigator.clipboard.writeText(text).then(() => setCopied(true), () => {});
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = "alumg-codes-de-secours.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-4 py-10">
      <div className="card w-full space-y-4">
        <h1 className="flex items-center gap-2 text-xl font-bold"><KeyRound size={22} aria-hidden className="text-primary" />{t("admin.mfa.backupTitle")}</h1>
        <p className="text-sm">{t("admin.mfa.backupHelp")}</p>
        <ul className="grid grid-cols-2 gap-2 rounded-lg bg-surface-2 p-3 font-mono text-base">
          {codes.map((c) => <li key={c} className="select-all text-center">{c}</li>)}
        </ul>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={() => void copy()}><Copy size={16} aria-hidden />{t(copied ? "admin.mfa.copied" : "admin.mfa.copy")}</button>
          <button type="button" className="btn-secondary flex-1" onClick={download}><Download size={16} aria-hidden />{t("admin.mfa.download")}</button>
        </div>
        <button type="button" className="btn-primary w-full" onClick={onDone}>{t("admin.mfa.backupDone")}</button>
      </div>
    </main>
  );
}
