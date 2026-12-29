import { describe, expect, it } from "vitest";
import { fileResponse } from "./file-response";

const f = { name: "a b.mp4", mime: "video/mp4", bytes: Buffer.from("0123456789") };
const get = (range?: string) => fileResponse(new Request("https://x.mg/f", { headers: range ? { range } : {} }), f, true);

describe("fichier rendu par plages", () => {
  it("entier, morceau, fin, hors limites", async () => {
    const all = get();
    expect(all.status).toBe(200);
    expect(all.headers.get("content-security-policy")).toContain("sandbox");
    expect(all.headers.get("content-disposition")).toBe("inline; filename*=UTF-8''a%20b.mp4");
    const part = get("bytes=2-4");
    expect([part.status, part.headers.get("content-range"), await part.text()]).toEqual([206, "bytes 2-4/10", "234"]);
    expect(await get("bytes=-3").text()).toBe("789");
    expect(get("bytes=20-").status).toBe(416);
  });
});
