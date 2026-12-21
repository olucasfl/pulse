import { describe, expect, it } from "vitest";
import { anchorBox, nearestAnchor, nextSize, parseDock, safeInsets, stepAnchor } from "../dock";

describe("dock", () => {
  it("cada encaixe fica dentro da tela e longe da barra de baixo no celular", () => {
    for (const [vw, vh] of [[390, 844], [1440, 900]]) {
      for (const a of ["tl", "tr", "bl", "br", "bc"] as const) {
        const b = anchorBox(a, vw, vh, 384, 260);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(vw);
        expect(b.y + b.h).toBeLessThanOrEqual(vh - safeInsets(vw).bottom + 0.5);
      }
    }
  });
  it("largura nunca passa da tela", () => {
    expect(anchorBox("br", 390, 844, 560, 300).w).toBe(366);
  });
  it("soltar encaixa no canto mais perto", () => {
    expect(nearestAnchor({ x: 1200, y: 600, w: 300, h: 200 }, 1440, 900)).toBe("br");
    expect(nearestAnchor({ x: 130, y: 30, w: 300, h: 200 }, 1440, 900)).toBe("tl");
    expect(nearestAnchor({ x: 570, y: 650, w: 300, h: 200 }, 1440, 900)).toBe("bc");
  });
  it("setas andam entre encaixes", () => {
    expect(stepAnchor("br", "left")).toBe("bc");
    expect(stepAnchor("bc", "left")).toBe("bl");
    expect(stepAnchor("bl", "up")).toBe("tl");
    expect(stepAnchor("tr", "down")).toBe("br");
    expect(stepAnchor("bl", "left")).toBe("bl");
  });
  it("tamanho gira e lê preferência inválida com segurança", () => {
    expect(nextSize("l")).toBe("s");
    expect(parseDock("lixo")).toEqual({ anchor: "br", size: "m" });
    expect(parseDock('{"anchor":"tl","size":"l"}')).toEqual({ anchor: "tl", size: "l" });
    expect(parseDock('{"anchor":"zz","size":"x"}')).toEqual({ anchor: "br", size: "m" });
  });
});
