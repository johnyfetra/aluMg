"use client";
import { Send } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui";
import { request } from "@/lib/client";
import type { CommentView } from "@/lib/feed-model";
import { type T, useI18n } from "@/lib/i18n";
import { ago } from "./describe";
import { feedError } from "./feedError";

export default function Comments({ postId, comments, canWrite, onSent, t }: { postId: string; comments: CommentView[]; canWrite: boolean; onSent: () => void; t: T }) {
  const { locale } = useI18n();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError("");
    try {
      await request("POST", `/api/feed/${postId}/comments`, { body });
      setBody("");
      onSent();
    } catch (err) {
      setError(feedError(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3" aria-label={t("feed.comments")}>
      {comments.length > 0 && (
        <ul className="space-y-2">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-2">
              <Avatar name={c.author.name} src={c.author.avatar} size={32} round />
              <div className="min-w-0 rounded-2xl bg-surface-2 px-3 py-2">
                <p className="text-xs"><span className="font-semibold">{c.author.name}</span> <span className="text-muted">· {ago(c.at, locale)}</span></p>
                <p className="whitespace-pre-line text-sm">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <form onSubmit={send} className="flex items-end gap-2">
          <textarea aria-label={t("feed.commentPh")} rows={1} maxLength={1000} className="input min-h-10 flex-1 resize-y" placeholder={t("feed.commentPh")} value={body} onChange={(e) => setBody(e.target.value)} />
          <button type="submit" className="btn-primary !min-h-10 !px-3" disabled={busy || !body.trim()} aria-label={t("feed.send")}><Send size={16} aria-hidden /></button>
        </form>
      )}
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
    </section>
  );
}
