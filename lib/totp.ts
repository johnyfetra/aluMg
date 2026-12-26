import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Codes à usage unique des applications d'authentification (TOTP, RFC 6238 : HMAC-SHA1, 6 chiffres, pas de 30 s).
// Compatible Google Authenticator, Microsoft Authenticator, 2FAS, Aegis…
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const STEP = 30;

export function base32(buf: Buffer) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(s: string) {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of s.replace(/[\s=]/g, "").toUpperCase()) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw new Error("base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const newSecret = () => base32(randomBytes(20)); // 160 bits, taille recommandée par la RFC 4226

export function codeAt(secret: string, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", fromBase32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// Pas de temps accepté pour ce code (l'horloge du téléphone peut avoir 30 s d'avance ou de retard), ou null.
// Un pas déjà utilisé (lastStep) est refusé : un code intercepté ne se rejoue pas.
export function verifyCode(secret: string, code: string, now = Date.now(), lastStep: number | null = null): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const cur = Math.floor(now / 1000 / STEP);
  for (const step of [cur, cur - 1, cur + 1]) {
    if (lastStep !== null && step <= lastStep) continue;
    if (timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}

export const otpauthUri = (secret: string, account: string) =>
  `otpauth://totp/${encodeURIComponent(`AluMg:${account}`)}?secret=${secret}&issuer=AluMg&algorithm=SHA1&digits=6&period=${STEP}`;

// Codes de secours (téléphone perdu) : 10 caractères base32 (50 bits), affichés « abcde-fghij » ; seule leur empreinte est gardée.
export const newBackupCodes = (n = 10) => Array.from({ length: n }, () => base32(randomBytes(7)).slice(0, 10).toLowerCase().replace(/^(.{5})/, "$1-"));
export const BACKUP_RE = /^[a-z2-7]{5}-?[a-z2-7]{5}$/i;
export const backupHash = (code: string) => createHash("sha256").update(code.replace(/[\s-]/g, "").toUpperCase()).digest("hex");
