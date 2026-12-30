import { beforeAll, describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";
const repo = await import("./repo");
const pf = await import("./profiles");
const wf = await import("./workflow");
const feed = await import("./feed");

let m1: string, m2: string, c1: string, c2: string;
const joiner = (id: string) => ({ id, role: "menuisier" as const, name: "Alu" });
const client = (id: string) => ({ id, role: "client" as const });
const post = (who: string, body: string, items: Parameters<typeof feed.createPost>[1]["items"] = [], city = "Ivandry") => feed.createPost(client(who), { body, items, city, files: [] });
const profile = (id: string, name: string, city: string, zones: string[]) => pf.saveOwnProfile(id, name, { displayName: name, city, bio: "", specialties: ["fenetres"], logo: "", zones, sinceYear: null, published: true });

beforeAll(async () => {
  m1 = (await repo.createUser("fm1@ex.mg", "Rabe Alu", "h", "menuisier", "034 51 111 11"))!;
  m2 = (await repo.createUser("fm2@ex.mg", "Sud Alu", "h", "menuisier", "034 52 222 22"))!;
  c1 = (await repo.createUser("fc1@ex.mg", "Hery Rakoto", "h", "client", "033 53 333 33"))!;
  c2 = (await repo.createUser("fc2@ex.mg", "Noro Andry", "h", "client", "033 54 444 44"))!;
  await profile(m1, "Rabe Alu", "Antananarivo", ["Ivandry"]);
  await profile(m2, "Sud Alu", "Toliara", []);
});

describe("fil des demandes", () => {
  let id: string;

  it("seul un client publie ; texte libre ou ouvrage guidé à moitié rempli", async () => {
    expect(await feed.createPost(joiner(m1), { body: "x", items: [], city: "", files: [] })).toEqual({ ok: false, error: "forbidden" });
    const r = await post(c1, "Je veux une fenêtre coulissante blanche 1,5 m x 1 m", [{ work: "fenetre", width: 1500, height: 1000, finish: "blanc" }]);
    expect(r.ok).toBe(true);
    id = (r as { id: string }).id;
    const { items } = await feed.listFeed(joiner(m1));
    expect(items[0]).toMatchObject({ id, own: false, quotes: 0, myQuote: null, status: "open", chosenBy: null, author: { name: "Hery Rakoto" } });
  });

  it("refuse un fichier dont le contenu ne correspond pas au type annoncé", async () => {
    const fake = Buffer.from("pas une image").toString("base64");
    expect(await feed.createPost(client(c1), { body: "photo", items: [], city: "", files: [{ name: "a.jpg", mime: "image/jpeg", data: fake }] })).toEqual({ ok: false, error: "bad_file" });
  });

  it("le menuisier répond par un devis prérempli et rattaché, un seul par demande", async () => {
    expect((await feed.quoteForPost(joiner(m1), "00000000-0000-0000-0000-000000000000")).ok).toBe(false);
    const r = await feed.quoteForPost(joiner(m1), id);
    expect(r.ok).toBe(true);
    const qid = (r as { id: string }).id;
    const q = await repo.getQuote(m1, qid);
    expect(q).toMatchObject({ status: "draft", clientId: null, client: { name: "Hery Rakoto", phone: "", email: "", address: "Ivandry", accountId: c1 } }); // ni téléphone ni e-mail
    expect(q?.lines[0]).toMatchObject({ category: "fenetre", width: 1500, height: 1000, finish: "blanc" });
    expect(q!.lines[0].unit).toBeGreaterThan(0); // ses prix sont déjà posés
    expect(q?.request?.intake?.checks[0].keys).toEqual(expect.arrayContaining(["opening", "qty"]));
    expect(await feed.quoteForPost(joiner(m1), id)).toEqual({ ok: true, id: qid });
    expect((await feed.listFeed(joiner(m1))).items[0]).toMatchObject({ quotes: 0, myQuote: { id: qid, status: "draft" } }); // un brouillon n'est pas encore une réponse
    expect(await wf.listClientQuotes(c1)).toEqual([]); // rien chez le client tant que ce n'est pas envoyé
  });

  it("le client ne voit que les devis envoyés, avec leur montant ; un autre menuisier voit qui a répondu, sans montant", async () => {
    const m2q = (await feed.quoteForPost(joiner(m2), id)) as { id: string };
    expect((await feed.getPost(client(c1), id))?.quoteList).toEqual([]); // brouillons : invisibles du client
    const mine = (await feed.getPost(joiner(m1), id))!.quoteList.find((q) => q.mine)!;
    expect((await wf.applyAction(m1, mine.id, { type: "send" })).ok).toBe(true); // rattaché au client à l'envoi
    const forClient = await feed.getPost(client(c1), id);
    expect(forClient?.quotes).toBe(1);
    expect(forClient?.quoteList).toHaveLength(1);
    expect(forClient!.quoteList[0]).toMatchObject({ id: mine.id, local: true, rating: { count: 0 } });
    expect(forClient!.quoteList[0].ttc).toBeGreaterThan(0);
    const forM2 = await feed.getPost(joiner(m2), id);
    expect(forM2?.quoteList.find((q) => q.id === mine.id)).toMatchObject({ ttc: null, perks: null });
    expect(forM2?.quoteList.find((q) => q.id === m2q.id)?.mine).toBe(true); // son brouillon, à lui seul
    expect((await feed.getPost(client(c2), id))?.quoteList.every((q) => q.ttc === null)).toBe(true);
  });

  it("devis accepté : la demande est pourvue et sort de « Pour vous »", async () => {
    const mine = (await feed.getPost(client(c1), id))!.quoteList[0];
    const rev = (await repo.getQuote(m1, mine.id))!.rev ?? 0;
    expect(await wf.applyAction(c1, mine.id, { type: "accept", rev })).toMatchObject({ ok: true });
    expect(await feed.getPost(client(c1), id)).toMatchObject({ status: "chosen", chosenBy: "Rabe Alu" }); // le badge change tout seul
    expect((await feed.listFeed(joiner(m2), { forYou: true })).items.some((p) => p.id === id)).toBe(false);
    expect((await feed.quoteForPost(joiner(m2), id)).ok).toBe(true); // son brouillon existant reste accessible
  });

  it("réactions : une par compte, modifiable et retirable", async () => {
    const r = (await post(c2, "Porte vitrée 0,9 x 2,1")) as { id: string };
    await feed.react(joiner(m1), r.id, "interested");
    await feed.react(client(c1), r.id, "useful");
    await feed.react(client(c1), r.id, "bravo");
    let p = await feed.getPost(client(c1), r.id);
    expect(p?.reactions).toEqual({ interested: 1, bravo: 1 });
    expect(p?.mine).toBe("bravo");
    await feed.react(client(c1), r.id, null);
    p = await feed.getPost(client(c1), r.id);
    expect(p?.reactions.bravo).toBeUndefined();
    await feed.react(client(c1), r.id, "🎉"); // emoji libre
    expect((await feed.getPost(client(c1), r.id))?.reactions).toEqual({ interested: 1, "🎉": 1 });
  });

  it("« Pour vous » met devant la demande de ma zone, et ne montre pas les miennes", async () => {
    const near = (await post(c2, "Fenêtre coulissante 120 x 100", [], "Ivandry")) as { id: string };
    const far = (await post(c2, "Fenêtre coulissante 120 x 100", [], "Toliara")) as { id: string };
    const forM1 = (await feed.listFeed(joiner(m1), { forYou: true })).items.map((p) => p.id);
    expect(forM1.indexOf(near.id)).toBeLessThan(forM1.indexOf(far.id));
    const forM2 = (await feed.listFeed(joiner(m2), { forYou: true })).items.map((p) => p.id);
    expect(forM2.indexOf(far.id)).toBeLessThan(forM2.indexOf(near.id));
  });

  it("l'administration lit le fil, sans voir les montants, et peut publier", async () => {
    const admin = (await repo.createUser("fadm@ex.mg", "Admin", "h", "admin", "034 59 999 99"))!;
    const viewer = { id: admin, role: "admin" as const };
    expect((await feed.listFeed(viewer)).items.some((p) => p.id === id)).toBe(true);
    expect((await feed.getPost(viewer, id))?.quoteList.every((q) => q.ttc === null && q.perks === null)).toBe(true);
    expect(await feed.createPost(viewer, { body: "x", items: [], city: "", files: [] })).toMatchObject({ ok: true });
  });

  it("une demande retirée disparaît du fil des autres", async () => {
    const r = (await post(c2, "Porte vitrée 0,9 x 2,1")) as { id: string };
    expect(await feed.closePost(client(c1), r.id)).toBe(false); // pas la mienne
    expect(await feed.closePost(client(c2), r.id)).toBe(true);
    expect(await feed.getPost(joiner(m1), r.id)).toBeNull();
    expect((await feed.listFeed(joiner(m1))).items.some((p) => p.id === r.id)).toBe(false);
    expect((await feed.quoteForPost(joiner(m1), r.id)).ok).toBe(false);
  });
});

describe("faire connaissance", () => {
  it("demande, acceptation par la demande inverse, retrait", async () => {
    expect(await feed.befriend(c1, m1)).toBe("sent");
    expect(await feed.acquaintance(m1, c1)).toBe("received");
    expect(await feed.befriend(m1, c1)).toBe("known");
    expect((await feed.listAcquaintances(c1)).known.map((a) => a.id)).toEqual([m1]);
    await feed.unfriend(c1, m1);
    expect(await feed.acquaintance(c1, m1)).toBe("none");
    expect(await feed.befriend(c1, c1)).toBeNull();
  });

  it("l'administration publie pour un public choisi (vidéo courte permise) ; chacun ne voit que ce qui le concerne", async () => {
    const a = (await repo.createUser("fadmin@ex.mg", "AluMg", "h", "admin", "034 58 888 88"))!;
    const admin = { id: a, role: "admin" as const };
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(52)]).toString("base64");
    const pro = await feed.createPost(admin, { body: "Pour les menuisiers https://youtu.be/abc", items: [], city: "", files: [{ name: "tuto.mp4", mime: "video/mp4", data: mp4 }], audience: "menuisier" });
    const cli = await feed.createPost(admin, { body: "Pour les clients", items: [], city: "", files: [], audience: "client" });
    if (!pro.ok || !cli.ok) throw new Error("publication");
    expect(await feed.createPost(client(c1), { body: "vidéo", items: [], city: "", files: [{ name: "v.mp4", mime: "video/mp4", data: mp4 }] })).toEqual({ ok: false, error: "bad_file" });
    const ids = async (v: { id: string; role: "client" | "menuisier" | "admin" }) => (await feed.listFeed(v)).items.map((p) => p.id);
    expect(await ids(joiner(m1))).toContain(pro.id);
    expect(await ids(joiner(m1))).not.toContain(cli.id);
    expect(await ids(client(c1))).toContain(cli.id);
    expect(await ids(client(c1))).not.toContain(pro.id);
    expect(await ids(admin)).toEqual(expect.arrayContaining([pro.id, cli.id]));
    expect(await feed.getPost(client(c1), pro.id)).toBeNull();
    expect(await feed.react(client(c1), pro.id, "useful")).toBe(false);
    expect((await feed.getPost(joiner(m1), pro.id))?.audience).toBe("menuisier");
    // filtre rapide « demandes de devis » : sans les publications de l'équipe, dans les deux fils
    for (const forYou of [false, true]) {
      const only = (await feed.listFeed(joiner(m1), { requests: true, forYou })).items;
      expect(only.length).toBeGreaterThan(0);
      expect(only.every((p) => p.author.role === "client")).toBe(true);
    }
  });

  it("l'administration réagit et commente sous le profil AluMg, jamais sous son compte", async () => {
    const a = (await repo.createUser("fadm2@ex.mg", "Rakoto Admin", "h", "admin", "034 57 777 77"))!;
    const admin = { id: a, role: "admin" as const };
    const p = await feed.createPost(admin, { body: "Nouveauté", items: [], city: "", files: [] });
    if (!p.ok) throw new Error(p.error);
    expect(await feed.react(admin, p.id, "love")).toBe(true);
    expect((await feed.addComment(admin, p.id, { body: "Merci à tous" })).ok).toBe(true);
    const d = (await feed.getPost(client(c1), p.id))!;
    expect(d.author).toMatchObject({ name: "AluMg", avatar: "/brand/mark.svg" });
    expect(d.commentList[0].author.name).toBe("AluMg");
    expect(JSON.stringify(d)).not.toContain("Rakoto");
    expect(d.reactions).toEqual({ love: 1 });
  });
});
