/**
 * Лента: сортировка обращений по срочности.
 * Просроченные — первыми, затем остальные. Не больше 20.
 */
import type { Graph, Incident } from "../types.ts";
import { slaPhaseOnDay } from "../core/sla-at.ts";

export interface FeedItem {
  readonly number: string;
  readonly subject: string;
  readonly status: string;
  readonly channel: string;
  readonly assignee: string;
  readonly overdueDays: number;
  readonly at: string;
}

const DAY_MS = 86_400_000;

export const buildFeed = (incidents: readonly Incident[], lastDay: string, graph?: Graph, max = 20): readonly FeedItem[] => {
  const items: FeedItem[] = incidents.map((inc) => {
    const phase = slaPhaseOnDay(inc, lastDay);
    const createdAt = inc.createdAt ?? inc.history[0]?.at ?? lastDay;
    const overdueDays = phase === 'overdue' ? Math.max(1, Math.round((Date.parse(lastDay) - Date.parse(createdAt)) / DAY_MS) - 24) : 0;
    const lastStep = inc.history.length > 0 ? inc.history[inc.history.length - 1]?.to ?? '' : inc.nodeId;
    const nodeTitle = graph ? (graph.byId[lastStep]?.title ?? lastStep) : lastStep;
    return {
      number: inc.id,
      subject: inc.title,
      status: nodeTitle,
      channel: inc.channel ?? '',
      assignee: '',
      overdueDays,
      at: lastDay,
    };
  });

  const overdue = items.filter((item) => item.overdueDays > 0);
  const rest = items.filter((item) => item.overdueDays === 0);
  return [...overdue, ...rest].slice(0, max);
};
