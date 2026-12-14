import { describe, expect, it } from "vitest";
import { licenceState } from "./licence";

const DAY = 864e5;
const t0 = Date.parse("2026-12-14T08:00:00.000Z");
const on = { enforced: true, startedAt: new Date(t0).toISOString(), serverNow: new Date(t0).toISOString(), days: 30, localAt: t0, maxLocal: t0 };

describe("licence de l'application", () => {
  it("interrupteur éteint ou jamais contrôlé : gratuit", () => {
    expect(licenceState(null, t0)).toEqual({ state: "free" });
    expect(licenceState({ enforced: false, localAt: t0, maxLocal: t0 }, t0 + 30 * DAY)).toEqual({ state: "free" });
  });
  it("un mois d'essai compté depuis le serveur, puis fin", () => {
    expect(licenceState(on, t0)).toMatchObject({ state: "trial", left: 30 });
    expect(licenceState(on, t0 + 29.5 * DAY)).toMatchObject({ state: "trial", left: 1 });
    expect(licenceState(on, t0 + 30 * DAY)).toEqual({ state: "expired" });
    expect(licenceState({ ...on, serverNow: new Date(t0 + 31 * DAY).toISOString() }, t0)).toEqual({ state: "expired" });
  });
  it("reculer l'horloge du téléphone ne rend pas de jours", () => {
    expect(licenceState({ ...on, maxLocal: t0 + 30 * DAY }, t0)).toEqual({ state: "expired" });
  });
});
