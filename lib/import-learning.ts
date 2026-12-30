import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "./db";
import type { PostItem } from "./feed-model";
import { type Line, workType } from "./model";
import { type Aliases, learnAliases } from "./request-reader";

// Apprentissage par compte (gratuit, sans service externe) : chaque demande importée puis enregistrée garde son texte et les ouvrages validés.
// On en tire le vocabulaire du menuisier (un repère « B1 » ou un mot qu'il a validé comme porte…), relu à chaque import (lib/request-reader.ts).
const KEEP = 30; // demandes gardées par compte

export async function learnFrom(userId: string, text: string, lines: Line[]) {
  if (!text.trim() || !lines.length) return;
  const items: PostItem[] = lines.slice(0, 40).map((l) => ({ work: workType(l), opening: l.opening, width: l.width, height: l.height, qty: l.qty }));
  const db = await getDb();
  await db.insert(schema.importExamples).values({ userId, text: text.slice(0, 4000), items });
  const old = await db.select({ id: schema.importExamples.id }).from(schema.importExamples).where(eq(schema.importExamples.userId, userId)).orderBy(desc(schema.importExamples.createdAt)).offset(KEEP);
  if (old.length) await db.delete(schema.importExamples).where(inArray(schema.importExamples.id, old.map((o) => o.id)));
}

// Vocabulaire appris, du plus ancien au plus récent : une correction récente l'emporte.
export async function aliasesOf(userId: string): Promise<Aliases> {
  const db = await getDb();
  const rows = await db.select({ text: schema.importExamples.text, items: schema.importExamples.items }).from(schema.importExamples).where(eq(schema.importExamples.userId, userId)).orderBy(desc(schema.importExamples.createdAt)).limit(KEEP);
  return rows.reverse().reduce<Aliases>((acc, r) => learnAliases(r.text, r.items, acc), {});
}
