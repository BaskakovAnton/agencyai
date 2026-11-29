/**
 * Настройки: роль, тема, журнал доступа, модель процесса.
 */
import { renderRoleSelect } from "./active-role.ts";
import { renderDemoNotice } from "./components.ts";
import { createAuditLog, recordAudit, type AuditEntry } from "../core/audit.ts";
import { createIndexedDbBackend, loadAuditLog, saveAuditLog } from "./local-data.ts";
import { readTheme, applyTheme } from "./shell.ts";
import { OPERATORS, operatorById } from "../core/access.ts";

export const mountSettings = (root: HTMLElement): void => {
  const backend = createIndexedDbBackend();
  let entries: readonly AuditEntry[] = [];

  const paint = (): void => {
    const dark = readTheme() === 'dark';
    const auditRows = entries.length === 0
      ? '<li class="muted">Записей пока нет</li>'
      : entries.slice(-20).reverse().map((entry) =>
          '<li>' + entry.at.slice(0, 16).replace('T', ' ') + ' · ' +
          (operatorById(entry.actorId)?.name ?? entry.actorId) + ' · ' +
          entry.action + (entry.entityId === '' ? '' : ' · ' + entry.entityId) +
          '</li>'
        ).join('');

    root.innerHTML =
      '<section class="settings" data-settings>' +
      '<h1 class="settings-title">Настройки</h1>' +
      '<div class="settings-block"><h2>Роль</h2>' +
      '<div class="settings-role">' + renderRoleSelect() + '</div></div>' +
      '<div class="settings-block"><h2>Тема</h2>' +
      '<button class="button" data-settings-theme aria-pressed="' + String(dark) + '">' +
      (dark ? 'Светлая тема' : 'Тёмная тема') + '</button></div>' +
      '<div class="settings-block"><h2>Журнал доступа</h2><ol class="settings-audit">' + auditRows + '</ol></div>' +
      '<div class="settings-block"><h2>Модель процесса</h2>' +
      '<a class="button" href="#model">Матрица прав 7×30</a></div>' +
      '<div class="settings-block"><h2>О системе</h2>' +
      '<p class="muted">ДЕПУТАТ 360° · ПРИЁМНАЯ ДЕПУТАТА · версия demo</p>' +
      renderDemoNotice() + '</div>' +
      '</section>';
  };

  root.addEventListener('click', (event) => {
    const btn = (event.target as Element | null)?.closest<HTMLElement>('[data-settings-theme]');
    if (btn === null || btn === undefined) return;
    const next = readTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    btn.textContent = next === 'dark' ? 'Светлая тема' : 'Тёмная тема';
    btn.setAttribute('aria-pressed', String(next === 'dark'));
    paint();
  });

  void loadAuditLog().then((loaded) => {
    entries = loaded;
    paint();
  });

  paint();
};
