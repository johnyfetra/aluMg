import { describe, expect, it } from "vitest";
import type { NotificationView } from "@/lib/notifications";
import { freshAlerts } from "./alerts";

const n = (p: Partial<NotificationView>): NotificationView => ({ id: "1", quoteId: null, postId: null, number: "", project: "", lineId: null, kind: "send", message: "", read: false, at: "2026-12-31T10:00:00.000Z", ...p });

describe("notifications de l'application selon l'espace", () => {
  const items = [n({ id: "a", kind: "feed_request", postId: "p" }), n({ id: "b", kind: "send", quoteId: "q" }), n({ id: "c", kind: "feed_reminder", postId: "p", read: true }), n({ id: "d", kind: "progress", quoteId: "q", at: "2026-12-30T10:00:00.000Z" })];
  it("menuisier : demandes du fil seulement", () => {
    expect(freshAlerts(items, "", false).map((x) => x.id)).toEqual(["a"]);
  });
  it("client : nouvelles de ses devis seulement, plus récentes que la dernière montrée", () => {
    expect(freshAlerts(items, "", true).map((x) => x.id)).toEqual(["b", "d"]);
    expect(freshAlerts(items, "2026-12-30T12:00:00.000Z", true).map((x) => x.id)).toEqual(["b"]);
  });
});
