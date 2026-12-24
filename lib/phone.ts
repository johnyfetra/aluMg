// Numéros de téléphone : stockés sous forme normalisée internationale (+261…), pour l'unicité, la connexion et l'envoi des codes.
// Pays par défaut : Madagascar (+261) ; un « 0 » initial est le préfixe national (034 00 000 00 → +261340000000).
export const DEFAULT_COUNTRY = "261";

// Saisie acceptée : chiffres, espaces et ponctuation courante, avec un « + » facultatif ; la forme normalisée doit ensuite être un numéro international valide.
export const PHONE = /^\+?[0-9][0-9 ().-]{5,22}$/;
export const isPhone = (raw: string) => PHONE.test(raw.trim()) && normalizePhone(raw) !== null;

// Madagascar : 9 chiffres après +261, commençant par un préfixe attribué (mobiles 32, 33, 34, 37, 38, 39 ; fixe 20).
export const MG_PREFIXES = ["20", "32", "33", "34", "37", "38", "39"];
const mg = (national: string) => (national.length === 9 && MG_PREFIXES.includes(national.slice(0, 2)) ? `+${DEFAULT_COUNTRY}${national}` : null);

export function normalizePhone(raw: string): string | null {
  const s = raw.trim();
  const digits = s.replace(/\D/g, "");
  if (!digits) return null;
  const intl = s.replace(/[^\d+]/g, "").startsWith("+") ? digits : digits.startsWith("00") ? digits.slice(2) : null;
  if (intl !== null) {
    if (!intl.startsWith(DEFAULT_COUNTRY)) return /^\d{8,15}$/.test(intl) ? `+${intl}` : null; // autre pays : E.164, 8 à 15 chiffres
    const national = intl.slice(DEFAULT_COUNTRY.length);
    return mg(national.length === 10 && national.startsWith("0") ? national.slice(1) : national); // « +261 (0)34 … » : le 0 national en trop est retiré
  }
  if (digits.startsWith(DEFAULT_COUNTRY) && digits.length === 12) return mg(digits.slice(3)); // 261 34 … sans le +
  if (digits.startsWith("0")) return mg(digits.slice(1)); // 034 …
  return mg(digits); // 34 … sans le 0 ; sans indicatif, un numéro étranger est ambigu : refusé
}

// « +261 34 •• ••• 44 » : pour dire à l'utilisateur où le code part, sans exposer le numéro entier.
export const maskPhone = (n: string) => `${n.slice(0, 4)} ${"•".repeat(Math.max(0, n.length - 6))}${n.slice(-2)}`;
export const maskEmail = (e: string) => {
  const [u, d] = e.split("@");
  return `${u.slice(0, 1)}${"•".repeat(Math.max(1, Math.min(6, u.length - 1)))}@${d}`;
};

// Affichage d'un numéro normalisé : « +261340000000 » → « +261 34 00 000 00 » (format malgache) ; les autres pays restent tels quels.
export function formatPhone(norm: string): string {
  const m = /^\+261(\d{2})(\d{2})(\d{3})(\d{2})$/.exec(norm);
  return m ? `+261 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : norm;
}
