// Fichiers de lecture locale des demandes (OCR Tesseract, PDF.js), servis par le site depuis /ocr : aucun service externe ni CDN (la CSP les bloque).
// Lancé après chaque installation (npm postinstall) ; l'application les embarque aussi (appli/publish-update.sh) pour lire hors ligne.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const dir = (pkg) => dirname(require.resolve(`${pkg}/package.json`));
const out = "public/ocr";
mkdirSync(out, { recursive: true });
const files = [
  [join(dir("tesseract.js"), "dist/worker.min.js"), "worker.min.js"],
  [join(dir("tesseract.js-core"), "tesseract-core-simd-lstm.wasm.js"), "tesseract-core-simd-lstm.wasm.js"], // WebAssembly SIMD : Chrome 91+, Safari 16.4+
  [join(dir("@tesseract.js-data/fra"), "4.0.0_best_int/fra.traineddata.gz"), "fra.traineddata.gz"], // modèle français compact (~0,7 Mo)
  [join(dir("pdfjs-dist"), "build/pdf.worker.min.mjs"), "pdf.worker.min.mjs"],
];
for (const [from, to] of files) copyFileSync(from, join(out, to));
console.log(`OCR : ${files.length} fichiers copiés dans ${out}`);
