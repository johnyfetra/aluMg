import { describe, expect, it } from "vitest";
import { base32, codeAt, fromBase32, newSecret, verifyCode } from "./totp";

// Vecteurs de la RFC 6238 (clé ASCII « 12345678901234567890 », SHA-1), réduits à 6 chiffres.
const RFC = base32(Buffer.from("12345678901234567890"));

describe("codes TOTP de la double authentification", () => {
  it("donne les codes de la RFC 6238", () => {
    expect(RFC).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(codeAt(RFC, Math.floor(59 / 30))).toBe("287082");
    expect(codeAt(RFC, Math.floor(1111111109 / 30))).toBe("081804");
    expect(codeAt(RFC, Math.floor(1234567890 / 30))).toBe("005924");
    expect(fromBase32(RFC).toString()).toBe("12345678901234567890");
  });
  it("tolère 30 s de décalage d'horloge, refuse un code réutilisé ou trop ancien", () => {
    const s = newSecret();
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(verifyCode(s, codeAt(s, step), now)).toBe(step);
    expect(verifyCode(s, codeAt(s, step - 1), now)).toBe(step - 1);
    expect(verifyCode(s, codeAt(s, step - 3), now)).toBeNull();
    expect(verifyCode(s, codeAt(s, step), now, step)).toBeNull(); // déjà utilisé
    expect(verifyCode(s, "12345", now)).toBeNull();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
  });
});
