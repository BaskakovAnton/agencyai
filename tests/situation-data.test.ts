import { expect, test } from "bun:test";
import { SITUATION_DATA } from "../src/data/situations.ts";
import { currentSituations, parseSituationData, resetSituationData, serializeSituationData } from "../src/data/situation-registry.ts";
import { loadSituationData } from "../src/web/remote-data.ts";

const body = serializeSituationData(SITUATION_DATA);
const reply = (text: string, ok = true, status = 200): typeof fetch =>
  (async () => new Response(ok ? text : "нет", { status })) as unknown as typeof fetch;

test("сериализация и разбор данных регламента — круговорот без потерь", () => {
  const parsed = parseSituationData(body);
  expect(parsed).not.toBeNull();
  expect(parsed?.situations.length).toBe(37);
  expect(parsed?.situations[0]?.id).toBe("С1");
  expect(Object.keys(parsed?.nodeSituations ?? {}).length).toBeGreaterThan(20);
  expect(parsed?.sections.during).toContain("8.2");
});

test("разбор отказывает на мусоре, чужой форме и неполных данных", () => {
  expect(parseSituationData("{не json")).toBeNull();
  expect(parseSituationData("[]")).toBeNull();
  expect(parseSituationData(JSON.stringify({ situations: [], sections: {}, nodeSituations: {} }))).toBeNull();
  expect(parseSituationData(JSON.stringify({ situations: [{ id: "С1" }], sections: {}, nodeSituations: {} }))).toBeNull();
  expect(parseSituationData(JSON.stringify({ situations: [], sections: { before: "8.1", during: 8, contractors: "", feedback: "" }, nodeSituations: {} }))).toBeNull();
  expect(parseSituationData(JSON.stringify({ situations: [], sections: { before: "", during: "", contractors: "", feedback: "" }, nodeSituations: { u1: [1] } }))).toBeNull();
});

test("загрузка данных в браузере наполняет реестр и объясняет отказ", async () => {
  resetSituationData();
  expect(currentSituations().length).toBe(0);
  const ok = await loadSituationData(reply(body));
  expect(ok.ok).toBe(true);
  expect(currentSituations().length).toBe(37);

  const missing = await loadSituationData(reply("", false, 404));
  expect(missing.ok).toBe(false);
  if (!missing.ok) expect(missing.reason).toContain("недоступен");
  const broken = await loadSituationData(reply("{не json"));
  expect(broken.ok).toBe(false);
  if (!broken.ok) expect(broken.reason).toContain("повреждён");
  const offline = (async () => {
    throw new Error("нет сети");
  }) as unknown as typeof fetch;
  const failed = await loadSituationData(offline);
  expect(failed.ok).toBe(false);
  if (!failed.ok) expect(failed.reason).toContain("Не удалось загрузить");
});
