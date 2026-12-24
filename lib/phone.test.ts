import { describe, expect, it } from "vitest";
import { maskEmail, maskPhone, normalizePhone } from "./phone";

describe("numéros de téléphone", () => {
  it("normalise les formats malgaches et internationaux", () => {
    expect(normalizePhone("034 00 000 00")).toBe("+261340000000");
    expect(normalizePhone("0340000000")).toBe("+261340000000");
    expect(normalizePhone("+261 34 00 000 00")).toBe("+261340000000");
    expect(normalizePhone("00261340000000")).toBe("+261340000000");
    expect(normalizePhone("261340000000")).toBe("+261340000000");
    expect(normalizePhone("+33 6 12 34 56 78")).toBe("+33612345678");
  });
  it("deux écritures du même numéro donnent la même clé", () => {
    expect(normalizePhone("034 12 345 67")).toBe(normalizePhone("+261341234567"));
    expect(normalizePhone("(034) 12-345.67")).toBe(normalizePhone("0341234567"));
  });
  it("accepte toutes les écritures d'un numéro malgache (indicatif, espaces, ponctuation)", () => {
    for (const ok of ["034 12 345 67", "0341234567", "34 12 345 67", "+261 34 12 345 67", "+261341234567", "261 34 12 345 67", "00 261 34 12 345 67", "+261 (0)34 12 345 67", "(+261) 34-12-345-67", "034.12.345.67"]) expect(normalizePhone(ok), ok).toBe("+261341234567");
    for (const [ok, n] of [["032 11 222 33", "+261321122233"], ["033 11 222 33", "+261331122233"], ["037 11 222 33", "+261371122233"], ["038 11 222 33", "+261381122233"], ["039 11 222 33", "+261391122233"], ["020 22 123 45", "+261202212345"]]) expect(normalizePhone(ok), ok).toBe(n);
  });
  it("refuse ce qui n'est pas un numéro, un préfixe malgache inconnu, un numéro trop court ou trop long", () => {
    for (const bad of ["", "abc", "12", "+", "034", "0".repeat(30), "034 12 345 6", "034 12 345 678", "+261 34 12 345 6", "+261 34 12 345 678", "035 12 345 67", "031 12 345 67", "+261 11 12 345 67", "612345678", "+33 6", "+1234567890123456"]) expect(normalizePhone(bad), bad).toBeNull();
  });
  it("masque la destination sans l'exposer", () => {
    expect(maskPhone("+261340000044")).toMatch(/^\+261 •+44$/);
    expect(maskEmail("jean.rakoto@mail.mg")).toMatch(/^j•+@mail\.mg$/);
    expect(maskEmail("jean.rakoto@mail.mg")).not.toContain("rakoto");
  });
});
