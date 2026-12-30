import { describe, expect, it } from "vitest";
import { draftFromPost } from "./feed-draft";
import { itemsOf, type RawItem, toMm } from "./photo-quote";

const raw = (p: Partial<RawItem>): RawItem => ({ work: "fenetre", opening: "inconnu", width: null, height: null, unit: "inconnu", qty: null, note: "", ...p });

describe("devis depuis une photo : normalisation", () => {
  it("reconnaît l'unité quand elle n'est pas écrite, comme un menuisier lit une note", () => {
    expect(toMm(120, 100, "inconnu")).toEqual({ width: 1200, height: 1000 });
    expect(toMm(1.5, 1.2, "inconnu")).toEqual({ width: 1500, height: 1200 });
    expect(toMm(600, 600, "inconnu")).toEqual({ width: 600, height: 600 });
    expect(toMm(200, 210, "inconnu")).toEqual({ width: 2000, height: 2100 }); // porte en cm
    expect(toMm(1200, 1000, "inconnu")).toEqual({ width: 1200, height: 1000 });
  });
  it("garde l'unité écrite si elle donne des cotes possibles, sinon la corrige ; écarte l'impossible", () => {
    expect(toMm(1.2, 1, "m")).toEqual({ width: 1200, height: 1000 });
    expect(toMm(120, 100, "mm")).toEqual({ width: 1200, height: 1000 }); // 120 mm : impossible, c'était des cm
    expect(toMm(90000, 5, "inconnu")).toEqual({});
    expect(toMm(null, null, "cm")).toEqual({});
  });
  it("type et cotes suffisent : le reste par défaut, à vérifier ; rien d'exploitable est ignoré", () => {
    const items = itemsOf({ text: "", items: [
      raw({ width: 120, height: 100, qty: 2, opening: "coulissant" }),
      raw({ work: "porte", width: 90, height: 210, unit: "cm" }),
      raw({ work: "inconnu", width: null, height: null }),
      raw({ work: "inconnu", width: 1.4, height: 1.2, unit: "m", qty: 0 }),
    ] });
    expect(items).toEqual([
      { work: "fenetre", opening: "coulissant", width: 1200, height: 1000, qty: 2 },
      { work: "porte", width: 900, height: 2100 },
      { width: 1400, height: 1200 },
    ]);
    const d = draftFromPost(items, "", "");
    expect(d.lines.map((l) => [l.category, l.width, l.height, l.qty])).toEqual([["fenetre", 1200, 1000, 2], ["porte", 900, 2100, 1], ["fenetre", 1400, 1200, 1]]);
    expect(d.intake.checks.find((c) => c.lineId === d.lines[1].id)?.keys).toContain("opening");
  });
  it("réponse du modèle malformée : aucun ouvrage plutôt qu'une erreur", () => {
    expect(itemsOf({ text: "x", items: null as unknown as RawItem[] })).toEqual([]);
  });
});

describe("brouillon depuis une photo", async () => {
  const { photoDraft } = await import("./photo-draft");
  const { DEFAULT_SETTINGS } = await import("./model");
  it("ouvrages chiffrés au tarif du menuisier, points à vérifier gardés ; texte seul : lu par l'analyseur de demandes", () => {
    const d = photoDraft({ items: [{ work: "fenetre", opening: "coulissant", width: 1200, height: 1000, qty: 2 }], text: "2 fenêtres 120x100" }, DEFAULT_SETTINGS);
    expect(d.lines[0].unit).toBeGreaterThan(0);
    expect(d.request).toMatchObject({ fromPhoto: true, message: "2 fenêtres 120x100" });
    expect(d.request.intake?.checks.length).toBe(1);
    const t = photoDraft({ items: [], text: "porte ouvrante 90 x 210" }, DEFAULT_SETTINGS);
    expect(t.lines.map((l) => [l.category, l.width, l.height])).toEqual([["porte", 900, 2100]]);
  });
});

describe("enregistrement d'un devis depuis une photo", async () => {
  process.env.PGLITE_DIR ??= "memory://";
  const repo = await import("./repo");
  const { photoDraft } = await import("./photo-draft");
  it("garde le texte lu et les points à vérifier, jamais un rattachement à une demande du fil", async () => {
    const m = (await repo.createUser("photo@ex.mg", "Alu Photo", "h", "menuisier", "034 81 818 18", { verified: true }))!;
    const s = await repo.getSettings(m);
    const d = photoDraft({ items: [{ work: "fenetre", width: 1200, height: 1000 }], text: "fenêtre 120x100" }, s);
    const q = { id: "00000000-0000-4000-8000-0000000000f1", number: "", date: "", status: "draft" as const, client: { name: "Rasoa", phone: "", address: "", email: "" }, project: "", delay: "", notes: "", lines: d.lines, services: [], warranty: 12, discount: 0, progress: 0, rev: 0, terms: { tva: 0, deposit: 50, validityDays: 30 } };
    const saved = await repo.createQuote(m, { ...q, request: { ...d.request, postId: "00000000-0000-4000-8000-0000000000aa", fromFeed: true } });
    expect(saved.request).toEqual({ message: "fenêtre 120x100", siteAddress: "", wantedDate: "", fromPhoto: true, intake: d.request.intake });
    expect((await repo.createQuote(m, { ...q, id: "00000000-0000-4000-8000-0000000000f2", request: { message: "x", siteAddress: "", wantedDate: "" } })).request).toBeNull();
  });
});

describe("appel au modèle", async () => {
  const { readPhoto, itemsOf: items } = await import("./photo-quote");
  it("envoie la photo et le schéma strict, lit la réponse ; erreur du service : ai_unavailable", async () => {
    process.env.AI_GATEWAY_API_KEY = "test-key";
    const sent: { url: string; body: { model: string; response_format: { json_schema: { strict: boolean } }; messages: { content: unknown }[] }; auth: string }[] = [];
    const reading = { text: "2 fenêtres 120 x 100", items: [{ work: "fenetre", opening: "coulissant", width: 120, height: 100, unit: "inconnu", qty: 2, note: "" }] };
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get("authorization") ?? "" });
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reading) } }] }), { status: 200 });
    }) as typeof fetch;
    try {
      const r = await readPhoto("data:image/jpeg;base64,AAAA");
      expect(items(r)).toEqual([{ work: "fenetre", opening: "coulissant", width: 1200, height: 1000, qty: 2 }]);
      expect(sent[0].url).toBe("https://ai-gateway.vercel.sh/v1/chat/completions");
      expect(sent[0].auth).toBe("Bearer test-key");
      expect(sent[0].body.response_format.json_schema.strict).toBe(true);
      expect(JSON.stringify(sent[0].body.messages[1].content)).toContain("data:image/jpeg;base64,AAAA");
      globalThis.fetch = (async () => new Response('{"error":{"type":"customer_verification_required"}}', { status: 403 })) as unknown as typeof fetch;
      await expect(readPhoto("data:image/jpeg;base64,AAAA")).rejects.toThrow("ai_unavailable");
    } finally {
      globalThis.fetch = real;
      delete process.env.AI_GATEWAY_API_KEY;
    }
  });
});
