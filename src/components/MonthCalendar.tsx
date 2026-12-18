import { useMemo } from 'react';
import type { Transaction } from '../types/ledger';
import { getDaysInMonth, getTodayString } from '../utils/format';

interface MonthCalendarProps {
  month: string;
  transactions: Transaction[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  hideAmounts?: boolean;
}

const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

function compactYuan(cents: number, masked: boolean): string {
  if (masked) return '**';
  const val = cents / 100;
  if (val >= 10000) return `${(val / 10000).toFixed(1)}w`;
  if (val >= 1000) return `${Math.round(val)}`;
  return val % 1 === 0 ? `${val}` : val.toFixed(0);
}

export function MonthCalendar({
  month,
  transactions,
  selectedDate,
  onSelectDate,
  hideAmounts = false,
}: MonthCalendarProps) {
  const todayStr = getTodayString();

  const { leadingBlanks, days, maxExpense } = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const firstWeekday = new Date(y, m - 1, 1).getDay();
    const totalDays = getDaysInMonth(month);
    const byDay = new Map<number, { expense: number; income: number; count: number }>();

    for (const tx of transactions) {
      if (!tx.date.startsWith(`${month}-`)) continue;
      const d = Number.parseInt(tx.date.slice(8, 10), 10);
      const cur = byDay.get(d) ?? { expense: 0, income: 0, count: 0 };
      if (tx.type === 'expense') cur.expense += tx.amountCents;
      else if (tx.type === 'income') cur.income += tx.amountCents;
      cur.count += 1;
      byDay.set(d, cur);
    }

    let maxExp = 0;
    const list = Array.from({ length: totalDays }, (_, idx) => {
      const day = idx + 1;
      const stats = byDay.get(day) ?? { expense: 0, income: 0, count: 0 };
      if (stats.expense > maxExp) maxExp = stats.expense;
      return {
        day,
        date: `${month}-${String(day).padStart(2, '0')}`,
        ...stats,
      };
    });

    return { leadingBlanks: firstWeekday, days: list, maxExpense: maxExp };
  }, [month, transactions]);

  return (
    <div className="ios-card p-3.5">
      <div className="grid grid-cols-7 text-center text-[11px] font-medium text-gray-400 mb-2">
        {WEEK_LABELS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <div key={`b-${i}`} className="h-12" />
        ))}
        {days.map((d) => {
          const isSelected = selectedDate === d.date;
          const isToday = d.date === todayStr;
          const ratio = maxExpense > 0 && d.expense > 0 ? d.expense / maxExpense : 0;
          let heatClass = 'bg-transparent';
          if (!isSelected && ratio > 0) {
            if (ratio >= 0.7) heatClass = 'bg-teal-100/95';
            else if (ratio >= 0.35) heatClass = 'bg-teal-50/95';
            else heatClass = 'bg-gray-50';
          }
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : d.date)}
              className={`h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                isSelected ? 'bg-gray-900 text-white shadow-xs' : `${heatClass} text-gray-800 active:bg-gray-100`
              } ${isToday && !isSelected ? 'ring-1.5 ring-teal-600' : ''}`}
            >
              <span className={`text-xs font-semibold tabular-nums leading-none ${isToday && !isSelected ? 'text-teal-700' : ''}`}>
                {d.day}
              </span>
              {d.expense > 0 ? (
                <span
                  className={`text-[9px] tabular-nums leading-none truncate max-w-[92%] ${
                    isSelected ? 'text-white/85' : 'text-gray-500'
                  }`}
                >
                  -{compactYuan(d.expense, hideAmounts)}
                </span>
              ) : d.income > 0 ? (
                <span
                  className={`text-[9px] tabular-nums leading-none truncate max-w-[92%] ${
                    isSelected ? 'text-emerald-300' : 'text-emerald-600'
                  }`}
                >
                  +{compactYuan(d.income, hideAmounts)}
                </span>
              ) : (
                <span className="h-[9px]" />
              )}
              {d.expense > 0 && d.income > 0 && (
                <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-emerald-300' : 'bg-emerald-500'}`} />
              )}
            </button>
          );
        })}
      </div>
      {selectedDate && (
        <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span>已筛选：{selectedDate}</span>
          <button
            type="button"
            onClick={() => onSelectDate(null)}
            className="text-teal-700 font-medium cursor-pointer"
          >
            显示全月
          </button>
        </div>
      )}
    </div>
  );
}
