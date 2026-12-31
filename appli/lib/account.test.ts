import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/model";
import { fillCompany, isClient, unlimited } from "./account";

const now = new Date(2026, 10, 28, 10);
const account = { id: "00000000-0000-4000-8000-000000000001", name: "Rija", role: "menuisier" as const, email: "r@ex.mg", phone: "0341111111", company: { company: "Alu Sud", address: "Tuléar", phone: "0341111111", email: "r@ex.mg", nif: "", stat: "" }, paidUntil: null, freeQuotes: 10, now: now.toISOString() };

describe("formule de l'application", () => {
  it("abonnement en cours : illimité ; échu ou absent : non", () => {
    expect(unlimited({ ...account, paidUntil: "2026-12-28T00:00:00.000Z" }, now)).toBe(true);
    expect(unlimited({ ...account, paidUntil: "2026-11-01T00:00:00.000Z" }, now)).toBe(false);
    expect(unlimited(account, now)).toBe(false);
  });
  it("espace du compte : client seulement si le serveur le dit ; compte gardé sans rôle (versions d'avant) : menuisier", () => {
    expect(isClient({ token: "t", account: { ...account, role: "client" } })).toBe(true);
    expect(isClient({ token: "t", account })).toBe(false);
    const { role: _r, ...old } = account;
    void _r;
    expect(isClient({ token: "t", account: old as typeof account })).toBe(false);
    expect(isClient(null)).toBe(false);
  });
  it("le compte remplit l'entête sans écraser ce qui est saisi", () => {
    const s = fillCompany({ ...DEFAULT_SETTINGS, company: "Mon atelier" }, account);
    expect(s.company).toBe("Mon atelier");
    expect(s.address).toBe("Tuléar");
    expect(s.email).toBe("r@ex.mg");
  });
});
