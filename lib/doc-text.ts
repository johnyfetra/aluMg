// Texte d'un document de demande (Word .docx, Excel .xlsx, CSV, texte) : lu dans le navigateur ou le téléphone (hors ligne), sans bibliothèque.
// Un .docx et un .xlsx sont des archives zip de XML : on lit le répertoire central, on décompresse les seules parties utiles, avec des plafonds
// contre les archives piégées (taille décompressée, nombre d'entrées).
const MAX_ENTRY = 10_000_000;
const MAX_ENTRIES = 2000;
export const TEXT_MAX = 12_000; // assez pour une longue liste d'ouvrages, borné pour le modèle

type Entry = { name: string; method: number; size: number; offset: number; csize: number };

const utf8 = new TextDecoder();

function entries(buf: Uint8Array): Entry[] {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u32 = (i: number) => v.getUint32(i, true), u16 = (i: number) => v.getUint16(i, true);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (u32(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("bad_file");
  const count = u16(eocd + 10);
  if (count > MAX_ENTRIES) throw new Error("bad_file");
  let p = u32(eocd + 16);
  const out: Entry[] = [];
  for (let k = 0; k < count; k++) {
    if (p + 46 > buf.length || u32(p) !== 0x02014b50) throw new Error("bad_file");
    const nlen = u16(p + 28);
    out.push({ name: utf8.decode(buf.subarray(p + 46, p + 46 + nlen)), method: u16(p + 10), csize: u32(p + 20), size: u32(p + 24), offset: u32(p + 42) });
    p += 46 + nlen + u16(p + 30) + u16(p + 32);
  }
  return out;
}

// Décompression native (navigateur, WebView, Node), arrêtée au-delà de MAX_ENTRY : une archive piégée ne remplit pas la mémoire.
async function inflate(raw: Uint8Array) {
  const reader = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_ENTRY) { await reader.cancel(); throw new Error("bad_file"); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function read(buf: Uint8Array, e: Entry): Promise<string> {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (e.size > MAX_ENTRY || e.offset + 30 > buf.length || v.getUint32(e.offset, true) !== 0x04034b50) throw new Error("bad_file");
  const start = e.offset + 30 + v.getUint16(e.offset + 26, true) + v.getUint16(e.offset + 28, true);
  const raw = buf.subarray(start, start + e.csize);
  if (e.method === 0) return utf8.decode(raw);
  if (e.method === 8) return utf8.decode(await inflate(raw).catch(() => { throw new Error("bad_file"); }));
  throw new Error("bad_file");
}

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
const clean = (s: string) => s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, TEXT_MAX);

async function docx(buf: Uint8Array) {
  const doc = entries(buf).find((e) => e.name === "word/document.xml");
  if (!doc) throw new Error("bad_file");
  const xml = await read(buf, doc);
  return clean(decode(xml.replace(/<w:tab\/>/g, "\t").replace(/<\/w:p>/g, "\n").replace(/<\/w:tc>/g, " | ").replace(/<[^>]+>/g, "")));
}

async function xlsx(buf: Uint8Array) {
  const list = entries(buf);
  const shared = list.find((e) => e.name === "xl/sharedStrings.xml");
  const strings = shared ? [...(await read(buf, shared)).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, ""))) : [];
  const sheets = list.filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  if (!sheets.length) throw new Error("bad_file");
  const xmls = await Promise.all(sheets.map((s) => read(buf, s)));
  const rows = xmls.flatMap((xml) =>
    [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) =>
      [...r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
        .map(([, attrs, body = ""]) => {
          const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
          if (/t="s"/.test(attrs)) return strings[Number(v)] ?? "";
          if (/t="inlineStr"/.test(attrs)) return decode(body.replace(/<[^>]+>/g, ""));
          return v === undefined ? "" : decode(v);
        })
        .filter((c) => c.trim() !== "")
        .join(" | "),
    ).filter(Boolean),
  );
  return clean(rows.join("\n"));
}

export async function documentText(mime: string, buf: Uint8Array): Promise<string> {
  if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return docx(buf);
  if (mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") return xlsx(buf);
  if (mime === "text/plain" || mime === "text/csv") return clean(utf8.decode(buf).replace(/[;\t]/g, " | ")); // la virgule reste : décimale française (« 1,20 »)
  throw new Error("bad_file");
}
