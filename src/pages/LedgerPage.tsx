import {
  AlertTriangle,
  CalendarDays,
  Eye,
  EyeOff,
  List,
  Plus,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { MonthCalendar } from '../components/MonthCalendar';
import { MonthPicker } from '../components/MonthPicker';
import { TransactionRow } from '../components/TransactionRow';
import { useLedger } from '../context/LedgerContext';
import type { Transaction, TransactionType } from '../types/ledger';
import {
  computeBudgetProgress,
  computeMonthlySummary,
  filterTransactionsByMonth,
  groupTransactionsByDate,
} from '../utils/calculations';
import { formatDayHeading, formatMoney } from '../utils/format';

interface LedgerPageProps {
  month: string;
  onMonthChange: (next: string) => void;
  onAdd: () => void;
  onEdit: (tx: Transaction) => void;
  onShare: () => void;
  onOpenBudget: () => void;
  onOpenProjects: () => void;
}

export function LedgerPage({
  month,
  onMonthChange,
  onAdd,
  onEdit,
  onShare,
  onOpenBudget,
  onOpenProjects,
}: LedgerPageProps) {
  const {
    transactions,
    accountsWithBalance,
    categoryMap,
    accountMap,
    budget,
    settings,
    sampleTxCount,
    toggleHideAmounts,
    loadSampleData,
    clearSampleData,
  } = useLedger();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const monthTxs = useMemo(() => filterTransactionsByMonth(transactions, month), [transactions, month]);
  const summary = useMemo(() => computeMonthlySummary(monthTxs), [monthTxs]);
  const budgetProgress = useMemo(
    () => computeBudgetProgress(budget, month, summary.expenseCents),
    [budget, month, summary.expenseCents],
  );

  const filteredTxs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthTxs.filter((tx) => {
      if (selectedDate && selectedDate.startsWith(`${month}-`) && tx.date !== selectedDate) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (accountFilter !== 'all' && tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) {
        return false;
      }
      if (q) {
        const catName = (categoryMap.get(tx.categoryId ?? '')?.name ?? '').toLowerCase();
        const accName = (accountMap.get(tx.accountId)?.name ?? '').toLowerCase();
        const note = tx.note.toLowerCase();
        const amt = (tx.amountCents / 100).toFixed(2);
        return catName.includes(q) || accName.includes(q) || note.includes(q) || amt.includes(q);
      }
      return true;
    });
  }, [monthTxs, month, selectedDate, typeFilter, accountFilter, query, categoryMap, accountMap]);

  const groups = useMemo(() => groupTransactionsByDate(filteredTxs), [filteredTxs]);
  const c = settings.currencySymbol;
  const hidden = settings.hideAmounts;
  const hasFilters = typeFilter !== 'all' || accountFilter !== 'all' || query.trim() !== '' || (selectedDate !== null && selectedDate.startsWith(`${month}-`));

  return (
    <div className="pb-24">
      {/* Top gradient hero */}
      <div className="hero-gradient pt-safe-hero px-4 pb-6 rounded-b-[28px] text-white shadow-md shadow-teal-900/10">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="inline-flex bg-black/18 p-0.5 rounded-full">
            <button
              type="button"
              className="px-3 py-1 rounded-full text-xs font-semibold bg-white text-teal-800 shadow-xs cursor-pointer"
            >
              日常账单
            </button>
            <button
              type="button"
              onClick={onOpenProjects}
              className="px-3 py-1 rounded-full text-xs font-semibold text-white/85 active:text-white cursor-pointer"
            >
              专项账本
            </button>
          </div>
          <span className="text-sm font-bold tracking-tight text-white/95">轻账</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MonthPicker month={month} onChange={onMonthChange} variant="light" />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void toggleHideAmounts()}
              aria-label={hidden ? '显示金额' : '隐藏金额'}
              className="w-9 h-9 rounded-full bg-white/16 text-white flex items-center justify-center active:bg-white/25 cursor-pointer"
            >
              {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="搜索账单"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                searchOpen || query ? 'bg-white text-teal-700' : 'bg-white/16 text-white active:bg-white/25'
              }`}
            >
              <Search size={17} />
            </button>
            <button
              type="button"
              onClick={onShare}
              aria-label="分享账单"
              className="w-9 h-9 rounded-full bg-white/16 text-white flex items-center justify-center active:bg-white/25 cursor-pointer"
            >
              <Share2 size={17} />
            </button>
          </div>
        </div>

        {/* Main metrics */}
        <div className="mt-5">
          <div className="text-xs text-white/80">本月支出</div>
          <div className="text-[34px] leading-tight font-bold tabular-nums tracking-tight mt-0.5">
            {formatMoney(summary.expenseCents, c, false, hidden)}
          </div>
          <div className="grid grid-cols-2 gap-4 mt-3.5 text-sm">
            <div>
              <span className="text-xs text-white/75">本月收入</span>
              <div className="font-semibold tabular-nums mt-0.5">
                {formatMoney(summary.incomeCents, c, false, hidden)}
              </div>
            </div>
            <div>
              <span className="text-xs text-white/75">本月结余</span>
              <div className="font-semibold tabular-nums mt-0.5">
                {formatMoney(summary.balanceCents, c, true, hidden)}
              </div>
            </div>
          </div>
        </div>

        {/* Compact budget progress strip */}
        {budgetProgress.status !== 'unset' && (
          <button
            type="button"
            onClick={onOpenBudget}
            className="w-full mt-4 rounded-2xl bg-black/14 px-3.5 py-2.5 text-left active:bg-black/20 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1 text-white/90">
                {(budgetProgress.status === 'warning' || budgetProgress.status === 'over') && (
                  <AlertTriangle size={13} className="text-amber-300" />
                )}
                <span>
                  {budgetProgress.status === 'over'
                    ? `已超支 ${formatMoney(Math.abs(budgetProgress.remainingCents), c, false, hidden)}`
                    : `预算剩余 ${formatMoney(budgetProgress.remainingCents, c, false, hidden)}`}
                </span>
              </span>
              <span className="tabular-nums text-white/85 font-medium">
                {Math.round(budgetProgress.ratio * 100)}% / {formatMoney(budgetProgress.budgetCents, c, false, hidden)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/20 mt-2 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  budgetProgress.status === 'over'
                    ? 'bg-rose-400'
                    : budgetProgress.status === 'warning'
                      ? 'bg-amber-300'
                      : 'bg-white'
                }`}
                style={{ width: `${Math.min(100, budgetProgress.ratio * 100)}%` }}
              />
            </div>
          </button>
        )}
      </div>

      {/* Search bar (collapsible) */}
      {searchOpen && (
        <div className="px-4 pt-3">
          <div className="flex items-center gap-2 bg-white rounded-2xl px-3.5 py-2.5 shadow-xs border border-black/5">
            <Search size={16} className="text-gray-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索分类、备注、账户或金额..."
              autoFocus
              className="flex-1 text-sm text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-gray-400 active:text-gray-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filter pills & List/Calendar switch */}
      <div className="px-4 pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
        <div className="shrink-0 inline-flex bg-white border border-black/5 rounded-full p-0.5">
          <button
            type="button"
            onClick={() => {
              setViewMode('list');
              setSelectedDate(null);
            }}
            aria-label="列表视图"
            className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
              viewMode === 'list' ? 'bg-gray-900 text-white' : 'text-gray-500'
            }`}
          >
            <List size={14} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            aria-label="日历视图"
            className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
              viewMode === 'calendar' ? 'bg-gray-900 text-white' : 'text-gray-500'
            }`}
          >
            <CalendarDays size={14} />
          </button>
        </div>
        {[
          { key: 'all' as const, label: '全部' },
          { key: 'expense' as const, label: '支出' },
          { key: 'income' as const, label: '收入' },
          { key: 'transfer' as const, label: '转账' },
        ].map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={() => setTypeFilter(pill.key)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              typeFilter === pill.key
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-600 border border-black/5 active:bg-gray-100'
            }`}
          >
            {pill.label}
          </button>
        ))}
        <select
          aria-label="按账户筛选"
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium outline-none cursor-pointer ${
            accountFilter !== 'all'
              ? 'bg-teal-700 text-white'
              : 'bg-white text-gray-600 border border-black/5'
          }`}
        >
          <option value="all">全部账户</option>
          {accountsWithBalance.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        {sampleTxCount > 0 && (
          <button
            type="button"
            onClick={() => void clearSampleData()}
            className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200/70 active:bg-amber-100 cursor-pointer"
          >
            清除示例 ({sampleTxCount})
          </button>
        )}
      </div>

      {/* Optional monthly calendar heatmap */}
      {viewMode === 'calendar' && (
        <div className="px-4 pt-3">
          <MonthCalendar
            month={month}
            transactions={monthTxs}
            selectedDate={selectedDate && selectedDate.startsWith(`${month}-`) ? selectedDate : null}
            onSelectDate={setSelectedDate}
            hideAmounts={hidden}
          />
        </div>
      )}

      {/* Transaction list */}
      <div className="px-4 pt-3 space-y-3">
        {groups.length === 0 ? (
          <div className="ios-card px-6 py-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
              <Plus size={24} />
            </div>
            <h3 className="text-base font-semibold text-gray-900 mt-3">
              {hasFilters ? '没有符合条件的账单' : '本月还没有记账记录'}
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              {hasFilters
                ? '试试切换筛选条件或清空搜索关键词'
                : '点击下方按钮或底部「+」，随时记录第一笔收支'}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 mt-5">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter('all');
                    setAccountFilter('all');
                    setQuery('');
                    setSelectedDate(null);
                  }}
                  className="px-5 py-2.5 rounded-full bg-gray-900 text-white text-xs font-semibold cursor-pointer"
                >
                  清除筛选
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onAdd}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-full hero-gradient text-white text-xs font-semibold shadow-sm active:opacity-90 cursor-pointer"
                  >
                    立即记一笔
                  </button>
                  {transactions.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void loadSampleData()}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-5 py-2.5 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold active:bg-teal-100 cursor-pointer"
                    >
                      <Sparkles size={14} />
                      <span>载入示例账单体验</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.date} className="ios-card overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50/70 border-b border-gray-100 text-xs text-gray-500">
                <span className="font-medium">{formatDayHeading(group.date)}</span>
                <div className="flex items-center gap-2.5 tabular-nums">
                  {group.incomeCents > 0 && (
                    <span>收 {formatMoney(group.incomeCents, c, false, hidden)}</span>
                  )}
                  {group.expenseCents > 0 && (
                    <span>支 {formatMoney(group.expenseCents, c, false, hidden)}</span>
                  )}
                </div>
              </div>
              <div className="divide-y divide-gray-100">
                {group.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    tx={tx}
                    category={categoryMap.get(tx.categoryId ?? '')}
                    account={accountMap.get(tx.accountId)}
                    toAccount={tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined}
                    currency={c}
                    hideAmounts={hidden}
                    onClick={() => onEdit(tx)}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
