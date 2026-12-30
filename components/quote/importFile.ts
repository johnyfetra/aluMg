"use client";
import { documentText } from "@/lib/doc-text";
import { IMPORT_MAX, IMPORT_MIME } from "@/lib/import-draft";

// Lecture d'une demande de client, entièrement sur l'appareil (gratuit, hors ligne compris dans l'application) :
// photo → OCR Tesseract (français) ; PDF → texte de PDF.js, ou OCR des pages s'il est scanné ; Word, Excel, CSV, texte → lib/doc-text.ts.
// Les fichiers de l'OCR sont servis par l'app elle-même (/ocr, voir scripts/copy-ocr-assets.mjs).
const BY_EXT: Record<string, keyof typeof IMPORT_MIME> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv", txt: "text/plain",
};
const PDF_PAGES = 4; // pages lues au plus dans un PDF (une demande dépasse rarement)

const asset = (name: string) => new URL(`/ocr/${name}`, location.origin).href;

async function ocr(images: HTMLCanvasElement[], onStep?: (s: string) => void): Promise<string> {
  const { createWorker, PSM } = await import("tesseract.js");
  onStep?.("ocr");
  const worker = await createWorker("fra", 1, { workerPath: asset("worker.min.js"), corePath: asset("tesseract-core-simd-lstm.wasm.js"), langPath: new URL("/ocr", location.origin).href, gzip: true });
  try {
    // découpage automatique de la page (pas un seul bloc) et espaces gardés : les lignes et colonnes d'un relevé restent lisibles
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });
    const texts: string[] = [];
    for (const img of images) texts.push((await worker.recognize(img)).data.text);
    return texts.join("\n");
  } finally {
    await worker.terminate();
  }
}

// Photo redessinée sans ses métadonnées (une résolution déclarée fausse, fréquente sur les images WhatsApp, fait rater l'OCR) et redressée (EXIF).
async function redraw(file: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("bad_file"); });
  const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
  canvas.getContext("2d")!.drawImage(img, 0, 0);
  img.close();
  return canvas;
}

async function pdfText(bytes: Uint8Array, onStep?: (s: string) => void): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = asset("pdf.worker.min.mjs");
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const pages = Math.min(doc.numPages, PDF_PAGES);
  const lines: string[] = [];
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n);
    // lignes du PDF : morceaux de texte regroupés par hauteur, dans l'ordre de lecture
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const it of (await page.getTextContent()).items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5] / 3);
      rows.set(y, [...(rows.get(y) ?? []), { x: it.transform[4], s: it.str }]);
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) lines.push(rows.get(y)!.sort((a, b) => a.x - b.x).map((c) => c.s).join(" | "));
  }
  const text = lines.join("\n");
  if (text.replace(/\s/g, "").length > 20) return text;
  // PDF scanné (une image par page) : on lit les pages en image
  const canvases: HTMLCanvasElement[] = [];
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n);
    const view = page.getViewport({ scale: 2 });
    const canvas = Object.assign(document.createElement("canvas"), { width: view.width, height: view.height });
    await page.render({ canvas, viewport: view }).promise;
    canvases.push(canvas);
  }
  return ocr(canvases, onStep);
}

// Fichier choisi → texte de la demande. Erreurs : bad_file (format), too_big.
export async function fileText(file: File, onStep?: (s: string) => void): Promise<string> {
  if (file.size > IMPORT_MAX * 3) throw new Error("too_big"); // une photo très lourde est d'abord réduite par le navigateur
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = (file.type in IMPORT_MIME ? file.type : BY_EXT[ext]) as keyof typeof IMPORT_MIME | undefined;
  if (!mime && !file.type.startsWith("image/")) throw new Error("bad_file");
  if (!mime || IMPORT_MIME[mime] === "image") return ocr([await redraw(file)], onStep);
  if (file.size > IMPORT_MAX) throw new Error("too_big");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (IMPORT_MIME[mime] === "pdf") return pdfText(bytes, onStep);
  return documentText(mime, bytes);
}
