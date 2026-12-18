import { describe, expect, it } from "vitest";
import { facebookUrl } from "./facebook";

describe("lien Facebook de l'inscription", () => {
  it("accepte une page ou un profil, avec ou sans https, et le normalise", () => {
    expect(facebookUrl("facebook.com/AluDecoTana")).toBe("https://facebook.com/AluDecoTana");
    expect(facebookUrl(" https://www.facebook.com/profile.php?id=1000 ")).toBe("https://www.facebook.com/profile.php?id=1000");
    expect(facebookUrl("http://m.facebook.com/alu.mada#about")).toBe("https://m.facebook.com/alu.mada");
    expect(facebookUrl("fb.me/alu")).toBe("https://fb.me/alu");
  });
  it("vide : rien à enregistrer", () => expect(facebookUrl("  ")).toBe(""));
  it("refuse les autres sites, les faux domaines et la page d'accueil", () => {
    for (const bad of ["https://evil.com/facebook.com", "facebook.com.evil.com/x", "https://user:pw@facebook.com/x", "facebook.com", "javascript:alert(1)", "pas un lien"]) expect(facebookUrl(bad)).toBeNull();
  });
});
