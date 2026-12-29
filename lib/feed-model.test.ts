import { describe, expect, it } from "vitest";
import { favorites } from "@/components/feed/ReactionPicker";
import { isEmoji, reactionInputSchema } from "./feed-model";

describe("réactions", () => {
  it("accepte une clé AluMg ou un emoji, refuse un texte", () => {
    for (const kind of ["useful", "🎉", "👍🏽", "❤️", "🛠️", null]) expect(reactionInputSchema.safeParse({ kind }).success).toBe(true);
    for (const kind of ["hello", "<b>", "🎉🎉🎉🎉🎉🎉🎉🎉🎉", ""]) expect(reactionInputSchema.safeParse({ kind }).success).toBe(false);
    expect(isEmoji("a🎉")).toBe(false);
  });

  it("favoris : les plus utilisés d'abord, puis l'ordre AluMg, six au plus", () => {
    expect(favorites({})).toEqual(["useful", "interested", "bravo", "solid", "idea", "deal"]);
    expect(favorites({ "🎉": 5, top: 2 }).slice(0, 3)).toEqual(["🎉", "top", "useful"]);
    expect(favorites({ "🎉": 5, top: 2 })).toHaveLength(6);
  });
});

describe("liens d'une publication", async () => {
  const { youtubeIds } = await import("./feed-model");
  it("reconnaît les vidéos YouTube (watch, youtu.be, shorts), une fois chacune, pas les autres sites", () => {
    expect(youtubeIds("Voir https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3 et https://youtu.be/dQw4w9WgXcQ, puis https://youtube.com/shorts/abcdefghijk.")).toEqual(["dQw4w9WgXcQ", "abcdefghijk"]);
    expect(youtubeIds("https://exemple.mg/watch?v=dQw4w9WgXcQ https://youtube.com.evil.mg/watch?v=dQw4w9WgXcQ")).toEqual([]);
  });
});
