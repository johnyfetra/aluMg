"use client";
import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { usePost } from "@/lib/client";
import type { T } from "@/lib/i18n";
import RequestItems from "./RequestItems";

// Site : la demande du fil d'où vient le devis (ouvrages, photos, fichier de mesures), relue depuis le fil, et un lien vers elle.
export default function RequestOrigin({ postId, t }: { postId: string; t: T }) {
  const { data: post } = usePost(postId);
  if (!post) return null;
  return (
    <div className="space-y-2">
      <RequestItems items={post.items} files={post.attachments} t={t} file={(a) => (
        <a href={`/api/feed/files/${a.id}`} target="_blank" rel="noopener" className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2">
          {a.mime.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/feed/files/${a.id}`} alt="" className="size-10 rounded object-cover" />
          ) : <FileText size={16} aria-hidden className="text-danger" />}
          <span className="max-w-48 truncate">{a.name}</span>
        </a>
      )} />
      <Link href={`/fil?post=${postId}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"><ExternalLink size={14} aria-hidden />{t("req.openPost")}</Link>
    </div>
  );
}
