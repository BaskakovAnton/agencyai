/**
 * Наполняет реестр ситуаций данными времени сборки перед тестами.
 * Так тесты работают с тем же кодом, что и браузер, но без сети.
 */
import { setSituationData } from "../src/data/situation-registry.ts";
import { SITUATION_DATA } from "../src/data/situations.ts";

setSituationData(SITUATION_DATA);
