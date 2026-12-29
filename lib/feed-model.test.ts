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
