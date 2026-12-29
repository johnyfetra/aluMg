import { describe, expect, it } from "vitest";
import { draftFromPost, ONSITE_NOTE } from "./feed-draft";

const keysOf = (d: ReturnType<typeof draftFromPost>, i: number) => d.intake.checks.find((c) => c.lineId === d.lines[i].id)?.keys ?? [];

describe("devis automatique à partir d'une demande du fil", () => {
  it("reprend chaque détail guidé et ne signale que ce qui manque", () => {
    const d = draftFromPost([{ work: "fenetre", opening: "coulissant", width: 1500, height: 1000, finish: "noir", qty: 2 }], "", "Ivandry");
    expect(d.lines[0]).toMatchObject({ category: "fenetre", opening: "coulissant", width: 1500, height: 1000, finish: "noir", qty: 2 });
    expect(keysOf(d, 0)).toEqual(["leaves"]);
    expect(d.address).toBe("Ivandry");
  });

  it("un ouvrage à moitié renseigné : tout ce qui est supposé est à vérifier", () => {
    const d = draftFromPost([{ work: "porte" }], "", "");
    expect(d.lines[0].category).toBe("porte");
    expect(keysOf(d, 0)).toEqual(expect.arrayContaining(["size", "opening", "finish", "qty"]));
  });

  it("volet et garde-corps : commande et remplissage à confirmer ; naco sans ouverture à choisir", () => {
    expect(keysOf(draftFromPost([{ work: "roulant", width: 2000, height: 1500 }], "", ""), 0)).toEqual(expect.arrayContaining(["control"]));
    expect(keysOf(draftFromPost([{ work: "garde-corps" }], "", ""), 0)).toEqual(expect.arrayContaining(["guard"]));
    const naco = draftFromPost([{ work: "naco", width: 600, height: 1000 }], "", "");
    expect(naco.lines[0].opening).toBe("jalousie");
    expect(keysOf(naco, 0)).not.toContain("opening");
  });

  it("sans guide : les ouvrages lus dans le texte, avec leurs suppositions et le lieu cité", () => {
    const d = draftFromPost([], "Je veux 2 fenêtres coulissantes blanches 150 x 100 à Ambohipo, urgent", "");
    expect(d.lines[0]).toMatchObject({ category: "fenetre", qty: 2, width: 1500, height: 1000, finish: "blanc" });
    expect(d.intake.urgent).toBe(true);
  });

  it("rien de compris : un ouvrage à préciser plutôt qu'un devis vide", () => {
    const d = draftFromPost([], "bonjour", "");
    expect(d.lines).toHaveLength(1);
    expect(d.lines[0].note).toBe("À préciser avec le client");
  });
});

describe("mesures inconnues ou approximatives", () => {
  it("à prendre sur place : cotes ignorées, note pour le menuisier, dimensions à vérifier", () => {
    const d = draftFromPost([{ work: "fenetre", measure: "onsite", width: 1500, height: 1000, note: "chambre" }], "", "");
    expect(d.lines[0].note).toBe(`${ONSITE_NOTE} · chambre`);
    expect(d.lines[0].width).not.toBe(1500);
    expect(keysOf(d, 0)).toContain("size");
  });
  it("approximatives : cotes reprises, mais à vérifier", () => {
    const d = draftFromPost([{ work: "fenetre", measure: "approx", width: 1500, height: 1000, opening: "coulissant", finish: "blanc", qty: 1 }], "", "");
    expect(d.lines[0]).toMatchObject({ width: 1500, height: 1000 });
    expect(keysOf(d, 0)).toEqual(["size", "leaves"]);
  });
});

describe("taille par défaut", () => {
  it("cotes inconnues : la taille courante du type d'ouvrage", () => {
    expect(draftFromPost([{ work: "porte", measure: "onsite" }], "", "").lines[0]).toMatchObject({ width: 900, height: 2100 });
    expect(draftFromPost([{ work: "porte" }], "", "").lines[0]).toMatchObject({ width: 900, height: 2100 });
  });
});
