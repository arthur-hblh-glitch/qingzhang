import type {
  Account,
  BudgetSettings,
  Category,
  CategoryType,
  Transaction,
} from '../types/ledger';
import { getCurrentMonth, getDaysInMonth, shiftMonth } from './format';

export interface AccountWithBalance extends Account {
  balanceCents: number;
}

export interface NetWorthSummary {
  netWorthCents: number;
  totalAssetsCents: number;
  totalLiabilitiesCents: number;
}

export interface MonthlySummary {
  expenseCents: number;
  incomeCents: number;
  balanceCents: number;
  count: number;
}

export interface DailyGroup {
  date: string;
  expenseCents: number;
  incomeCents: number;
  items: Transaction[];
}

export interface CategoryStat {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  amountCents: number;
  count: number;
  ratio: number; // 0..1
}

export interface DailyPoint {
  day: number;
  date: string;
  amountCents: number;
}

export interface MonthlyTrendPoint {
  month: string;
  expenseCents: number;
  incomeCents: number;
}

export interface BudgetProgress {
  budgetCents: number;
  spentCents: number;
  remainingCents: number;
  ratio: number; // spent / budget (can be > 1)
  status: 'unset' | 'ok' | 'warning' | 'over';
  dailyAllowanceCents: number;
  daysLeft: number;
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
): AccountWithBalance[] {
  const deltaMap = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type === 'expense') {
      deltaMap.set(tx.accountId, (deltaMap.get(tx.accountId) ?? 0) - tx.amountCents);
    } else if (tx.type === 'income') {
      deltaMap.set(tx.accountId, (deltaMap.get(tx.accountId) ?? 0) + tx.amountCents);
    } else if (tx.type === 'transfer') {
      deltaMap.set(tx.accountId, (deltaMap.get(tx.accountId) ?? 0) - tx.amountCents);
      if (tx.toAccountId) {
        deltaMap.set(tx.toAccountId, (deltaMap.get(tx.toAccountId) ?? 0) + tx.amountCents);
      }
    }
  }

  return [...accounts]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((acc) => ({
      ...acc,
      balanceCents: acc.initialBalanceCents + (deltaMap.get(acc.id) ?? 0),
    }));
}

export function computeNetWorth(accounts: AccountWithBalance[]): NetWorthSummary {
  let totalAssetsCents = 0;
  let totalLiabilitiesCents = 0;

  for (const acc of accounts) {
    if (!acc.includeInTotal) continue;
    if (acc.balanceCents >= 0) {
      totalAssetsCents += acc.balanceCents;
    } else {
      totalLiabilitiesCents += Math.abs(acc.balanceCents);
    }
  }

  return {
    netWorthCents: totalAssetsCents - totalLiabilitiesCents,
    totalAssetsCents,
    totalLiabilitiesCents,
  };
}

export function filterTransactionsByMonth(transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((tx) => tx.date.startsWith(`${month}-`));
}

export function computeMonthlySummary(transactions: Transaction[]): MonthlySummary {
  let expenseCents = 0;
  let incomeCents = 0;
  for (const tx of transactions) {
    if (tx.type === 'expense') expenseCents += tx.amountCents;
    else if (tx.type === 'income') incomeCents += tx.amountCents;
  }
  return {
    expenseCents,
    incomeCents,
    balanceCents: incomeCents - expenseCents,
    count: transactions.length,
  };
}

export function groupTransactionsByDate(transactions: Transaction[]): DailyGroup[] {
  const map = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const list = map.get(tx.date);
    if (list) list.push(tx);
    else map.set(tx.date, [tx]);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, items]) => {
      const sorted = [...items].sort((a, b) => {
        const timeCmp = b.time.localeCompare(a.time);
        if (timeCmp !== 0) return timeCmp;
        return b.createdAt - a.createdAt;
      });
      let expenseCents = 0;
      let incomeCents = 0;
      for (const tx of sorted) {
        if (tx.type === 'expense') expenseCents += tx.amountCents;
        else if (tx.type === 'income') incomeCents += tx.amountCents;
      }
      return { date, expenseCents, incomeCents, items: sorted };
    });
}

export function computeCategoryStats(
  transactions: Transaction[],
  categories: Category[],
  type: CategoryType,
): CategoryStat[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, { amountCents: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    const key = tx.categoryId ?? 'unknown';
    const prev = totals.get(key) ?? { amountCents: 0, count: 0 };
    prev.amountCents += tx.amountCents;
    prev.count += 1;
    totals.set(key, prev);
    grandTotal += tx.amountCents;
  }

  return Array.from(totals.entries())
    .map(([categoryId, { amountCents, count }]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? '未分类',
        color: cat?.color ?? '#64748B',
        icon: cat?.icon ?? 'circle-ellipsis',
        amountCents,
        count,
        ratio: grandTotal > 0 ? amountCents / grandTotal : 0,
      };
    })
    .sort((a, b) => b.amountCents - a.amountCents);
}

export function computeDailySeries(
  transactions: Transaction[],
  month: string,
  type: CategoryType,
): DailyPoint[] {
  const days = getDaysInMonth(month);
  const byDay = new Array<number>(days).fill(0);

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    if (!tx.date.startsWith(`${month}-`)) continue;
    const day = Number.parseInt(tx.date.slice(8, 10), 10);
    if (day >= 1 && day <= days) {
      byDay[day - 1] += tx.amountCents;
    }
  }

  return byDay.map((amountCents, idx) => ({
    day: idx + 1,
    date: `${month}-${String(idx + 1).padStart(2, '0')}`,
    amountCents,
  }));
}

export function computeMonthlyTrend(
  transactions: Transaction[],
  endMonth: string,
  monthsCount = 6,
): MonthlyTrendPoint[] {
  const points: MonthlyTrendPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const month = shiftMonth(endMonth, -i);
    const list = filterTransactionsByMonth(transactions, month);
    const summary = computeMonthlySummary(list);
    points.push({
      month,
      expenseCents: summary.expenseCents,
      incomeCents: summary.incomeCents,
    });
  }
  return points;
}

export function getEffectiveMonthlyBudget(budget: BudgetSettings, month: string): number {
  const override = budget.monthlyOverrides?.[month];
  if (typeof override === 'number' && override >= 0) return override;
  return budget.monthlyBudgetCents;
}

export function computeBudgetProgress(
  budget: BudgetSettings,
  month: string,
  spentCents: number,
  now = new Date(),
): BudgetProgress {
  const budgetCents = getEffectiveMonthlyBudget(budget, month);
  const totalDays = getDaysInMonth(month);
  const curMonth = getCurrentMonth(now);

  let daysLeft = totalDays;
  if (month === curMonth) {
    daysLeft = Math.max(1, totalDays - now.getDate() + 1);
  } else if (month < curMonth) {
    daysLeft = 0;
  }

  if (budgetCents <= 0) {
    return {
      budgetCents: 0,
      spentCents,
      remainingCents: 0,
      ratio: 0,
      status: 'unset',
      dailyAllowanceCents: 0,
      daysLeft,
    };
  }

  const remainingCents = budgetCents - spentCents;
  const ratio = spentCents / budgetCents;
  let status: BudgetProgress['status'] = 'ok';
  if (ratio > 1) status = 'over';
  else if (ratio >= budget.alertThreshold) status = 'warning';

  const dailyAllowanceCents =
    remainingCents > 0 && daysLeft > 0 ? Math.floor(remainingCents / daysLeft) : 0;

  return {
    budgetCents,
    spentCents,
    remainingCents,
    ratio,
    status,
    dailyAllowanceCents,
    daysLeft,
  };
}
