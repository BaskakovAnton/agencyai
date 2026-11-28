/**
 * Поиск по ситуациям регламента — чистая логика над переданными данными.
 * Живёт отдельно, потому что данные приходят по-разному: из модуля времени сборки и из файла в браузере.
 */
import type { Situation } from "../types.ts";

export type NodeSituations = Readonly<Record<string, readonly string[]>>;

/** Гибкая ссылка на ситуацию: 9, С9, c9, s9 → С9. */
export const normalizeSituationId = (ref: string): string => {
  const digits = /\d+/.exec(ref.trim());
  return digits ? "С" + String(Number.parseInt(digits[0] as string, 10)) : ref.trim().toUpperCase();
};

export const findSituation = (situations: readonly Situation[], id: string): Situation | undefined =>
  situations.find((item) => item.id === normalizeSituationId(id));

export const situationsForNode = (
  situations: readonly Situation[],
  nodeSituations: NodeSituations,
  nodeId: string,
): readonly Situation[] =>
  (nodeSituations[nodeId] ?? []).map((id) => findSituation(situations, id)).filter((item): item is Situation => item !== undefined);

/** Узлы, на которых встречается ситуация. */
export const nodesForSituation = (nodeSituations: NodeSituations, id: string): readonly string[] => {
  const target = normalizeSituationId(id);
  return Object.entries(nodeSituations)
    .filter(([, ids]) => ids.includes(target))
    .map(([nodeId]) => nodeId);
};
