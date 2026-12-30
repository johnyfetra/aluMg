import { describe, expect, it } from "vitest";
import { learnAliases, readLines, toMm } from "./request-reader";

// Texte tel que l'OCR le rend d'un relevé de mesures Excel (photo WhatsApp d'un client).
const RELEVE = `RELEVÉ DES MESURES – PORTES ET FENÊTRES
Dimensions relevées en mètres. La surface est calculée automatiquement : longueur × hauteur.
Zone Désignation / Référence Longueur (m) Hauteur (m) Surface (m²)
Extérieur Fenêtre principale 3,30 m 1,80 m 5,940 m² Grande fenêtre principale
Extérieur P0 – Porte principale 2,12 m 2,80 m 5,936 m² Grande porte principale
Extérieur F1 1,65 m 1,20 m 1,980 m² Fenêtre cuisine
Extérieur P1 1,03 m 2,04 m 2,101 m² Porte derrière cuisine
Extérieur F2 1,60 m 1,00 m 1,600 m² Fenêtre chambre parentale
Extérieur F31 0,43 m 1,76 m 0,757 m² Petite ouverture`;

describe("lecteur de demandes et de relevés", () => {
  it("relevé en tableau : une ligne par ouvrage, codes F/P, surfaces ignorées, cotes en mm", () => {
    const items = readLines(RELEVE);
    expect(items.map((i) => [i.work, i.width, i.height])).toEqual([
      ["fenetre", 3300, 1800], ["porte", 2120, 2800], ["fenetre", 1650, 1200], ["porte", 1030, 2040], ["fenetre", 1600, 1000], ["fenetre", 430, 1760],
    ]);
    expect(items[2].note).toContain("Fenêtre cuisine");
  });
  it("notes libres : paires « 120 x 100 », unités devinées, quantités, ouverture, malgache", () => {
    expect(readLines("2 varavarankely coulissant 120 x 100\nporte ouvrante 90x210 cm\nnaco SDB 60 x 80 qté 3")).toEqual([
      { work: "fenetre", opening: "coulissant", width: 1200, height: 1000, qty: 2, note: "varavarankely coulissant" },
      { work: "porte", opening: "ouvrant", width: 900, height: 2100, note: "porte ouvrante" },
      { work: "naco", width: 600, height: 800, qty: 3, note: "naco SDB" },
    ]);
    expect(readLines("Prix total 450 000 Ar\nTél 034 12 345 67")).toEqual([]);
  });
  it("apprend le vocabulaire du menuisier : un code validé comme porte reste une porte", () => {
    const aliases = learnAliases("B1 1,20 m 2,10 m", [{ work: "porte", width: 1200, height: 2100 }]);
    expect(aliases).toEqual({ b: "porte" });
    expect(readLines("B7 0,90 m 2,05 m", aliases)[0].work).toBe("porte");
    expect(readLines("B7 0,90 m 2,05 m")[0].work).toBeUndefined();
  });
  it("cotes : l'unité qui donne un ouvrage plausible", () => {
    expect(toMm(120, 100, "")).toEqual({ width: 1200, height: 1000 });
    expect(toMm(600, 600, "")).toEqual({ width: 600, height: 600 });
    expect(toMm(120, 100, "mm")).toEqual({ width: 1200, height: 1000 });
  });
});

describe("quantité d'un relevé", () => {
  it("lit « Qté 2 » sans le garder dans la désignation", () => {
    expect(readLines("F1;Fenêtre coulissante cuisine;120;100;Qté 2".replace(/;/g, " | "))).toEqual([{ work: "fenetre", opening: "coulissant", width: 1200, height: 1000, qty: 2, note: "F1 Fenêtre coulissante cuisine" }]);
  });
});
