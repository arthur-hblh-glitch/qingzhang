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
  const paid = rows.reduce((sum, row) => sum + parseYuanToCents(row.amount), 0);
  const due = total - paid;
  const money = (n: number) => formatMoney(n, settings.currencySymbol);
  const update = (id: string, patch: Partial<PaymentRow>) =>
    onChange(rows.map(row => row.id === id ? { ...row, ...patch } : row));

  const append = () => {
    const last = rows.at(-1);
    onChange([...rows, {
      id: createId('payment'), date: getTodayString(), amountCents: due, amount: (due / 100).toString(),
      accountId: last?.accountId, categoryId: last?.categoryId ?? categoryId,
    }]);
  };
  const field = 'w-full min-w-0 rounded-lg bg-white border border-gray-200 px-2 py-2 text-sm tabular-nums';
  return (
    <section className="space-y-2">
      <div className="flex justify-between text-xs font-semibold">
        <span>已付 {money(paid)}</span>
        <span className={due < 0 ? 'text-rose-600' : 'text-teal-700'}>
          {due < 0 ? '超出总价' : '待付'} {money(Math.abs(due))}
        </span>
      </div>
      {rows.map((row, i) => (
        <div key={row.id} className={`space-y-2 rounded-2xl border p-3 ${focusTx && focusTx === row.linkedTransactionId ? 'bg-teal-50 border-teal-300' : 'bg-gray-50 border-gray-100'}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700">
              第 {i + 1} 笔付款 · {row.accountId ? '同步日常' : '仅专项'}
            </span>
            <button type="button" aria-label={`移除第${i+1}笔付款`} className="p-2 -m-1 text-rose-600"
              onClick={() => onChange(rows.filter(p => p.id !== row.id))}>
              <Trash2 size={15} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input aria-label={`第${i+1}笔金额`} type="number" min="0.01" step="0.01" inputMode="decimal"
              className={field} value={row.amount} onChange={e => update(row.id, { amount: e.target.value })} />
            <input aria-label={`第${i+1}笔日期`} type="date" className={field} value={row.date}
              onChange={e => update(row.id, { date: e.target.value })} />
            <select className={field} aria-label={`第${i+1}笔账户`} value={row.accountId ?? ''}
              onChange={e => update(row.id, { accountId: e.target.value || undefined, categoryId: row.categoryId || categoryId })}>
              <option value="">仅记专项</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            {row.accountId && <select aria-label={`第${i+1}笔分类`} className={field} value={row.categoryId ?? ''}
              onChange={e => update(row.id, { categoryId: e.target.value })}>
              <option value="">请选择分类</option>
              {categories.filter(c => c.type === 'expense').map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>}
          </div>
        </div>
      ))}
      {due > 0 && (
        <button type="button" className="w-full flex items-center justify-center gap-1 rounded-xl py-3 bg-teal-50 text-sm font-semibold text-teal-800" onClick={append}>
          <Plus size={16} />{paid ? '付尾款' : '添加付款'} {money(due)}
        </button>
      )}
      <p className="text-xs text-gray-500">可修改每笔金额和日期。选择账户后，这笔付款会计入日常支出。</p>
    </section>
  );
}
