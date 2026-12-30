"use client";
import { Camera, FileUp, Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { IMPORT_ACCEPT, IMPORT_MAX } from "@/lib/import-draft";

// Zone d'import de la demande du client : glisser-déposer ou bouton (tous formats), photo directe sur téléphone, formats et étapes affichés.
// Les vrais champs fichier restent dans la zone : clavier et lecteurs d'écran fonctionnent.
export default function ImportZone({ onFile }: { onFile: (f: File) => Promise<void> }) {
  const { t } = useI18n();
  const id = useId();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const take = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f || busy) return;
    setBusy(true);
    try {
      await onFile(f);
    } finally {
      setBusy(false);
    }
  };
  const btn = "btn-secondary !min-h-10 cursor-pointer focus-within:ring-2 focus-within:ring-primary";
  return (
    <section
      aria-labelledby={`${id}-t`}
      aria-busy={busy}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}
      className={`space-y-3 rounded-2xl border-2 border-dashed p-4 text-center transition-colors sm:p-5 ${over ? "border-primary bg-primary/10" : "border-primary/35 bg-primary/5"}`}
    >
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary/15 text-primary">{busy ? <Loader2 size={24} className="animate-spin" aria-hidden /> : <FileUp size={24} aria-hidden />}</span>
      <div>
        <h3 id={`${id}-t`} className="font-semibold">{t(busy ? "photo.reading" : "photo.title")}</h3>
        <p className="mx-auto max-w-md text-xs text-muted">{t("photo.hint")}</p>
      </div>
      {!busy && (
        <div className="flex flex-wrap justify-center gap-2">
          <label className={btn}>
            <FileUp size={16} aria-hidden />
            {t("photo.pick")}
            <input type="file" accept={IMPORT_ACCEPT} className="sr-only" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
          </label>
          <label className={`${btn} sm:hidden`}>
            <Camera size={16} aria-hidden />
            {t("photo.camera")}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void take(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
      )}
      <p className="text-[11px] text-muted">{t("photo.formats").replace("{max}", String(IMPORT_MAX / 1e6).replace(".", ","))}</p>
      <ol className="mx-auto flex max-w-md flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] font-medium text-muted">
        {(["photo.step1", "photo.step2", "photo.step3"] as const).map((k, i) => <li key={k}><span className="mr-1 inline-grid size-4 place-items-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">{i + 1}</span>{t(k)}</li>)}
      </ol>
    </section>
  );
}
