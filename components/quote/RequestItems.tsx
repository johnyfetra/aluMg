"use client";
import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { itemChips } from "@/components/feed/describe";
import type { AttachmentView, PostItem } from "@/lib/feed-model";
import type { T } from "@/lib/i18n";

// Demande d'origine du client dans la page du devis : ouvrages tels qu'il les a décrits et fichiers joints (mesures, photos),
// pour chiffrer sans rechercher la demande dans le fil. Partagé par le site et l'application ; chacun fournit l'ouverture d'un fichier.
export default function RequestItems({ items, files, t, file }: { items: PostItem[]; files: AttachmentView[]; t: T; file: (a: AttachmentView) => ReactNode }) {
  const works = items.filter((i) => Object.keys(i).length > 0);
  if (!works.length && !files.length) return null;
  return (
    <div className="space-y-2">
      {works.length > 0 && (
        <ol className="space-y-1">
          {works.map((i, n) => (
            <li key={n} className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="w-6 shrink-0 text-xs font-semibold text-muted">{n + 1}.</span>
              {itemChips(i, t).map((c, k) => <span key={k} className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{c}</span>)}
            </li>
          ))}
        </ol>
      )}
      {files.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted">{t("req.files")}</p>
          <ul className="flex flex-wrap gap-2">{files.map((a) => <li key={a.id}>{file(a)}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export const FileChip = ({ a }: { a: AttachmentView }) => (
  <span className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium"><FileText size={16} aria-hidden className="text-danger" />{a.name}</span>
);
