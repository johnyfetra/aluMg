import { describe, expect, it } from "vitest";
import type { Quote } from "./model";
import { usableDraft } from "./offline";

const q = { number: "", rev: 0, status: "draft" } as Quote;

describe("brouillon repris", () => {
  it("nouveau devis : jamais un brouillon déjà enregistré (avec un numéro) ; devis existant : même version seulement", () => {
    expect(usableDraft(q, undefined)).toBe(true);
    expect(usableDraft({ ...q, number: "DV-2026-0004" }, undefined)).toBe(false);
    expect(usableDraft(undefined, undefined)).toBe(false);
    expect(usableDraft({ ...q, rev: 2 }, { ...q, rev: 2 })).toBe(true);
    expect(usableDraft({ ...q, rev: 1 }, { ...q, rev: 2 })).toBe(false);
  });
});
