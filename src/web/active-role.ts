/**
 * Активная роль оператора: выбирается в шапке и видна всегда (R-U1).
 * Роли — словарь модели (src/data/roles.ts); список выпадающий, поэтому шапка
 * не растёт в ширину на узких экранах. Активная роль дополнительно подписана словами.
 */
import { ROLE_IDS, ROLE_NAMES } from "../data/roles.ts";
import { rightsSummary } from "../core/rights.ts";
import type { RoleId } from "../types.ts";

export const ROLE_KEY = "agencyai-role";
export const DEFAULT_ROLE: RoleId = "deputy";

export const isRoleId = (value: string): value is RoleId => (ROLE_IDS as readonly string[]).includes(value);

let active: RoleId = DEFAULT_ROLE;

export const getActiveRole = (): RoleId => active;

const storage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export const setActiveRole = (role: RoleId): void => {
  active = role;
  const store = storage();
  if (store !== null) {
    try {
      store.setItem(ROLE_KEY, role);
    } catch {
      // приватный режим: выбор не запомнится, но приложение работает
    }
  }
};

/** Чтение сохранённого выбора при запуске: неизвестное значение игнорируется. */
export const initActiveRole = (): RoleId => {
  const store = storage();
  if (store === null) return active;
  try {
    const saved = store.getItem(ROLE_KEY);
    if (saved !== null && isRoleId(saved)) active = saved;
  } catch {
    // нет доступа к хранилищу — остаётся роль по умолчанию
  }
  return active;
};

/** Выбор роли: подпись словами плюс компактный список всех семи ролей. */
export const renderRoleSelect = (): string =>
  '<span class="role-caption">Роль: <b data-active-role>' + ROLE_NAMES[active] + "</b></span>" +
  '<label class="role-select-wrap"><span class="visually-hidden">Роль оператора</span>' +
  '<select class="role-select" data-role-select aria-label="Роль оператора">' +
  ROLE_IDS.map(
    (id) => '<option value="' + id + '"' + (id === active ? " selected" : "") + ">" + ROLE_NAMES[id] + "</option>",
  ).join("") +
  "</select></label>" +
  '<span class="role-rights" data-role-rights>' + roleRightsText() + "</span>";

/** Права активной роли словами: выбор перестаёт быть «примерочным». */
export const roleRightsText = (): string => "Может: " + rightsSummary(active) + ".";

/** Обновление подписи и выбранной опции на месте: перерисовка экрана не нужна. */
export const syncRoleSelect = (host: ParentNode): void => {
  const caption = host.querySelector("[data-active-role]");
  if (caption !== null) caption.textContent = ROLE_NAMES[active];
  const rights = host.querySelector("[data-role-rights]");
  if (rights !== null) rights.textContent = roleRightsText();
  const select = host.querySelector<HTMLSelectElement>("[data-role-select]");
  if (select !== null) select.value = active;
};
