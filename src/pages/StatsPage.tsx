import { Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ModalSheet } from '../components/ModalSheet';
import { MonthPicker } from '../components/MonthPicker';
import { TransactionRow } from '../components/TransactionRow';
import { useLedger } from '../context/LedgerContext';
import type { CategoryType, Transaction } from '../types/ledger';
import {
  computeCategoryStats,
  computeDailySeries,
  computeMonthlySummary,
  computeMonthlyTrend,
  filterTransactionsByMonth,
  type CategoryStat,
} from '../utils/calculations';
import { formatMoney, formatMonthShort } from '../utils/format';
import { IconBadge } from '../utils/icons';

interface StatsPageProps {
  month: string;
  onMonthChange: (next: string) => void;
  onEdit: (tx: Transaction) => void;
  onShare: () => void;
}

export function StatsPage({ month, onMonthChange, onEdit, onShare }: StatsPageProps) {
  const { transactions, categories, categoryMap, accountMap, settings } = useLedger();
  const [mode, setMode] = useState<CategoryType>('expense');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [drillCat, setDrillCat] = useState<CategoryStat | null>(null);

  const monthTxs = useMemo(() => filterTransactionsByMonth(transactions, month), [transactions, month]);
  const summary = useMemo(() => computeMonthlySummary(monthTxs), [monthTxs]);
  const catStats = useMemo(
    () => computeCategoryStats(monthTxs, categories, mode),
    [monthTxs, categories, mode],
  );
  const dailySeries = useMemo(
    () => computeDailySeries(monthTxs, month, mode),
    [monthTxs, month, mode],
  );
  const trend = useMemo(() => computeMonthlyTrend(transactions, month, 6), [transactions, month]);

  const c = settings.currencySymbol;
  const hidden = settings.hideAmounts;
  const totalCents = mode === 'expense' ? summary.expenseCents : summary.incomeCents;
  const activeDayPoint = selectedDay ? dailySeries.find((d) => d.day === selectedDay) : null;
  const maxDaily = Math.max(1, ...dailySeries.map((d) => d.amountCents));
  const maxTrend = Math.max(1, ...trend.flatMap((t) => [t.expenseCents, t.incomeCents]));

  const drillTxs = useMemo(() => {
    if (!drillCat) return [];
    return monthTxs
      .filter((tx) => tx.type === mode && (tx.categoryId ?? 'unknown') === drillCat.categoryId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  }, [drillCat, monthTxs, mode]);

  // SVG donut geometry (pure precomputed offsets)
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = useMemo(() => {
    return catStats.reduce<Array<{ stat: CategoryStat; dash: number; offset: number }>>(
      (acc, stat) => {
        const prev = acc[acc.length - 1];
        const nextOffset = prev ? prev.offset + prev.dash : 0;
        acc.push({ stat, dash: stat.ratio * circumference, offset: nextOffset });
        return acc;
      },
      [],
    );
  }, [catStats, circumference]);

  return (
    <div className="pb-24 pt-safe">
      {/* Header */}
      <div className="px-4 pt-1 pb-2 flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">统计</h1>
        <div className="flex items-center gap-2">
          <MonthPicker month={month} onChange={onMonthChange} variant="dark" />
          <button
            type="button"
            onClick={onShare}
            aria-label="分享统计"
            className="w-9 h-9 rounded-full bg-white text-gray-700 border border-black/5 shadow-xs flex items-center justify-center active:bg-gray-100 cursor-pointer"
          >
            <Share2 size={16} />
          </button>
        </div>
      </div>

      <div className="px-4 pt-2 space-y-4">
        {/* Expense / Income switch */}
        <div className="grid grid-cols-2 bg-gray-200/75 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => {
              setMode('expense');
              setSelectedDay(null);
            }}
            className={`py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              mode === 'expense' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
            }`}
          >
            支出 {formatMoney(summary.expenseCents, c, false, hidden)}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('income');
              setSelectedDay(null);
            }}
            className={`py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              mode === 'income' ? 'bg-white text-emerald-600 shadow-xs' : 'text-gray-500'
            }`}
          >
            收入 {formatMoney(summary.incomeCents, c, false, hidden)}
          </button>
        </div>

        {/* Donut chart + Category ranking */}
        <div className="ios-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-900">
              {mode === 'expense' ? '支出分类构成' : '收入分类构成'}
            </h2>
            <span className="text-xs text-gray-400">共 {catStats.length} 个分类</span>
          </div>

          {catStats.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">
              本月暂无{mode === 'expense' ? '支出' : '收入'}数据
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center py-2">
                <div className="relative w-44 h-44 flex items-center justify-center">
                  <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90">
                    <circle
                      cx="90"
                      cy="90"
                      r={radius}
                      fill="none"
                      stroke="#F3F4F6"
                      strokeWidth="22"
                    />
                    {donutSegments.map(({ stat, dash, offset }) => (
                      <circle
                        key={stat.categoryId}
                        cx="90"
                        cy="90"
                        r={radius}
                        fill="none"
                        stroke={stat.color}
                        strokeWidth="22"
                        strokeDasharray={`${Math.max(1.5, dash - 1.5)} ${circumference}`}
                        strokeDashoffset={-offset}
                        className="cursor-pointer transition-opacity hover:opacity-85"
                        onClick={() => setDrillCat(stat)}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                    <span className="text-[11px] text-gray-400">
                      总{mode === 'expense' ? '支出' : '收入'}
                    </span>
                    <span className="text-base font-bold text-gray-900 tabular-nums mt-0.5 truncate max-w-full">
                      {formatMoney(totalCents, c, false, hidden)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-2.5">
                {catStats.map((stat) => (
                  <button
                    key={stat.categoryId}
                    type="button"
                    onClick={() => setDrillCat(stat)}
                    className="w-full flex items-center gap-3 text-left py-1 rounded-xl active:bg-gray-50 transition-colors cursor-pointer"
                  >
                    <IconBadge icon={stat.icon} color={stat.color} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-gray-900 truncate">{stat.name}</span>
                          <span className="text-xs text-gray-400 tabular-nums">
                            {(stat.ratio * 100).toFixed(1)}%
                          </span>
                          <span className="text-[11px] text-gray-300">· {stat.count}笔</span>
                        </div>
                        <span className="font-semibold text-gray-900 tabular-nums shrink-0">
                          {formatMoney(stat.amountCents, c, false, hidden)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-gray-100 mt-1.5 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(2, stat.ratio * 100)}%`,
                            backgroundColor: stat.color,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Daily bar chart */}
        <div className="ios-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-900">
              每日{mode === 'expense' ? '支出' : '收入'}趋势
            </h2>
            <span className="text-xs text-gray-500 tabular-nums">
              {activeDayPoint
                ? `${activeDayPoint.day}日：${formatMoney(activeDayPoint.amountCents, c, false, hidden)}`
                : `日均 ${formatMoney(Math.round(totalCents / Math.max(1, dailySeries.length)), c, false, hidden)}`}
            </span>
          </div>
          <div className="h-32 flex items-end gap-[3px] pt-3">
            {dailySeries.map((pt) => {
              const hPct = pt.amountCents > 0 ? Math.max(6, (pt.amountCents / maxDaily) * 100) : 2;
              const isSelected = selectedDay === pt.day;
              return (
                <button
                  key={pt.day}
                  type="button"
                  onClick={() => setSelectedDay(isSelected ? null : pt.day)}
                  aria-label={`${pt.day}日 ${formatMoney(pt.amountCents, c, false, hidden)}`}
                  className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
                >
                  <div
                    className={`w-full rounded-t-sm transition-all ${
                      pt.amountCents === 0
                        ? 'bg-gray-100'
                        : isSelected
                          ? 'bg-gray-900'
                          : mode === 'expense'
                            ? 'bg-teal-500/85'
                            : 'bg-emerald-500/85'
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                </button>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] text-gray-400 mt-1.5 tabular-nums">
            <span>1日</span>
            <span>10日</span>
            <span>20日</span>
            <span>{dailySeries.length}日</span>
          </div>
        </div>

        {/* 6-month trend */}
        <div className="ios-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-900">近 6 个月收支对比</h2>
            <div className="flex items-center gap-3 text-[11px] text-gray-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-teal-600" />
                支出
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                收入
              </span>
            </div>
          </div>
          <div className="grid grid-cols-6 gap-2 h-36 items-end pt-3">
            {trend.map((pt) => {
              const expH = pt.expenseCents > 0 ? Math.max(6, (pt.expenseCents / maxTrend) * 100) : 2;
              const incH = pt.incomeCents > 0 ? Math.max(6, (pt.incomeCents / maxTrend) * 100) : 2;
              const isCurrent = pt.month === month;
              return (
                <button
                  key={pt.month}
                  type="button"
                  onClick={() => onMonthChange(pt.month)}
                  className="flex flex-col items-center h-full justify-end gap-1.5 cursor-pointer"
                >
                  <div className="flex items-end gap-1 w-full justify-center flex-1">
                    <div
                      className={`w-2.5 rounded-t-sm ${isCurrent ? 'bg-teal-700' : 'bg-teal-500/70'}`}
                      style={{ height: `${expH}%` }}
                    />
                    <div
                      className={`w-2.5 rounded-t-sm ${isCurrent ? 'bg-emerald-500' : 'bg-emerald-300'}`}
                      style={{ height: `${incH}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] tabular-nums ${
                      isCurrent ? 'font-bold text-teal-700' : 'text-gray-400'
                    }`}
                  >
                    {formatMonthShort(pt.month)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Category drill-down modal */}
      <ModalSheet
        open={drillCat !== null}
        onClose={() => setDrillCat(null)}
        title={drillCat ? `${drillCat.name} · ${formatMoney(drillCat.amountCents, c, false, hidden)}` : ''}
        noPadding
      >
        <div className="divide-y divide-gray-100">
          {drillTxs.map((tx) => (
            <TransactionRow
              key={tx.id}
              tx={tx}
              category={categoryMap.get(tx.categoryId ?? '')}
              account={accountMap.get(tx.accountId)}
              toAccount={tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined}
              currency={c}
              hideAmounts={hidden}
              onClick={() => {
                setDrillCat(null);
                onEdit(tx);
              }}
            />
          ))}
        </div>
      </ModalSheet>
    </div>
  );
}
