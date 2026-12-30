import { describe, expect, it } from "vitest";
import { checkFormula, evaluate } from "./formula";

const env = { L: 1500, H: 1200, N: 2 };

describe("formules de débit", () => {
  it("calcule comme un menuisier l'écrit : priorités, parenthèses, virgule décimale, fonctions", () => {
    expect(evaluate("L - 45", env)).toBe(1455);
    expect(evaluate("(L + (N-1)*40) / N", env)).toBe(770);
    expect(evaluate("H - 2*22,5", env)).toBe(1155);
    expect(evaluate("-10 + L", env)).toBe(1490);
    expect(evaluate("max(2, ceil(L / 600))", env)).toBe(3);
    expect(evaluate("round(L/7)", env)).toBe(214);
  });
  it("refuse ce qui n'est pas une formule, sans rien exécuter", () => {
    expect(checkFormula("L - 45", ["L", "H", "N"])).toBeNull();
    expect(checkFormula("X - 45", ["L", "H", "N"])).toMatch(/variable inconnue/);
    expect(checkFormula("L -", ["L"])).toMatch(/incomplète/);
    expect(checkFormula("alert(1)", ["L"])).toMatch(/fonction inconnue/);
    expect(checkFormula("L / 0", ["L"])).toMatch(/zéro/);
    expect(checkFormula("L ; 2", ["L"])).toMatch(/inattendu/);
    expect(checkFormula("constructor", ["L"])).toMatch(/variable inconnue/);
    expect(checkFormula("", ["L"])).toMatch(/vide/);
  });
});
