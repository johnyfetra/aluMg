// Type réel d'un fichier d'après ses premiers octets (signature), jamais d'après son nom ni le type annoncé par le navigateur.
// Partagé par le serveur (validation) et le navigateur : sans dépendance à Node (atob existe des deux côtés).

const at = (b: Uint8Array, off: number, sig: readonly number[]) => sig.every((x, i) => b[off + i] === x);
const ascii = (b: Uint8Array, off: number, s: string) => at(b, off, [...s].map((c) => c.charCodeAt(0)));

// Familles reconnues ; un document Office récent est une archive ZIP, un ancien un conteneur OLE.
export type Sniffed = "png" | "jpeg" | "webp" | "gif" | "pdf" | "zip" | "ole" | "webm" | "ogg" | "mp4" | "mp3" | "wav" | "text";
export function sniff(b: Uint8Array): Sniffed | null {
  if (at(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (at(b, 0, [0xff, 0xd8, 0xff])) return "jpeg";
  if (ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP")) return "webp";
  if (ascii(b, 0, "GIF87a") || ascii(b, 0, "GIF89a")) return "gif";
  if (ascii(b, 0, "%PDF-")) return "pdf";
  if (at(b, 0, [0x50, 0x4b, 0x03, 0x04])) return "zip";
  if (at(b, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "ole";
  if (at(b, 0, [0x1a, 0x45, 0xdf, 0xa3])) return "webm";
  if (ascii(b, 0, "OggS")) return "ogg";
  if (ascii(b, 4, "ftyp")) return "mp4";
  if (ascii(b, 0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "mp3";
  if (ascii(b, 0, "RIFF") && ascii(b, 8, "WAVE")) return "wav";
  // texte : aucun octet nul ni caractère de contrôle hors tabulation et sauts de ligne
  if (b.length && b.every((x) => x === 9 || x === 10 || x === 13 || x >= 32)) return "text";
  return null;
}

// Ce qu'un type annoncé doit contenir.
const EXPECT: Record<string, readonly Sniffed[]> = {
  "image/jpeg": ["jpeg"], "image/png": ["png"], "image/webp": ["webp"], "image/gif": ["gif"],
  "application/pdf": ["pdf"],
  "application/msword": ["ole"], "application/vnd.ms-excel": ["ole"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["zip"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["zip"],
  "text/plain": ["text"], "text/csv": ["text"],
  "audio/webm": ["webm"], "audio/ogg": ["ogg"], "audio/mp4": ["mp4"], "audio/mpeg": ["mp3"], "audio/wav": ["wav"],
  "video/mp4": ["mp4"], "video/webm": ["webm"],
};

// Premiers octets d'un contenu en base64 (64 octets suffisent à toutes les signatures et au test du texte).
export function headOfBase64(data: string, n = 64): Uint8Array {
  try {
    const s = atob(data.slice(0, Math.ceil(n / 3) * 4));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
}

export const matchesMime = (mime: string, data: string) => {
  const kind = sniff(headOfBase64(data));
  return !!kind && !!EXPECT[mime]?.includes(kind);
};
