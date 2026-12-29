import { describe, expect, it } from "vitest";
import { profileGaps } from "./profile-check";

describe("profil complet", () => {
  it("demande logo, présentation d'au moins 80 caractères, ville et une spécialité", () => {
    expect(profileGaps({ logo: "", bio: "Court", city: " ", specialties: [] })).toEqual(["logo", "bio", "city", "specialties"]);
    expect(profileGaps({ logo: "data:image/png;base64,x", bio: "x".repeat(80), city: "Tana", specialties: ["fenetres"] })).toEqual([]);
  });
});
