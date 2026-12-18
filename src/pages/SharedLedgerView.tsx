import { ArrowLeft, Eye } from 'lucide-react';
import type { SharedPayload } from '../types/ledger';
import { formatMoney } from '../utils/format';
import { IconBadge } from '../utils/icons';

interface SharedLedgerViewProps {
  payload: SharedPayload;
  onExit: () => void;
}

export function SharedLedgerView({ payload, onExit }: SharedLedgerViewProps) {
  const c = payload.currency;
  const balance = payload.incomeCents - payload.expenseCents;
  const expenseTotals = payload.categoryTotals
    .filter((ct) => ct.type === 'expense')
    .sort((a, b) => b.amountCents - a.amountCents);
  const budgetPct =
    payload.budgetCents > 0 ? Math.round((payload.expenseCents / payload.budgetCents) * 100) : null;

  return (
    <div className="min-h-dvh bg-[#F2F2F7] pb-12">
      {/* Top readonly banner */}
      <div className="sticky top-0 z-20 ios-glass border-b border-black/6 pt-safe">
        <div className="flex items-center justify-between px-4 h-12">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 cursor-pointer"
          >
            <ArrowLeft size={17} />
            <span>我的轻账</span>
          </button>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">
            <Eye size={13} />
            <span>只读分享视图</span>
          </span>
        </div>
      </div>

      <div className="px-4 pt-4 space-y-4">
        {/* Hero */}
        <div className="hero-gradient rounded-[24px] p-5 text-white shadow-lg shadow-teal-900/10">
          <div className="text-xs text-white/80">轻账 · 分享账单</div>
          <h1 className="text-xl font-bold mt-1">{payload.title}</h1>
          <div className="mt-4">
            <div className="text-xs text-white/75">总支出</div>
            <div className="text-3xl font-bold tabular-nums mt-0.5">
              {formatMoney(payload.expenseCents, c)}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/15 text-xs">
            <div>
              <div className="text-white/70">总收入</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatMoney(payload.incomeCents, c)}</div>
            </div>
            <div>
              <div className="text-white/70">结余</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatMoney(balance, c, true)}</div>
            </div>
            <div>
              <div className="text-white/70">预算进度</div>
              <div className="font-semibold tabular-nums mt-0.5">
                {budgetPct !== null ? `${budgetPct}%` : '未设置'}
              </div>
            </div>
          </div>
        </div>

        {/* Category breakdown */}
        <div className="ios-card p-4">
          <h2 className="text-sm font-semibold text-gray-900 mb-3">支出分类占比</h2>
          {expenseTotals.length === 0 ? (
            <p className="text-xs text-gray-400 py-4 text-center">暂无支出记录</p>
          ) : (
            <div className="space-y-3">
              {expenseTotals.map((item, idx) => {
                const cat = payload.categories[item.categoryIndex];
                const ratio = payload.expenseCents > 0 ? item.amountCents / payload.expenseCents : 0;
                return (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat?.color ?? '#64748B' }}
                        />
                        <span className="font-medium text-gray-800">{cat?.name ?? '未分类'}</span>
                        <span className="text-xs text-gray-400 tabular-nums">
                          {Math.round(ratio * 100)}%
                        </span>
                      </div>
                      <span className="font-semibold text-gray-900 tabular-nums">
                        {formatMoney(item.amountCents, c)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(2, ratio * 100)}%`,
                          backgroundColor: cat?.color ?? '#0D9488',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Optional details */}
        {payload.includeDetails && (
          <div className="ios-card overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">账单明细</h2>
              <span className="text-xs text-gray-400">共 {payload.transactions.length} 笔</span>
            </div>
            {payload.transactions.length === 0 ? (
              <p className="text-xs text-gray-400 py-8 text-center">暂无明细记录</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {payload.transactions.map((tx, idx) => {
                  const cat = tx.categoryIndex >= 0 ? payload.categories[tx.categoryIndex] : null;
                  const isTransfer = tx.type === 'transfer';
                  const isIncome = tx.type === 'income';
                  return (
                    <div key={idx} className="flex items-center gap-3 px-4 py-3">
                      <IconBadge
                        icon={isTransfer ? 'arrow-left-right' : (cat?.icon ?? 'circle-ellipsis')}
                        color={isTransfer ? '#2563EB' : (cat?.color ?? '#64748B')}
                        size="sm"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-900 truncate">
                          {isTransfer ? '转账' : (cat?.name ?? '未分类')}
                          {tx.note && <span className="text-xs text-gray-400 font-normal"> · {tx.note}</span>}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5 tabular-nums">
                          {tx.date}
                          {tx.accountName && ` · ${tx.accountName}`}
                          {isTransfer && tx.toAccountName && ` → ${tx.toAccountName}`}
                        </div>
                      </div>
                      <div
                        className={`text-sm font-semibold tabular-nums shrink-0 ${
                          isIncome ? 'text-emerald-600' : isTransfer ? 'text-blue-600' : 'text-gray-900'
                        }`}
                      >
                        {isIncome ? '+' : isTransfer ? '' : '-'}
                        {formatMoney(tx.amountCents, c)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <p className="text-center text-xs text-gray-400 px-4 pt-1">
          此页面为只读快照，查看不会修改或覆盖你本机的记账数据。
        </p>
      </div>
    </div>
  );
}
