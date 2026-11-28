import { findSituation, nodesForSituation as lookupNodes, normalizeSituationId, situationsForNode as lookupForNode } from "../core/situation-lookup.ts";
import type { SituationData } from "./situation-registry.ts";
import type { Situation, SituationSection } from "../types.ts";
import { BEFORE_SITUATIONS } from "./situations/before.ts";
import { DURING_SITUATIONS } from "./situations/during.ts";
import { CONTRACTORS_SITUATIONS } from "./situations/contractors.ts";
import { FEEDBACK_SITUATIONS } from "./situations/feedback.ts";
import { NODE_SITUATIONS } from "./situation-nodes.ts";

/**
 * Все 37 ситуаций регламента в порядке С1…С37.
 * Файлы разделов сгенерированы скриптом `scripts/import-situations.ts` из прототипа deput;
 * этот агрегат и функции поиска —  ручной код поверх сгенерированных данных.
 */
export const SITUATIONS: readonly Situation[] = [
  ...BEFORE_SITUATIONS,
  ...DURING_SITUATIONS,
  ...CONTRACTORS_SITUATIONS,
  ...FEEDBACK_SITUATIONS,
];

export const SITUATION_SECTIONS: Readonly<Record<SituationSection, string>> = {
  before: "8.1 До принятия",
  during: "8.2 В работе",
  contractors: "8.3 Подрядчики и особые",
  feedback: "8.4 Отчётность",
};


/** Поиск ситуации по id. */
export const situationById = (id: string): Situation | undefined => findSituation(SITUATIONS, id);

/** Ситуации, встречающиеся на узле процесса. */
export const situationsForNode = (nodeId: string): readonly Situation[] => lookupForNode(SITUATIONS, NODE_SITUATIONS, nodeId);

/** Узлы, на которых встречается ситуация. */
export const nodesForSituation = (id: string): readonly string[] => lookupNodes(NODE_SITUATIONS, id);

export { NODE_SITUATIONS, normalizeSituationId };

/** Данные времени сборки одним объектом: их пишет сборка и ими наполняются тесты и CLI. */
export const SITUATION_DATA: SituationData = {
  situations: SITUATIONS,
  sections: SITUATION_SECTIONS,
  nodeSituations: NODE_SITUATIONS,
};
