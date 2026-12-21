import { describe, expect, it } from "vitest";
import { isDone, nextInQueue, orderQueue, swapWithNeighbour } from "../queue";

const rows = [
  { id: "b", queuedAt: "2026-01-02T00:00:00Z" },
  { id: "a", queuedAt: "2026-01-01T00:00:00Z" },
  { id: "c", queuedAt: "2026-01-03T00:00:00Z" },
];

describe("fila Ver depois", () => {
  it("ordena do mais antigo para o mais novo", () => {
    expect(orderQueue(rows).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
  it("ignora quem não está na fila", () => {
    expect(orderQueue([...rows, { id: "x", queuedAt: "" }]).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
  it("sobe e desce trocando as datas dos vizinhos", () => {
    const [x, y] = swapWithNeighbour(rows, "b", -1)!;
    expect(x).toEqual({ id: "b", queuedAt: "2026-01-01T00:00:00Z" });
    expect(y).toEqual({ id: "a", queuedAt: "2026-01-02T00:00:00Z" });
    const moved = rows.map((r) => (r.id === x.id ? x : r.id === y.id ? y : r));
    expect(orderQueue(moved).map((r) => r.id)).toEqual(["b", "a", "c"]);
  });
  it("não mexe nas pontas", () => {
    expect(swapWithNeighbour(rows, "a", -1)).toBeNull();
    expect(swapWithNeighbour(rows, "c", 1)).toBeNull();
    expect(swapWithNeighbour(rows, "zz", 1)).toBeNull();
  });
  it("conclui a partir de 90%", () => {
    expect(isDone(89)).toBe(false);
    expect(isDone(90)).toBe(true);
  });
  it("escolhe o próximo tocável depois do atual", () => {
    const q = [{ id: "a", p: true }, { id: "b", p: false }, { id: "c", p: true }];
    expect(nextInQueue(q, "a", (x) => x.p)?.id).toBe("c");
    expect(nextInQueue(q, "c", (x) => x.p)).toBeNull();
    expect(nextInQueue(q, null, (x) => x.p)?.id).toBe("a");
    expect(nextInQueue(q, "fora", (x) => x.p)?.id).toBe("a");
  });
});
