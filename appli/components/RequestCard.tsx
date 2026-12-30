"use client";
import { Inbox } from "lucide-react";
import { useEffect, useState } from "react";
import RequestItems, { FileChip } from "@/components/quote/RequestItems";
import type { PostDetail } from "@/lib/feed-model";
import { useI18n } from "@/lib/i18n";
import type { QuoteRequest } from "@/lib/model";
import { loadPost } from "../lib/feed";
import { Photo } from "./FeedScreen";

// Demande du client dans le devis de l'application : son message, et avec du réseau ses ouvrages et fichiers (photos, mesures).
export default function RequestCard({ request }: { request: QuoteRequest }) {
  const { t } = useI18n();
  const [post, setPost] = useState<PostDetail | null>(null);
  useEffect(() => {
    if (request.postId) loadPost(request.postId).then(setPost, () => {}); // hors ligne : le message gardé dans le devis suffit
  }, [request.postId]);
  if (!request.message && !post) return null;
  return (
    <section className="card space-y-2 !p-4" aria-labelledby="h-req">
      <h2 id="h-req" className="flex items-center gap-2 font-semibold"><Inbox size={18} aria-hidden className="text-c3" />{t("req.client")}</h2>
      {request.message && <p className="max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-surface-2 px-3 py-2 text-sm">{request.message}</p>}
      {post && (
        <RequestItems items={post.items} files={post.attachments} t={t} file={(a) => (a.mime.startsWith("image/") ? <span className="block w-24 overflow-hidden rounded-lg"><Photo id={a.id} mime={a.mime} name={a.name} single={false} /></span> : <FileChip a={a} />)} />
      )}
    </section>
  );
}
