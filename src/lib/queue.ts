/** Lógica pura da fila "Ver depois": ordem por data de entrada (a mais antiga primeiro). */

export interface QueueRow { id: string; queuedAt: string }

/** Concluído (90% ou mais) sai da fila. */
export const DONE_PCT = 90;
export const isDone = (pct: number) => pct >= DONE_PCT;

export function orderQueue<T extends QueueRow>(rows: T[]): T[] {
  return rows.filter((r) => !!r.queuedAt).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

/** Troca de lugar com o vizinho (-1 sobe, 1 desce): devolve os dois itens com as datas trocadas, ou null nas pontas. */
export function swapWithNeighbour(rows: QueueRow[], id: string, dir: -1 | 1): [QueueRow, QueueRow] | null {
  const q = orderQueue(rows);
  const i = q.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= q.length) return null;
  return [{ id: q[i].id, queuedAt: q[j].queuedAt }, { id: q[j].id, queuedAt: q[i].queuedAt }];
}

/** Próximo da fila depois do atual (que pode nem estar na fila): o primeiro tocável. */
export function nextInQueue<T extends { id: string }>(queue: T[], currentId: string | null, playable: (x: T) => boolean = () => true): T | null {
  const i = currentId ? queue.findIndex((x) => x.id === currentId) : -1;
  return queue.slice(i + 1).find((x) => x.id !== currentId && playable(x)) ?? null;
}
