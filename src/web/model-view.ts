import type { Graph } from "../types.ts";

/** Экран модели: матрица прав — без списка заявок (они в #inbox и #feed). */
export const mountModel = (root: HTMLElement, graph: Graph): void => {
  root.innerHTML = `<section class="model" data-model>
    <h1 class="page-title">Модель процесса</h1>
    <p class="muted">Матрица 7 ролей × 30 узлов процесса. Для обращений перейдите в <a href="#inbox">Обращения</a> или <a href="#feed">Ленту</a>.</p>
    <div data-model-matrix></div>
  </section>`;
};
