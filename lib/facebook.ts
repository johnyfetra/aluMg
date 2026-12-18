// Lien Facebook donné à l'inscription (page d'atelier ou compte personnel) : facultatif, il aide l'administration à reconnaître un vrai atelier.
// Accepté : facebook.com et ses variantes (www., m., web., fb.com, fb.me), avec ou sans « https:// » ; rendu sous forme https:// normalisée.
const HOSTS = /^(?:(?:www|m|web|mbasic|business)\.)?(?:facebook\.com|fb\.com|fb\.me)$/i;

export function facebookUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s) return "";
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (!HOSTS.test(u.hostname) || u.username || u.password) return null;
  if (u.pathname.length < 2 && !u.searchParams.get("id")) return null; // la page d'accueil de Facebook n'identifie personne
  u.protocol = "https:";
  u.hash = "";
  const out = u.toString();
  return out.length <= 300 ? out : null;
}
