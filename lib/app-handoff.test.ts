import { describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";
const repo = await import("./repo");
const { challengeOf, createHandoff, redeemHandoff } = await import("./app-handoff");

describe("retour du site vers l'application", () => {
  it("suit le S256 d'OAuth (RFC 7636, annexe B)", () => {
    expect(challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
  it("le code ne sert qu'une fois, et seulement avec le secret de l'app", async () => {
    const u = (await repo.createUser("retour@ex.mg", "Rija", "h", "menuisier", "034 44 444 44", { verified: true }))!;
    const verifier = "v".repeat(43);
    const code = await createHandoff(u, challengeOf(verifier));
    expect(code).toMatch(/^[\w-]{32}$/);
    expect(await redeemHandoff(code, "w".repeat(43))).toBeNull(); // secret faux : code consommé quand même
    expect(await redeemHandoff(code, verifier)).toBeNull();
    const again = await createHandoff(u, challengeOf(verifier));
    expect(await redeemHandoff(again, verifier)).toBe(u);
    expect(await redeemHandoff(again, verifier)).toBeNull();
  });
});
