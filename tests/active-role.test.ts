import { expect, test } from "bun:test";
import { ROLE_IDS, ROLE_NAMES } from "../src/data/roles.ts";
import { DEFAULT_ROLE, getActiveRole, initActiveRole, isRoleId, renderRoleSelect, roleRightsText, setActiveRole } from "../src/web/active-role.ts";

test("распознаются только настоящие роли модели", () => {
  for (const id of ROLE_IDS) expect(isRoleId(id)).toBe(true);
  expect(isRoleId("admin")).toBe(false);
  expect(isRoleId("")).toBe(false);
});

test("активная роль запоминается, чтение при запуске не ломается вне браузера", () => {
  setActiveRole("contractor");
  expect(getActiveRole()).toBe("contractor");
  expect([DEFAULT_ROLE, "contractor"]).toContain(initActiveRole());
});

test("список роли: подпись словами, семь опций, активная отмечена", () => {
  setActiveRole("observer");
  const html = renderRoleSelect();
  expect(html).toContain("data-role-select");
  expect(html).toContain("data-active-role");
  expect(html).toContain(ROLE_NAMES.observer);
  for (const id of ROLE_IDS) expect(html).toContain('value="' + id + '"');
  for (const id of ROLE_IDS) expect(html).toContain(ROLE_NAMES[id]);
  expect((html.match(/ selected/g) ?? []).length).toBe(1);
  expect(html).toContain('value="observer" selected');
});

test("права активной роли подписаны словами и меняются вместе с ролью", () => {
  setActiveRole("deputy");
  expect(renderRoleSelect()).toContain("data-role-rights");
  expect(roleRightsText()).toContain("назначать исполнителя");
  expect(roleRightsText()).toContain("читать журнал доступа");
  setActiveRole("observer");
  expect(roleRightsText()).toContain("видеть все обращения");
  expect(roleRightsText()).not.toContain("назначать");
  setActiveRole("resident");
  expect(roleRightsText()).toContain("нет доступа к входящим");
});

test("после проверок роль возвращается к значению по умолчанию", () => {
  setActiveRole(DEFAULT_ROLE);
  expect(getActiveRole()).toBe(DEFAULT_ROLE);
});
