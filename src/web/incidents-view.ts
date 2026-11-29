import type { Story } from "../core/story.ts";
import type { OrgRepository } from "../core/org/repository.ts";
import type { Graph } from "../types.ts";
import { buildRows, defaultFilters, filtersHash, parseFilters, type IncidentFilters } from "./incidents.ts";
import { renderIncidents, renderIncidentsSearch } from "./incidents-html.ts";
import type { Route } from "./router.ts";

export const mountIncidents = (root: HTMLElement, graph: Graph, story: Story, route: Route, org?: OrgRepository): void => {
  const paint = (): void => {
    const hash = location.hash;
    const filters: IncidentFilters = parseFilters(hash);
    const days = story.days;
    const day: string = route.at !== "" ? route.at : (days.length > 0 ? days[days.length - 1] ?? "" : "");
    const rows = buildRows(graph, story.incidents, day, filters, org);
    const input = { rows, days, day, filters };
    root.innerHTML =
      '<section class="incidents-screen" data-incidents>' +
      renderIncidentsSearch(filters.q) +
      renderIncidents(input) +
      "</section>";
  };
  paint();

  root.addEventListener("input", (event) => {
    const el = (event.target as Element | null)?.closest<HTMLInputElement>("[data-incidents-search]");
    if (el) {
      const current: IncidentFilters = parseFilters(location.hash);
      const next: IncidentFilters = { ...current, q: el.value };
      const days = story.days;
      const day: string = route.at !== "" ? route.at : (days.length > 0 ? days[days.length - 1] ?? "" : "");
      location.hash = filtersHash(next, day);
    }
  });
};
