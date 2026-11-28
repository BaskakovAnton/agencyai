import { expect, test } from "bun:test";
import { currentSituations, currentSections, resetSituationData, setSituationData } from "../src/data/situation-registry.ts";
import { SITUATIONS, SITUATION_SECTIONS } from "../src/data/situations.ts";

test("реестр пуст, пока данные не загружены, и не выдумывает содержимое", () => {
  resetSituationData();
  expect(currentSituations().length).toBe(0);
  expect(currentSections().before).toBe("");
  expect(currentSections().during).toBe("");
});

test("после загрузки реестр отдаёт те же 37 ситуаций и разделы", () => {
  resetSituationData();
  setSituationData({ situations: [...SITUATIONS], sections: { ...SITUATION_SECTIONS }, nodeSituations: {} });
  expect(currentSituations().length).toBe(37);
  expect(currentSituations()[0]?.id).toBe("С1");
  expect(currentSections().during).toContain("8.2");
  // повторная загрузка заменяет данные, а не добавляет их
  setSituationData({ situations: [...SITUATIONS], sections: { ...SITUATION_SECTIONS }, nodeSituations: {} });
  expect(currentSituations().length).toBe(37);
});
