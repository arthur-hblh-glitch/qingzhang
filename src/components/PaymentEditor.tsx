import { Plus, Trash2 } from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { createId, formatMoney, getTodayString, parseYuanToCents } from '../utils/format';
import type { PaymentInput } from '../utils/payments';

export type PaymentRow = PaymentInput & { amount: string };

interface Props {
  rows: PaymentRow[];
  total: number;
  onChange: (rows: PaymentRow[]) => void;
  categoryId: string;
  focusTx?: string;
}

export function PaymentEditor({ rows, total, onChange, categoryId, focusTx }: Props) {
  const { accounts, categories, settings } = useLedger();
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const paid = rows.reduce((sum, row) => sum + parseYuanToCents(row.amount), 0);
  const due = total - paid;
  const money = (n: number) => formatMoney(n, settings.currencySymbol);
  const update = (id: string, patch: Partial<PaymentRow>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  const append = () => {
    const last = rows.at(-1);
    onChange([
      ...rows,
      {
        id: createId('payment'),
        date: getTodayString(),
        amountCents: due,
        amount: (due / 100).toString(),
        accountId: last?.accountId,
        categoryId: last?.categoryId ?? categoryId,
      },
    ]);
  };

  const removeRow = (row: PaymentRow, idx: number) => {
    const cents = parseYuanToCents(row.amount);
    if (cents > 0 && !window.confirm(`确定移除第 ${idx + 1} 笔付款（${money(cents)}）吗？`)) {
      return;
    }
    onChange(rows.filter((p) => p.id !== row.id));
  };

  const field = 'w-full min-w-0 rounded-xl bg-white border border-gray-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-teal-500';

  return (
    <section className="space-y-2.5">
      <div className="flex justify-between text-xs font-semibold px-0.5">
        <span className="text-gray-700">已付 {money(paid)}</span>
        <span className={due < 0 ? 'text-rose-600' : 'text-teal-700'}>
          {due < 0 ? '超出总价' : '待付'} {money(Math.abs(due))}
        </span>
      </div>

      {rows.map((row, i) => (
        <div
          key={row.id}
          className={`space-y-2.5 rounded-2xl border p-3 ${
            focusTx && focusTx === row.linkedTransactionId
              ? 'bg-teal-50 border-teal-300'
              : 'bg-gray-50 border-gray-100'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">
              第 {i + 1} 笔 · {row.accountId ? '同步日常' : '仅专项'}
            </span>
            <button
              type="button"
              aria-label={`移除第${i + 1}笔付款`}
              className="p-1.5 -m-1 text-rose-500 active:text-rose-700 cursor-pointer"
              onClick={() => removeRow(row, i)}
            >
              <Trash2 size={15} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              aria-label={`第${i + 1}笔金额`}
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              placeholder="金额(元)"
              className={field}
              value={row.amount}
              onChange={(e) => update(row.id, { amount: e.target.value })}
            />
            <input
              aria-label={`第${i + 1}笔日期`}
              type="date"
              className={field}
              value={row.date}
              onChange={(e) => update(row.id, { date: e.target.value })}
            />
          </div>

          {/* Account pill selector (replaces native select) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => update(row.id, { accountId: undefined })}
              className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                !row.accountId
                  ? 'bg-gray-900 text-white'
                  : 'bg-white text-gray-600 border border-gray-200'
              }`}
            >
              仅记专项
            </button>
            {accounts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() =>
                  update(row.id, {
                    accountId: a.id,
                    categoryId: row.categoryId || categoryId || expenseCategories[0]?.id,
                  })
                }
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                  row.accountId === a.id
                    ? 'bg-gray-900 text-white'
                    : 'bg-white text-gray-600 border border-gray-200'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: row.accountId === a.id ? '#fff' : a.color }}
                />
                <span>{a.name}</span>
              </button>
            ))}
          </div>

          {/* Expense category pills when synced to an account */}
          {row.accountId && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {expenseCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => update(row.id, { categoryId: cat.id })}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    row.categoryId === cat.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-white text-gray-600 border border-gray-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {due > 0 && (
        <button
          type="button"
          className="w-full flex items-center justify-center gap-1 rounded-xl py-2.5 bg-teal-50 text-sm font-semibold text-teal-800 active:bg-teal-100 cursor-pointer"
          onClick={append}
        >
          <Plus size={16} />
          <span>
            {paid ? '付尾款' : '添加付款'} {money(due)}
          </span>
        </button>
      )}
      <p className="text-[11px] text-gray-400">选择账户后，该笔付款将自动记入日常支出。</p>
    </section>
  );
}
