import type { Budget, Expense, SharedGroup, SharedGroupMember, SharedSettlement } from "../drizzle/schema";
import type { CategoryMetric } from "./aiFinancialIntelligence";

export interface AppNotification {
  /** Stable for the same event, so the browser can remember which ones were read. */
  id: string;
  title: string;
  message: string;
  type: "ANOMALY" | "BUDGET_WARNING" | "SETTLEMENT";
  link: string;
  createdAt: string;
}

export interface GroupSettlements {
  group: Pick<SharedGroup, "id" | "name" | "currency">;
  members: Pick<SharedGroupMember, "id" | "displayName">[];
  settlements: SharedSettlement[];
}

const MAX_NOTIFICATIONS = 20;
const SETTLEMENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const SETTLEMENT_TITLES: Record<string, string> = {
  pending: "Settlement pending",
  paid: "Settlement marked as paid",
  verified: "Settlement verified",
  disputed: "Settlement disputed",
  cancelled: "Settlement cancelled",
};

export function formatAmount(cents: number, currency = "LKR") {
  return `${currency} ${(cents / 100).toLocaleString("en-US")}`;
}

/** Same rounding as the budget alerts, so the bell and the budget page always agree. */
function percentOf(spentCents: number, limitCents: number) {
  return Math.round((spentCents / Math.max(limitCents, 1)) * 100);
}

/** When spending first reached `percent` of the limit (or when the limit was last changed, if later). */
function reachedAt(rows: Expense[], budget: Budget, percent: number): Date {
  let runningCents = 0;
  for (const row of rows) {
    runningCents += row.amountCents;
    if (percentOf(runningCents, budget.limitCents) >= percent) {
      return row.createdAt > budget.updatedAt ? row.createdAt : budget.updatedAt;
    }
  }
  return budget.updatedAt;
}

/**
 * Derives a user's notifications from their stored budgets, expenses and settlements.
 * Nothing is kept in server memory, so every serverless instance returns the same list.
 */
export function buildNotifications(params: {
  monthKey: string;
  monthExpenses: Expense[];
  budgets: Budget[];
  warningThresholdPercent: number;
  anomalies: CategoryMetric[];
  groups: GroupSettlements[];
  now?: Date;
}): AppNotification[] {
  const { monthKey, monthExpenses, budgets, warningThresholdPercent, anomalies, groups, now = new Date() } = params;
  const notifications: AppNotification[] = [];

  for (const budget of budgets) {
    const rows = monthExpenses
      .filter(row => row.category === budget.category)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const spentCents = rows.reduce((sum, row) => sum + row.amountCents, 0);
    const percent = percentOf(spentCents, budget.limitCents);
    const spentOfLimit = `${formatAmount(spentCents)} of ${formatAmount(budget.limitCents)}`;

    if (percent >= warningThresholdPercent) {
      const level = percent >= 100 ? "limit" : "warning";
      notifications.push({
        id: `budget-${level}-${monthKey}-${budget.id}`,
        title: level === "limit" ? `${budget.category} budget used up` : `${budget.category} budget at ${percent}%`,
        message: `You have spent ${spentOfLimit} this month (${percent}%).`,
        type: "BUDGET_WARNING",
        link: "/budgets",
        createdAt: reachedAt(rows, budget, level === "limit" ? 100 : warningThresholdPercent).toISOString(),
      });
      continue;
    }

    // Below the warning threshold, but being spent faster than the budget allows.
    const pace = anomalies.find(item => item.category === budget.category && item.isAnomaly);
    if (pace && rows.length > 0) {
      notifications.push({
        id: `pace-${monthKey}-${budget.id}`,
        title: `${budget.category} spending is ahead of budget`,
        message: `Daily spending is ${pace.pctChangeFromBaseline}% above the pace this budget allows (${spentOfLimit} so far).`,
        type: "ANOMALY",
        link: "/insights",
        createdAt: rows[rows.length - 1]!.createdAt.toISOString(),
      });
    }
  }

  for (const { group, members, settlements } of groups) {
    const nameOf = (id: number) => members.find(member => member.id === id)?.displayName ?? "A former member";
    for (const settlement of settlements) {
      if (now.getTime() - settlement.updatedAt.getTime() > SETTLEMENT_WINDOW_MS) continue;
      notifications.push({
        id: `settlement-${settlement.id}-${settlement.status}-${settlement.updatedAt.getTime()}`,
        title: SETTLEMENT_TITLES[settlement.status] ?? "Settlement updated",
        message: `${nameOf(settlement.fromMemberId)} to ${nameOf(settlement.toMemberId)}: ${formatAmount(settlement.amountCents, group.currency)} in ${group.name}.`,
        type: "SETTLEMENT",
        link: "/shared",
        createdAt: settlement.updatedAt.toISOString(),
      });
    }
  }

  return notifications
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_NOTIFICATIONS);
}
