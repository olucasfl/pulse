import { describe, expect, it } from "vitest";
import { cleanCommunitySummary, communityFeedFor, inferKind } from "../ingest/community";

describe("communityFeedFor", () => {
  it.each([
    ["r/brasil", "https://www.reddit.com/r/brasil/top/.rss?t=day"],
    ["/r/brdev", "https://www.reddit.com/r/brdev/top/.rss?t=day"],
    ["https://www.reddit.com/r/programming/", "https://www.reddit.com/r/programming/top/.rss?t=day"],
    ["https://old.reddit.com/r/linux/comments/abc/titulo/", "https://www.reddit.com/r/linux/top/.rss?t=day"],
    ["@fulano.bsky.social", "https://bsky.app/profile/fulano.bsky.social/rss"],
    ["https://bsky.app/profile/nytimes.com", "https://bsky.app/profile/nytimes.com/rss"],
    ["@gargron@mastodon.social", "https://mastodon.social/@gargron.rss"],
    ["#brasil@mastodon.social", "https://mastodon.social/tags/brasil.rss"],
  ])("%s", (input, feed) => expect(communityFeedFor(input)?.feedUrl).toBe(feed));

  it.each(["https://exemplo.com/feed.xml", "@canal", "https://www.youtube.com/@x", "texto qualquer", "https://www.reddit.com/r/brasil/.rss"])(
    "ignora %s",
    (input) => expect(communityFeedFor(input)).toBeNull(),
  );
});

describe("inferKind", () => {
  it("a escolha da pessoa vence", () => expect(inferKind("https://exemplo.com/f", "news", "community")).toBe("community"));
  it("vídeo e podcast detectados no feed são mantidos", () => {
    expect(inferKind("https://www.reddit.com/x.rss", "video")).toBe("video");
    expect(inferKind("https://exemplo.com/p", "podcast")).toBe("podcast");
  });
  it.each([
    "https://www.reddit.com/r/brasil/top/.rss?t=day",
    "https://hnrss.org/frontpage",
    "https://mastodon.social/tags/brasil.rss",
    "https://mastodon.social/@gargron.rss",
    "https://lemmy.world/feeds/c/technology.xml?sort=Hot",
    "https://trends.google.com/trending/rss?geo=BR",
    "https://bsky.app/profile/a.bsky.social/rss",
  ])("%s é comunidade", (u) => expect(inferKind(u, "news")).toBe("community"));
  it("site comum continua notícia", () => expect(inferKind("https://g1.globo.com/rss/g1/", "news")).toBe("news"));
  it("tipo inválido é ignorado", () => expect(inferKind("https://g1.globo.com/rss", "news", "xyz")).toBe("news"));
});

describe("cleanCommunitySummary", () => {
  it("tira o rodapé de post do Reddit", () => {
    expect(cleanCommunitySummary("submitted by /u/fulano [link] [comments]")).toBeNull();
    expect(cleanCommunitySummary("Texto do post submitted by /u/fulano [link] [comments]")).toBe("Texto do post");
  });
  it("mantém resumo normal e null", () => {
    expect(cleanCommunitySummary("Resumo")).toBe("Resumo");
    expect(cleanCommunitySummary(null)).toBeNull();
  });
});
