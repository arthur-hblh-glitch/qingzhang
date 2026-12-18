import type { RecurringRule, Transaction } from '../types/ledger';
import { createId, getTodayString } from './format';

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function advanceRuleDate(rule: Pick<RecurringRule, 'frequency' | 'dayOfMonth' | 'dayOfWeek'>, fromDateStr: string): string {
  const [y, m, d] = fromDateStr.split('-').map(Number);
  if (rule.frequency === 'weekly') {
    const next = new Date(y, m - 1, d + 7);
    return formatDate(next);
  }
  // Monthly (clamped 1..28 so February always works cleanly)
  const targetDay = Math.min(28, Math.max(1, rule.dayOfMonth ?? d));
  const next = new Date(y, m, targetDay);
  return formatDate(next);
}

export function computeInitialNextRunDate(
  frequency: RecurringRule['frequency'],
  dayOfMonth = 1,
  dayOfWeek = 1,
  todayStr = getTodayString(),
): string {
  const [y, m, d] = todayStr.split('-').map(Number);
  const today = new Date(y, m - 1, d);
  if (frequency === 'weekly') {
    const diff = (dayOfWeek - today.getDay() + 7) % 7;
    const candidate = new Date(y, m - 1, d + (diff === 0 ? 7 : diff));
    return formatDate(candidate);
  }
  const target = Math.min(28, Math.max(1, dayOfMonth));
  if (d < target) return formatDate(new Date(y, m - 1, target));
  return formatDate(new Date(y, m, target));
}

export interface RecurringProcessResult {
  generated: Transaction[];
  updatedRules: RecurringRule[];
  changed: boolean;
}

/**
 * Generates any due transactions for enabled recurring rules up to todayStr (inclusive).
 * Guards against runaway catch-up with a max of 24 occurrences per rule per run.
 */
export function processDueRecurringRules(
  rules: RecurringRule[],
  todayStr = getTodayString(),
): RecurringProcessResult {
  const generated: Transaction[] = [];
  let changed = false;
  const now = Date.now();

  const updatedRules = rules.map((rule) => {
    if (!rule.enabled || rule.amountCents <= 0) return rule;
    let cursor = rule.nextRunDate;
    let count = 0;

    while (cursor <= todayStr && count < 24) {
      generated.push({
        id: createId('rec-tx'),
        type: rule.type,
        amountCents: rule.amountCents,
        categoryId: rule.type === 'transfer' ? undefined : rule.categoryId,
        accountId: rule.accountId,
        toAccountId: rule.type === 'transfer' ? rule.toAccountId : undefined,
        date: cursor,
        time: '09:00',
        note: rule.note ? `${rule.note}（自动）` : `${rule.name}（周期自动）`,
        createdAt: now + generated.length,
        updatedAt: now + generated.length,
      });
      cursor = advanceRuleDate(rule, cursor);
      count++;
      changed = true;
    }

    return count > 0 ? { ...rule, nextRunDate: cursor } : rule;
  });

  return { generated, updatedRules, changed };
}
