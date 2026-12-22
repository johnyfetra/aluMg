import { describe, expect, it } from "vitest";
import { lineSchema, type Line } from "./model";
import { mergeTwins, twinGroups } from "./twins";

const base = lineSchema.parse({ id: "a", category: "fenetre", opening: "coulissant", leaves: 2, shutter: "roulant", control: "manuel", guard: "barreaudage", range: "asiatique", finish: "blanc", infill: "vitree", glassType: "clair", thickness: "5", pattern: "none", extras: [], width: 1200, height: 1000, qty: 1, unit: 0 });
const line = (p: Partial<Line>): Line => ({ ...base, ...p });

describe("ouvrages dupliqués", () => {
  it("repère les ouvrages identiques à la quantité près, même champs dans un autre ordre", () => {
    const { width, ...rest } = base;
    const lines = [line({ id: "a" }), line({ id: "b", qty: 2 }), line({ id: "c", width: 900 }), { ...rest, width, id: "d" } as Line];
    expect(twinGroups(lines)).toEqual([[0, 1, 3]]);
  });
  it("regroupe en gardant le premier avec la somme des quantités", () => {
    const lines = [line({ id: "a" }), line({ id: "c", width: 900 }), line({ id: "b", qty: 2 })];
    expect(mergeTwins(lines, [0, 2]).map((l) => [l.id, l.qty])).toEqual([["a", 3], ["c", 1]]);
  });
});
