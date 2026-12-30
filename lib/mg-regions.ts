// Zones d'intervention proposées au menuisier : tout le pays, les grandes villes (choix rapide) et les 23 régions (découpage de 2021).
// « Madagascar » vaut partout : classement du fil (lib/feed-rank.ts) et recherche de l'annuaire par ville (lib/profiles.ts).
export const WHOLE_COUNTRY = "Madagascar";
export const MG_CITIES = ["Antananarivo", "Toamasina", "Fianarantsoa", "Mahajanga", "Toliara", "Antsiranana", "Antsirabe"] as const;
export const MG_REGIONS = [
  "Alaotra-Mangoro", "Amoron'i Mania", "Analamanga", "Analanjirofo", "Androy", "Anosy", "Atsimo-Andrefana", "Atsimo-Atsinanana", "Atsinanana", "Betsiboka", "Boeny", "Bongolava",
  "Diana", "Fitovinany", "Haute Matsiatra", "Ihorombe", "Itasy", "Melaky", "Menabe", "Sava", "Sofia", "Vakinankaratra", "Vatovavy",
] as const;
export const coversCountry = (zones: readonly string[]) => zones.some((z) => z.trim().toLowerCase() === WHOLE_COUNTRY.toLowerCase());
