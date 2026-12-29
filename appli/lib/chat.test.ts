import { describe, expect, it } from "vitest";
import type { ConversationView } from "@/lib/chat";
import { newlyUnread } from "./chat";

const conv = (id: string, unread: number, more: Partial<ConversationView> = {}): ConversationView => ({
  id, unread, other: { id: "o", name: "Hery", avatar: "", role: "client", slug: "", logo: "" }, last: { body: "Bonjour", at: "", mine: false, files: 0, quote: false, receipt: null },
  updatedAt: "", favorite: false, muted: false, blocked: null, ephemeralSec: 0, ...more,
});

describe("notifications de messages", () => {
  it("seulement les nouveaux non-lus, hors discussion ouverte, conversation non muette, rien au premier chargement", () => {
    expect(newlyUnread(null, [conv("a", 3)], "")).toEqual([]);
    const before = [conv("a", 1), conv("b", 0), conv("c", 0), conv("d", 2)];
    const after = [conv("a", 2), conv("b", 1), conv("c", 1, { muted: true }), conv("d", 2), conv("e", 1)];
    expect(newlyUnread(before, after, "b").map((c) => c.id)).toEqual(["a", "e"]);
  });
});
