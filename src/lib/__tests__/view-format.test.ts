import { describe, expect, it } from "vitest";
import { chapters, cleanDescription, fmtTime, paragraphs, parseTimestamp, readMinutes, safeHref, segments } from "../view-format";

describe("view-format", () => {
  it("formata e lê minutagens", () => {
    expect(fmtTime(75)).toBe("1:15");
    expect(fmtTime(3723)).toBe("1:02:03");
    expect(parseTimestamp("1:02:03")).toBe(3723);
    expect(parseTimestamp("12:34")).toBe(754);
    expect(parseTimestamp("12:75")).toBeNull();
    expect(parseTimestamp("abc")).toBeNull();
  });
  it("tempo de leitura nunca é zero", () => {
    expect(readMinutes("oi")).toBe(1);
    expect(readMinutes("a ".repeat(600))).toBe(3);
  });
  it("separa link, hashtag e minutagem", () => {
    const s = segments("Veja https://exemplo.com/a, #Fé e 00:30 ou 1:02:03.");
    expect(s.filter((x) => x.t !== "text").map((x) => `${x.t}:${x.v}`)).toEqual(["link:https://exemplo.com/a", "tag:#Fé", "time:00:30", "time:1:02:03"]);
    expect(s.map((x) => x.v).join("")).toBe("Veja https://exemplo.com/a, #Fé e 00:30 ou 1:02:03.");
  });
  it("não vê minutagem em horário inválido nem em número comprido", () => {
    expect(segments("às 99:99").some((x) => x.t === "time")).toBe(false);
    expect(segments("v1.2:30:45:12").some((x) => x.t === "time")).toBe(false);
  });
  it("capítulos exigem dois e ordem crescente", () => {
    expect(chapters("0:00 Início\n2:10 Tema\ntexto")).toEqual([{ sec: 0, label: "Início" }, { sec: 130, label: "Tema" }]);
    expect(chapters("0:00 Só um")).toEqual([]);
    expect(chapters("5:00 A\n1:00 B")).toEqual([]);
  });
  it("parágrafos e limpeza", () => {
    expect(paragraphs("a\nb\n\n\nc")).toEqual([["a", "b"], ["c"]]);
    expect(cleanDescription("<p>Oi &amp; tchau</p><p>x<br>y</p>")).toBe("Oi & tchau\n\nx\ny");
  });
  it("só http(s) vira link", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("https://a.com/x")).toBe("https://a.com/x");
  });
});
