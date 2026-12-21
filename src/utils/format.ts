export function formatMoney(
  cents: number,
  symbol = '¥',
  showSign = false,
  masked = false,
): string {
  if (masked) return '****';
  const isNeg = cents < 0;
  const abs = Math.abs(cents) / 100;
  const formatted = abs.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (isNeg) return `-${symbol}${formatted}`;
  if (showSign && cents > 0) return `+${symbol}${formatted}`;
  return `${symbol}${formatted}`;
}

export function formatMoneyPlain(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function parseYuanToCents(input: string): number {
  const cleaned = input.replace(/[,\s¥￥$]/g, '');
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Safely evaluate a simple keypad expression with + and - (e.g. "12.5+8-2.3").
 * Returns cents or null if invalid / <= 0.
 */
export function evaluateKeypadExpression(expr: string): number | null {
  const normalized = expr.replace(/\s+/g, '');
  if (!normalized) return null;
  if (!/^[0-9.+-]+$/.test(normalized)) return null;

  const tokens: string[] = [];
  let current = '';
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if ((ch === '+' || ch === '-') && i > 0 && current !== '') {
      tokens.push(current);
      tokens.push(ch);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  if (tokens.length === 0) return null;

  let totalCents = 0;
  let op: '+' | '-' = '+';
  for (const token of tokens) {
    if (token === '+' || token === '-') {
      op = token;
      continue;
    }
    if ((token.match(/\./g) || []).length > 1) return null;
    const val = Number.parseFloat(token);
    if (!Number.isFinite(val)) return null;
    const cents = Math.round(val * 100);
    totalCents = op === '+' ? totalCents + cents : totalCents - cents;
  }

  return totalCents;
}

export function getTodayString(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowTimeString(now = new Date()): string {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function getCurrentMonth(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}年${m}月`;
}

export function formatMonthShort(month: string): string {
  const [, m] = month.split('-').map(Number);
  return `${m}月`;
}

export function getDaysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatDayHeading(dateStr: string, todayStr = getTodayString()): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const weekday = WEEKDAYS[dateObj.getDay()];

  if (dateStr === todayStr) return `今天 · ${m}月${d}日 ${weekday}`;
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const yesterday = new Date(ty, tm - 1, td - 1);
  const yesterdayStr = getTodayString(yesterday);
  if (dateStr === yesterdayStr) return `昨天 · ${m}月${d}日 ${weekday}`;

  const sameYear = y === ty;
  return sameYear ? `${m}月${d}日 ${weekday}` : `${y}年${m}月${d}日 ${weekday}`;
}

export function formatDateTime(ts: number | null): string {
  if (!ts) return '尚未备份';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function budgetPercent(ratio: number) {
  return ratio > 0 && ratio < 0.01 ? '不足 1%' : Math.round(ratio * 100) + '%';
}
