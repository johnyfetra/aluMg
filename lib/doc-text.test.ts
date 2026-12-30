import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { documentText } from "./doc-text";

// Petite archive zip (entrées compressées), comme celles qu'écrivent Word et Excel.
function zip(files: Record<string, string>) {
  const locals: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text, "utf8"), comp = deflateRawSync(data), n = Buffer.from(name);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    locals.push(h, n, comp); central.push(c, n);
    offset += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, e]);
}
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

describe("texte des documents de demande", () => {
  it("Word : paragraphes et tableaux", async () => {
    const xml = `<w:document><w:body><w:p><w:r><w:t>Devis Mme Rasoa &amp; fils</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Fenêtre coulissante</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>120 x 100</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`;
    const text = await documentText(DOCX, zip({ "[Content_Types].xml": "<x/>", "word/document.xml": xml }));
    expect(text).toContain("Devis Mme Rasoa & fils");
    expect(text).toMatch(/Fenêtre coulissante\s*\n?\s*\| 120 x 100/);
  });
  it("Excel : chaque ligne du tableau devient une ligne de texte (textes partagés, nombres, cellules en ligne)", async () => {
    const shared = `<sst><si><t>Ouvrage</t></si><si><t>Largeur</t></si><si><t>Fenêtre</t></si></sst>`;
    const sheet = `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>120</v></c><c r="C2" t="inlineStr"><is><t>× 2</t></is></c></row></sheetData></worksheet>`;
    expect(await documentText(XLSX, zip({ "xl/sharedStrings.xml": shared, "xl/worksheets/sheet1.xml": sheet }))).toBe("Ouvrage | Largeur\nFenêtre | 120 | × 2");
  });
  it("CSV au point-virgule : la virgule décimale reste", async () => {
    expect(await documentText("text/csv", Buffer.from("Fenêtre;1,20;1,00;2"))).toBe("Fenêtre | 1,20 | 1,00 | 2");
  });
  it("refuse une archive sans le contenu attendu ou abîmée", async () => {
    await expect(documentText(DOCX, zip({ "autre.xml": "<x/>" }))).rejects.toThrow("bad_file");
    await expect(documentText(XLSX, Buffer.from("PK pas une archive"))).rejects.toThrow("bad_file");
  });
});
