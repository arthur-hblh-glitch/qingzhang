import { ArrowLeft, Eye } from 'lucide-react';
import { useState } from 'react';
import type { ProjectItemStatus } from '../types/ledger';
import { formatMoney } from '../utils/format';
import { formatQuantitySpec, getItemPendingCents, STATUS_LABELS } from '../utils/projects';
import type { SharedProjectPayload } from '../utils/projectShare';

interface SharedProjectViewProps {
  payload: SharedProjectPayload;
  onExit: () => void;
}

const STATUS_BADGE_CLASS: Record<ProjectItemStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700',
  deposit: 'bg-amber-50 text-amber-700',
  pending: 'bg-rose-50 text-rose-600',
};

export function SharedProjectView({ payload, onExit }: SharedProjectViewProps) {
  const [stageFilter, setStageFilter] = useState<string>('all');
  const c = payload.currency;
  const accent = /^#[0-9a-fA-F]{6}$/.test(payload.color) ? payload.color : '#D97706';
  const totalCount = payload.stageTotals.reduce((acc, s) => acc + s.count, 0);
  const ratio = payload.budgetCents > 0 ? payload.totalCents / payload.budgetCents : 0;
  const isOver = payload.budgetCents > 0 && ratio > 1;
  const visibleItems =
    stageFilter === 'all' ? payload.items : payload.items.filter((i) => i.stage === stageFilter);

  return (
    <div className="min-h-dvh bg-[#F2F2F7] pb-12">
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
            <span>专项只读分享</span>
          </span>
        </div>
      </div>

      <div className="px-4 pt-4 space-y-4">
        {/* Hero */}
        <div
          className="rounded-[24px] p-5 text-white shadow-lg"
          style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accent}DD 100%)` }}
        >
          <div className="text-xs text-white/85">轻账 · 专项花费清单</div>
          <h1 className="text-xl font-bold mt-1">{payload.name}</h1>
          {payload.note && <p className="text-xs text-white/80 mt-0.5">{payload.note}</p>}
          <div className="mt-4">
            <div className="text-xs text-white/80">总花费（共 {totalCount} 项）</div>
            <div className="text-3xl font-bold tabular-nums mt-0.5">
              {formatMoney(payload.totalCents, c)}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/20 text-xs">
            <div>
              <div className="text-white/75">已付</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatMoney(payload.paidCents, c)}</div>
            </div>
            <div>
              <div className="text-white/75">待付/尾款</div>
              <div className="font-semibold tabular-nums mt-0.5">{formatMoney(payload.pendingCents, c)}</div>
            </div>
            <div>
              <div className="text-white/75">{isOver ? '已超支' : '预算剩余'}</div>
              <div className="font-semibold tabular-nums mt-0.5">
                {payload.budgetCents > 0
                  ? formatMoney(Math.abs(payload.budgetCents - payload.totalCents), c)
                  : '未设置'}
              </div>
            </div>
          </div>
          {payload.budgetCents > 0 && (
            <div className="mt-3">
              <div className="flex justify-between text-[11px] text-white/85 mb-1">
                <span>总预算 {formatMoney(payload.budgetCents, c)}</span>
                <span className="tabular-nums">{Math.round(ratio * 100)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
                <div
                  className={`h-full rounded-full ${isOver ? 'bg-rose-300' : 'bg-white'}`}
                  style={{ width: `${Math.min(100, ratio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Stage breakdown */}
        <div className="ios-card p-4">
          <h2 className="text-sm font-semibold text-gray-900 mb-3">各阶段花费汇总</h2>
          {payload.stageTotals.length === 0 ? (
            <p className="text-xs text-gray-400 py-4 text-center">暂无花费记录</p>
          ) : (
            <div className="space-y-3">
              {payload.stageTotals.map((st) => {
                const r = payload.totalCents > 0 ? st.totalCents / payload.totalCents : 0;
                return (
                  <div key={st.stage} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-gray-800">{st.stage}</span>
                        <span className="text-xs text-gray-400 tabular-nums">
                          {Math.round(r * 100)}% · {st.count}项
                        </span>
                      </div>
                      <span className="font-semibold text-gray-900 tabular-nums">
                        {formatMoney(st.totalCents, c)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(2, r * 100)}%`, backgroundColor: accent }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Details */}
        {payload.includeDetails && (
          <>
            {payload.stages.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setStageFilter('all')}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                    stageFilter === 'all' ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 border border-black/5'
                  }`}
                >
                  全部 ({payload.items.length})
                </button>
                {payload.stages.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStageFilter(st)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                      stageFilter === st ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 border border-black/5'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}

            <div className="ios-card overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900">花费明细</h2>
                <span className="text-xs text-gray-400">共 {visibleItems.length} 项</span>
              </div>
              {visibleItems.length === 0 ? (
                <p className="text-xs text-gray-400 py-8 text-center">暂无明细</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {visibleItems.map((item, idx) => {
                    const spec = formatQuantitySpec(
                      { id: '', createdAt: 0, updatedAt: 0, ...item },
                      c,
                    );
                    const pending = getItemPendingCents({ id: '', createdAt: 0, updatedAt: 0, ...item });
                    return (
                      <div key={idx} className="px-4 py-3 flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-medium text-gray-900">{item.name}</span>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${STATUS_BADGE_CLASS[item.status]}`}>
                              {STATUS_LABELS[item.status]}
                            </span>
                          </div>
                          <div className="flex items-center flex-wrap gap-x-1.5 text-xs text-gray-400 mt-0.5">
                            <span className="text-gray-500">{item.stage}</span>
                            {spec && <span className="tabular-nums">· {spec}</span>}
                            {item.vendor && <span>· {item.vendor}</span>}
                            <span className="tabular-nums">· {item.date.slice(5)}</span>
                          </div>
                          {item.note && <div className="text-xs text-gray-400 mt-0.5">{item.note}</div>}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-semibold text-gray-900 tabular-nums">
                            {formatMoney(item.amountCents, c)}
                          </div>
                          {item.status === 'deposit' && pending > 0 && (
                            <div className="text-[11px] text-amber-600 tabular-nums">
                              待付 {formatMoney(pending, c)}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        <p className="text-center text-xs text-gray-400 px-4">
          此页面为只读快照，无需登录即可查看，且不会影响你本机的记账数据。
        </p>
      </div>
    </div>
  );
}
