import { URL_RE } from "@/lib/feed-model";

// Texte d'une publication : les adresses web deviennent des liens (les vidéos YouTube citées s'affichent sous le texte, voir youtubeIds).
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts: (string | { url: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    parts.push(text.slice(last, m.index), { url: m[0] });
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return (
    <p className={className}>
      {parts.map((p, i) => (typeof p === "string" ? p : <a key={i} href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-primary underline">{p.url.replace(/^https?:\/\/(www\.)?/, "")}</a>))}
    </p>
  );
}
