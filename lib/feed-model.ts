import { z } from "zod";
import { ATTACH } from "./attach";
import { FINISH_IDS, GLASS_IDS, OPENINGS, RANGES, WORK_TYPES } from "./model";

const postItemSchema = z.object({
  work: z.enum(WORK_TYPES).optional(),
  opening: z.enum(OPENINGS).optional(),
  width: z.number().int().min(100).max(20000).optional(),
  height: z.number().int().min(100).max(20000).optional(),
  qty: z.number().int().min(1).max(999).optional(),
  // approx : cotes données à peu près ; onsite : le client ne les connaît pas, le menuisier vient les prendre (absent : cotes exactes)
  measure: z.enum(["approx", "onsite"]).optional(),
  finish: z.enum(FINISH_IDS).optional(),
  glassType: z.enum(GLASS_IDS).optional(),
  range: z.enum(RANGES).optional(),
  note: z.string().trim().max(200).optional(),
});
export type PostItem = z.infer<typeof postItemSchema>;

const fileSchema = z.object({ name: z.string().min(1).max(200), mime: z.string().max(120), data: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/) });
// Demande d'un client : photos, et le document de ses mesures (PDF, Excel, Word, CSV), contrôlé par sa signature (lib/sniff.ts).
export const POST_MIME: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/webp": ["webp"], "application/pdf": ["pdf"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"], "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"], "text/csv": ["csv"],
};
// Publication de l'administration : vidéos courtes en plus (une longue vidéo passe par un lien YouTube dans le texte).
export const ADMIN_POST_MIME: Record<string, string[]> = { ...POST_MIME, "video/mp4": ["mp4"], "video/webm": ["webm"] };
export const POST_FILES = { maxFiles: 6, maxFile: ATTACH.maxFile, maxTotal: ATTACH.maxTotal } as const;
export const AUDIENCES = ["all", "client", "menuisier"] as const;
export type Audience = (typeof AUDIENCES)[number];

export const postInputSchema = z
  .object({
    body: z.string().trim().max(3000).default(""),
    items: z.array(postItemSchema).max(20).default([]),
    city: z.string().trim().max(80).default(""),
    files: z.array(fileSchema).max(POST_FILES.maxFiles).default([]),
    audience: z.enum(AUDIENCES).optional(), // pris en compte pour l'administration seulement
  })
  .refine((p) => p.body.length > 0 || p.items.some((i) => Object.keys(i).length > 0) || p.files.length > 0, { message: "empty" });
export type PostInput = z.infer<typeof postInputSchema>;

export const commentInputSchema = z.object({ body: z.string().trim().min(1).max(1000) });
export type CommentInput = z.infer<typeof commentInputSchema>;

// Réactions propres à AluMg (libellé dans feed.react.<clé>) ; on peut aussi réagir avec n'importe quel autre emoji (la réaction est alors l'emoji lui-même).
export const REACTIONS = [
  { key: "useful", emoji: "👍" }, { key: "interested", emoji: "🙋" }, { key: "bravo", emoji: "👏" }, { key: "solid", emoji: "💪" }, { key: "idea", emoji: "💡" },
  { key: "deal", emoji: "🤝" }, { key: "love", emoji: "❤️" }, { key: "wow", emoji: "😮" }, { key: "top", emoji: "🔥" },
] as const;
type AppReaction = (typeof REACTIONS)[number]["key"];
export type Reaction = AppReaction | (string & {});
const APP_KEYS = REACTIONS.map((r) => r.key) as [AppReaction, ...AppReaction[]];
export const isEmoji = (s: string) => s.length <= 16 && /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u.test(s);
export const reactionInputSchema = z.object({ kind: z.union([z.enum(APP_KEYS), z.string().refine(isEmoji, "emoji")]).nullable() });
export const reactionEmoji = (k: string) => REACTIONS.find((r) => r.key === k)?.emoji ?? k;

export type Author = { id: string; name: string; avatar: string; role: "client" | "menuisier" | "admin"; slug: string; city: string };
export type AttachmentView = { id: string; name: string; mime: string; size: number };
// Montant et détail : seulement pour le client (devis envoyé) et le menuisier auteur.
export type QuoteStatus = "requested" | "draft" | "sent" | "negotiation" | "accepted" | "in_progress" | "completed" | "rejected";
export type PostQuote = {
  id: string; number: string; status: QuoteStatus; menuisier: Author & { verified: boolean }; ttc: number | null; delay: string; at: string; mine: boolean;
  rating: { avg: number; count: number };
  local: boolean;
  perks: { warranty: number; pose: boolean; series: string[]; since: number | null; done: number; answeredH: number | null; note: string } | null;
};
export const QUOTE_SORTS = ["best", "price", "rating", "near"] as const;
export type QuoteSort = (typeof QUOTE_SORTS)[number];
export type CommentView = { id: string; author: Author; body: string; at: string };
export type PostView = {
  id: string;
  author: Author;
  body: string;
  items: PostItem[];
  city: string;
  status: "open" | "chosen" | "closed";
  audience: Audience;
  chosenBy: string | null;
  at: string;
  attachments: AttachmentView[];
  reactions: Record<string, number>;
  mine: Reaction | null;
  comments: number;
  quotes: number;
  myQuote: { id: string; status: QuoteStatus } | null;
  own: boolean;
};
export type PostDetail = PostView & { quoteList: PostQuote[]; commentList: CommentView[] };

export type Acquaintance = "none" | "sent" | "received" | "known";

// Adresses web d'un texte de publication, et vidéos YouTube citées (montrées sous le texte, sur le site et dans l'application).
export const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;
const YT_RE = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/;
export const youtubeIds = (text: string) => [...new Set((text.match(URL_RE) ?? []).map((u) => YT_RE.exec(u)?.[1]).filter((id): id is string => !!id))];
