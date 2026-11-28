/**
 * Реестр ситуаций: наполняется файлом (браузер) или данными времени сборки (тесты и CLI).
 * Пустой реестр — честное «данных нет», а не выдуманный набор.
 */
import {
  findSituation,
  nodesForSituation as lookupNodes,
  normalizeSituationId,
  situationsForNode as lookupForNode,
  type NodeSituations,
} from "../core/situation-lookup.ts";
import type { Situation, SituationSection } from "../types.ts";

export interface SituationData {
  readonly situations: readonly Situation[];
  readonly sections: Readonly<Record<SituationSection, string>>;
  readonly nodeSituations: NodeSituations;
}

const emptySections: Readonly<Record<SituationSection, string>> = { before: "", during: "", contractors: "", feedback: "" };

let state: SituationData = { situations: [], sections: emptySections, nodeSituations: {} };

/** Загрузка данных заменяет содержимое целиком, чтобы повторный вызов не удваивал список. */
export const setSituationData = (data: SituationData): void => {
  state = { situations: data.situations, sections: data.sections, nodeSituations: data.nodeSituations };
};

/** Сброс: нужен тестам, чтобы проверять пустое состояние. */
export const resetSituationData = (): void => {
  state = { situations: [], sections: emptySections, nodeSituations: {} };
};

export const currentSituations = (): readonly Situation[] => state.situations;

export const currentSections = (): Readonly<Record<SituationSection, string>> => state.sections;

export const currentNodeSituations = (): NodeSituations => state.nodeSituations;

/** Те же имена, что у данных времени сборки: потребителю достаточно поменять импорт. */
export const situationById = (id: string): Situation | undefined => findSituation(state.situations, id);

export const situationsForNode = (nodeId: string): readonly Situation[] =>
  lookupForNode(state.situations, state.nodeSituations, nodeId);

export const nodesForSituation = (id: string): readonly string[] => lookupNodes(state.nodeSituations, id);

export { normalizeSituationId };

export const SITUATION_DATA_FILE = "situations.json";

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

const isSituation = (value: unknown): boolean => {
  const item = asRecord(value);
  return item !== null && typeof item.id === "string" && typeof item.section === "string" && typeof item.title === "string" && Array.isArray(item.steps);
};

const isSectionMap = (value: unknown): boolean => {
  const item = asRecord(value);
  if (item === null) return false;
  return ["before", "during", "contractors", "feedback"].every((key) => typeof item[key] === "string");
};

const isNodeMap = (value: unknown): boolean => {
  const item = asRecord(value);
  if (item === null) return false;
  return Object.values(item).every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === "string"));
};

/** Строгий разбор файла данных: битый файл не должен молча оставить модель пустой. */
export const parseSituationData = (text: string): SituationData | null => {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  const record = asRecord(value);
  if (record === null) return null;
  if (!Array.isArray(record.situations) || !record.situations.every(isSituation)) return null;
  if (!isSectionMap(record.sections) || !isNodeMap(record.nodeSituations)) return null;
  return record as unknown as SituationData;
};

export const serializeSituationData = (data: SituationData): string => JSON.stringify(data);
