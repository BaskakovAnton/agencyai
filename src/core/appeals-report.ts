/**
 * Отчётность по обращениям: сводка по каналам, потокам и статусам плюс контроль
 * 30-дневного срока официальных обращений. Срок считается от дедлайна обращения.
 */
import { CHANNEL_TITLES, STATUS_TITLES, type AppealStatus, type AppealStream, type ChannelId } from "./intake.ts";

/** Минимум для отчёта: обращение без служебных полей. */
export interface ReportAppeal {
  readonly publicNumber: string;
  readonly channel: ChannelId;
  readonly stream: AppealStream;
  readonly status: AppealStatus;
  readonly createdAt: string;
  readonly dueAt: string;
  readonly citizenName: string;
  readonly subject: string;
  readonly assignee: string;
}

/** За сколько часов до дедлайна обращение считается «скоро срок». */
export const DUE_SOON_HOURS = 72;

export interface ReportPeriod {
  readonly from: string;
  readonly to: string;
}

export type DeadlineStateName = "overdue" | "due_soon" | "on_track" | "closed" | "no_deadline";

export interface DeadlineState {
  readonly appeal: ReportAppeal;
  readonly state: DeadlineStateName;
  readonly hoursLeft: number;
}

export interface AppealsReport {
  readonly period: ReportPeriod;
  readonly total: number;
  readonly receivedInPeriod: number;
  readonly byChannel: Readonly<Record<ChannelId, number>>;
  readonly byStream: Readonly<Record<AppealStream, number>>;
  readonly byStatus: Readonly<Record<AppealStatus, number>>;
  readonly deadlines: Readonly<Record<DeadlineStateName, number>>;
  readonly overdueList: readonly DeadlineState[];
  readonly rows: readonly DeadlineState[];
}

export const STATE_TITLES: Readonly<Record<DeadlineStateName, string>> = {
  overdue: "просрочено",
  due_soon: "скоро срок",
  on_track: "в запасе",
  closed: "закрыто",
  no_deadline: "без срока",
};

const CLOSED_STATUSES: readonly AppealStatus[] = ["answered", "closed", "spam"];

const dayStart = (date: string): number => Date.parse(date + "T00:00:00.000Z");
const dayEnd = (date: string): number => Date.parse(date + "T23:59:59.999Z");

export const inPeriod = (appeal: ReportAppeal, period: ReportPeriod): boolean => {
  const at = Date.parse(appeal.createdAt);
  if (!Number.isFinite(at)) return false;
  return at >= dayStart(period.from) && at <= dayEnd(period.to);
};

export const deadlineStateOf = (appeal: ReportAppeal, now: string): DeadlineState => {
  if (appeal.stream !== "official" || appeal.dueAt === "") return { appeal, state: "no_deadline", hoursLeft: 0 };
  const hoursLeft = (Date.parse(appeal.dueAt) - Date.parse(now)) / 3_600_000;
  if (CLOSED_STATUSES.includes(appeal.status)) return { appeal, state: "closed", hoursLeft };
  if (hoursLeft < 0) return { appeal, state: "overdue", hoursLeft };
  if (hoursLeft <= DUE_SOON_HOURS) return { appeal, state: "due_soon", hoursLeft };
  return { appeal, state: "on_track", hoursLeft };
};

export const buildAppealsReport = (
  appeals: readonly ReportAppeal[],
  period: ReportPeriod,
  now: string,
): AppealsReport => {
  const byChannel = { form: 0, vk: 0, ok: 0, max: 0, telegram: 0, whatsapp: 0 } as Record<ChannelId, number>;
  const byStream = { official: 0, operational: 0 } as Record<AppealStream, number>;
  const byStatus = { new: 0, in_progress: 0, waiting_citizen: 0, answered: 0, closed: 0, spam: 0 } as Record<AppealStatus, number>;
  const deadlines = { overdue: 0, due_soon: 0, on_track: 0, closed: 0, no_deadline: 0 } as Record<DeadlineStateName, number>;
  const overdueList: DeadlineState[] = [];
  const rows: DeadlineState[] = [];
  let receivedInPeriod = 0;

  for (const appeal of appeals) {
    byChannel[appeal.channel] += 1;
    byStream[appeal.stream] += 1;
    byStatus[appeal.status] += 1;
    if (inPeriod(appeal, period)) receivedInPeriod += 1;
    const deadline = deadlineStateOf(appeal, now);
    deadlines[deadline.state] += 1;
    if (deadline.state === "overdue") overdueList.push(deadline);
    rows.push(deadline);
  }
  overdueList.sort((left, right) => left.hoursLeft - right.hoursLeft);

  return {
    period,
    total: appeals.length,
    receivedInPeriod,
    byChannel,
    byStream,
    byStatus,
    deadlines,
    overdueList,
    rows,
  };
};

const CSV_HEADER = ["Номер", "Канал", "Поток", "Статус", "Гражданин", "Тема", "Получено", "Срок", "Состояние срока", "Исполнитель"];
const STREAM_TITLES: Readonly<Record<AppealStream, string>> = { official: "Официальное", operational: "Оперативное" };

const csvField = (value: string): string => (/[;"\n\r]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value);

/** Выгрузка со сводкой по строкам. BOM и точка с запятой — чтобы файл открывался в Excel. */
export const reportToCsv = (report: AppealsReport): string => {
  const lines = ["\uFEFF" + CSV_HEADER.join(";")];
  for (const row of report.rows) {
    const appeal = row.appeal;
    lines.push(
      [
        appeal.publicNumber,
        CHANNEL_TITLES[appeal.channel],
        STREAM_TITLES[appeal.stream],
        STATUS_TITLES[appeal.status],
        appeal.citizenName,
        appeal.subject,
        appeal.createdAt.slice(0, 10),
        appeal.dueAt === "" ? "" : appeal.dueAt.slice(0, 10),
        STATE_TITLES[row.state],
        appeal.assignee,
      ]
        .map(csvField)
        .join(";"),
    );
  }
  return lines.join("\r\n") + "\r\n";
};
