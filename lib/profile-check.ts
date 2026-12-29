// Ce qu'un profil de menuisier doit avoir pour paraître dans la recherche des clients (annuaire) : logo, présentation, ville, une spécialité.
// Partagé par l'annuaire (lib/profiles.ts, même règle en SQL), la page du profil et l'invitation à compléter avant de répondre à une demande.
export const BIO_MIN = 80;
export type ProfileGap = "logo" | "bio" | "city" | "specialties";
export const profileGaps = (p: { logo: string; bio: string; city: string; specialties: readonly string[] }): ProfileGap[] =>
  [!p.logo && "logo", p.bio.trim().length < BIO_MIN && "bio", !p.city.trim() && "city", !p.specialties.length && "specialties"].filter((g): g is ProfileGap => !!g);
export const GAP_LABEL: Record<ProfileGap, "pp.todoLogo" | "pp.todoBio" | "pp.todoCity" | "pp.todoSpecialties"> = { logo: "pp.todoLogo", bio: "pp.todoBio", city: "pp.todoCity", specialties: "pp.todoSpecialties" };
