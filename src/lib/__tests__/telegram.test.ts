import { describe, expect, it } from "vitest";
import { escapeHtml, formatItem, itemKeyboard } from "../telegram";
import type { FeedEntry } from "../types";

const entry = (over: Partial<FeedEntry> = {}): FeedEntry => ({
  id: "11111111-1111-1111-1111-111111111111", sourceId: "s", sourceTitle: "Fonte <X>", lang: "pt", kind: "news",
  title: "A & B <script>", url: "https://x.com/a?b=1&c=2", summary: "resumo", imageUrl: null, mediaUrl: null, embedId: null,
  durationSec: null, publishedAt: "2026-12-20T10:00:00Z", liked: 0, saved: false, progressPct: 0, ...over,
});

describe("telegram", () => {
  it("escapa HTML no título e na fonte", () => {
    const t = formatItem(entry());
    expect(t).toContain("A &amp; B &lt;script&gt;");
    expect(t).toContain("Fonte &lt;X&gt;");
    expect(t).not.toContain("<script>");
  });
  it("resumo longo é cortado", () => {
    expect(formatItem(entry({ summary: "x".repeat(500) })).length).toBeLessThan(450);
  });
  it("callback_data cabe no limite de 64 bytes do Telegram", () => {
    for (const b of itemKeyboard(entry()).inline_keyboard[0]) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
  });
  it("escapeHtml", () => expect(escapeHtml("<&>")).toBe("&lt;&amp;&gt;"));
});
