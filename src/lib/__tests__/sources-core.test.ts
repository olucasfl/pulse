import { describe, expect, it } from "vitest";
import { parsePodcastSearch } from "../sources-core";
import { TOOLS } from "../mcp/tools";

describe("busca de podcasts e ferramentas novas do MCP", () => {
  it("só devolve podcast que tem endereço de feed http(s)", () => {
    const hits = parsePodcastSearch({ results: [
      { collectionName: "Flow Podcast", artistName: "Flow", feedUrl: "https://feeds.blubrry.com/feeds/flowpdc.xml", genres: ["Podcasts", "Sociedade e cultura"] },
      { collectionName: "Sem feed" },
      { collectionName: "Esquisito", feedUrl: "javascript:alert(1)" },
    ] });
    expect(hits).toEqual([{ nome: "Flow Podcast", autor: "Flow", feed: "https://feeds.blubrry.com/feeds/flowpdc.xml", generos: ["Sociedade e cultura"] }]);
    expect(parsePodcastSearch(null)).toEqual([]);
  });
  it("add_source e refresh_now exigem escrita; search_podcasts só lê", () => {
    const t = (n: string) => TOOLS.find((x) => x.name === n)!;
    expect(t("add_source").annotations.readOnlyHint).toBe(false);
    expect(t("refresh_now").annotations.readOnlyHint).toBe(false);
    expect(t("search_podcasts").annotations.readOnlyHint).toBe(true);
  });
});
