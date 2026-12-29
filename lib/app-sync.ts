import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "./db";
import { ISSUER_KEYS, quoteSchema, settingsSchema, type Settings } from "./model";
import { answerablePost } from "./feed";
import { isUniqueViolation } from "./phones";
import { createQuote, getQuote, getSettings, saveSettings, updateQuote } from "./repo";
import { applyAction, shareQuote } from "./workflow";

// Application AluMg Devis : avant de partager un devis, le menuisier le synchronise avec son compte (internet requis).
// Le devis est créé (ou mis à jour) sur le site avec le même identifiant, puis son lien public /d/<code> est rendu.
// L'entête de l'app (entreprise, logo, signature…) passe aussi sur le site : le client voit le devis tel que le menuisier l'a fait.
export const syncSchema = z.object({ quote: z.unknown(), settings: z.unknown().optional() });

// Devis fait en réponse à une demande du fil (request.postId) : rattaché à la demande et envoyé tout de suite à son auteur, comme sur le site.
export async function syncQuote(userId: string, rawQuote: unknown, rawSettings?: unknown): Promise<{ token: string; number: string; sent?: boolean } | "invalid" | "locked" | "incomplete"> {
  const q = quoteSchema.safeParse(rawQuote);
  if (!q.success) return "invalid";
  if (rawSettings !== undefined) {
    const s = settingsSchema.partial().safeParse(rawSettings);
    if (s.success) {
      // seuls les champs d'entête remplis dans l'app remplacent ceux du site
      const cur = await getSettings(userId);
      const issuer = Object.fromEntries(ISSUER_KEYS.filter((k) => s.data[k] !== undefined && s.data[k] !== "").map((k) => [k, s.data[k]])) as Partial<Settings>;
      await saveSettings(userId, { ...cur, ...issuer });
    }
  }
  const existing = await getQuote(userId, q.data.id);
  let number: string;
  let linked = false;
  if (existing) {
    const saved = await updateQuote(userId, q.data.id, { ...q.data, status: existing.status });
    if (saved === null) return "invalid";
    if (typeof saved === "string") return saved;
    number = saved.number;
  } else {
    const postId = q.data.request?.postId;
    const post = postId ? await answerablePost(userId, postId) : null;
    if (post && q.data.lines.some((l) => !(l.unit > 0))) return "incomplete"; // envoyé au client dès la synchronisation : un prix par ouvrage
    // le compte du client est celui de l'auteur de la demande, jamais celui que l'app a envoyé
    const saved = post
      ? await createQuote(userId, { ...q.data, status: "draft", client: { ...q.data.client, accountId: post.authorId } }, { postId, request: { ...q.data.request!, message: post.body.slice(0, 1500), fromFeed: true } })
      : await createQuote(userId, { ...q.data, status: "draft" });
    linked = !!post;
    number = saved.number;
    // même numéro que sur le PDF déjà fait dans l'app, s'il est libre sur le compte
    if (q.data.number && q.data.number !== number) {
      try {
        const db = await getDb();
        await db.update(schema.quotes).set({ number: q.data.number, data: { ...saved, number: q.data.number } }).where(and(eq(schema.quotes.id, saved.id), eq(schema.quotes.userId, userId)));
        number = q.data.number;
      } catch (e) {
        if (!isUniqueViolation(e)) throw e;
      }
    }
  }
  const token = await shareQuote(userId, q.data.id);
  if (!token) return "invalid";
  if (linked) {
    const r = await applyAction(userId, q.data.id, { type: "send" });
    return { token, number, sent: r.ok };
  }
  return { token, number };
}
