import { ArrowRight } from 'lucide-react';
import type { Category, Transaction } from '../types/ledger';
import type { AccountWithBalance } from '../utils/calculations';
import { formatMoney } from '../utils/format';
import { IconBadge } from '../utils/icons';

interface TransactionRowProps {
  tx: Transaction;
  category?: Category;
  account?: AccountWithBalance;
  toAccount?: AccountWithBalance;
  currency: string;
  hideAmounts?: boolean;
  onClick?: () => void;
}

export function TransactionRow({
  tx,
  category,
  account,
  toAccount,
  currency,
  hideAmounts = false,
  onClick,
}: TransactionRowProps) {
  const isTransfer = tx.type === 'transfer';
  const isIncome = tx.type === 'income';

  const icon = isTransfer ? 'arrow-left-right' : (category?.icon ?? 'circle-ellipsis');
  const color = isTransfer ? '#2563EB' : (category?.color ?? '#64748B');
  const title = isTransfer ? '账户转账' : (category?.name ?? '未分类');

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-gray-50 transition-colors cursor-pointer"
    >
      <IconBadge icon={icon} color={color} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[15px] font-medium text-gray-900 truncate">{title}</span>
          {tx.note && (
            <span className="text-xs text-gray-400 truncate max-w-[55%]">· {tx.note}</span>
          )}
        </div>
        <div className="flex items-center gap-1 text-xs text-gray-400 mt-0.5">
          <span className="truncate">{account?.name ?? '未知账户'}</span>
          {isTransfer && (
            <>
              <ArrowRight size={11} className="shrink-0" />
              <span className="truncate">{toAccount?.name ?? '未知账户'}</span>
            </>
          )}
          <span className="mx-0.5">·</span>
          <span className="tabular-nums">{tx.time}</span>
        </div>
      </div>
      <div
        className={`text-[15px] font-semibold tabular-nums shrink-0 ${
          isIncome ? 'text-emerald-600' : isTransfer ? 'text-blue-600' : 'text-gray-900'
        }`}
      >
        {hideAmounts ? '' : isIncome ? '+' : isTransfer ? '' : '-'}
        {formatMoney(tx.amountCents, currency, false, hideAmounts)}
      </div>
    </button>
  );
}
