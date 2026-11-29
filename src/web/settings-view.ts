import { renderRoleSelect } from "./active-role.ts";
import { renderDemoNotice } from "./components.ts";
import { rightsSummary } from "../core/rights.ts";
import { getActiveRole } from "./active-role.ts";
import { readTheme, applyTheme } from "./shell.ts";

export const mountSettings = (root: HTMLElement): void => {
  const paint = (): void => {
    const dark = readTheme() === 'dark';
    const role = getActiveRole();
    root.innerHTML =
      '<section class="settings" data-settings>' +
      '' +
      '<div class="settings-block"><h2>Роль</h2>' +
      '<div class="settings-role">' + renderRoleSelect() + '</div>' +
      '<p class="muted">' + rightsSummary(role) + '</p></div>' +
      '<div class="settings-block"><h2>Тема</h2>' +
      '<button class="button" data-settings-theme aria-pressed="' + String(dark) + '">' +
      (dark ? 'Светлая тема' : 'Тёмная тема') + '</button></div>' +
      '<div class="settings-block"><h2>Модель процесса</h2>' +
      '<a class="button" href="#model">Матрица прав 7×30</a></div>' +
      '<div class="settings-block"><h2>О системе</h2>' +
      '<p class="muted">ДЕПУТАТ 360° · ПРИЁМНАЯ ДЕПУТАТА · версия demo</p>' +
      renderDemoNotice() + '</div>' +
      '</section>';
  };

  root.addEventListener('click', (event) => {
    const btn = (event.target as Element | null)?.closest<HTMLElement>('[data-settings-theme]');
    if (!btn) return;
    const next = readTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    btn.textContent = next === 'dark' ? 'Светлая тема' : 'Тёмная тема';
    btn.setAttribute('aria-pressed', String(next === 'dark'));
    paint();
  });

  root.addEventListener('change', () => {
    paint();
  });

  root.addEventListener('change', (event) => {
    const select = (event.target as Element | null)?.closest<HTMLSelectElement>('[data-role-select]');
    if (select) paint();
  });

  paint();
};
