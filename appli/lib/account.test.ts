import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/model";
import { fillCompany, monthOf, quotesLeft, unlimited } from "./account";

const now = new Date(2026, 10, 28, 10);
const account = { name: "Rija", email: "r@ex.mg", phone: "0341111111", company: { company: "Alu Sud", address: "Tuléar", phone: "0341111111", email: "r@ex.mg", nif: "", stat: "" }, paidUntil: null, freeQuotes: 10, now: now.toISOString() };

describe("formule de l'application", () => {
  it("10 devis par mois en gratuit ; le compteur repart chaque mois", () => {
    expect(quotesLeft(account, { month: "", n: 0 }, now)).toBe(10);
    expect(quotesLeft(account, { month: monthOf(now), n: 7 }, now)).toBe(3);
    expect(quotesLeft(account, { month: monthOf(now), n: 12 }, now)).toBe(0);
    expect(quotesLeft(account, { month: "2026-10", n: 10 }, now)).toBe(10);
  });
  it("abonnement en cours : illimité ; échu : retour à la formule gratuite", () => {
    const paid = { ...account, paidUntil: "2026-12-28T00:00:00.000Z" };
    expect(unlimited(paid, now)).toBe(true);
    expect(quotesLeft(paid, { month: monthOf(now), n: 50 }, now)).toBeNull();
    expect(quotesLeft({ ...account, paidUntil: "2026-11-01T00:00:00.000Z" }, { month: monthOf(now), n: 10 }, now)).toBe(0);
  });
  it("le compte remplit l'entête sans écraser ce qui est saisi", () => {
    const s = fillCompany({ ...DEFAULT_SETTINGS, company: "Mon atelier" }, account);
    expect(s.company).toBe("Mon atelier");
    expect(s.address).toBe("Tuléar");
    expect(s.email).toBe("r@ex.mg");
  });
});
