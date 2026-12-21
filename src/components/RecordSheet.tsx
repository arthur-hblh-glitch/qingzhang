import { ArrowLeftRight, BookmarkPlus, Calendar, Delete, Settings2, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLedger } from '../context/LedgerContext';
import type { QuickAddPrefill, Transaction, TransactionTemplate, TransactionType } from '../types/ledger';
import {
  evaluateKeypadExpression,
  formatMoney,
  getNowTimeString,
  getTodayString,
} from '../utils/format';
import { IconBadge } from '../utils/icons';
import { ModalSheet } from './ModalSheet';

interface RecordSheetProps {
  open: boolean;
  onClose: () => void;
  editingTx?: Transaction | null;
  initialType?: TransactionType;
  initialAccountId?: string;
  initialDate?: string;
  prefill?: QuickAddPrefill | null;
  onManageCategories?: () => void;
}

const TYPE_TABS: Array<{ key: TransactionType; label: string }> = [
  { key: 'expense', label: '支出' },
  { key: 'income', label: '收入' },
  { key: 'transfer', label: '转账' },
];

export function RecordSheet({
  open,
  onClose,
  editingTx,
  initialType = 'expense',
  initialAccountId,
  initialDate,
  prefill,
  onManageCategories,
}: RecordSheetProps) {
  const {
    categories,
    accountsWithBalance,
    templates,
    categoryMap,
    settings,
    saveTransaction,
    deleteTransaction,
    saveTemplate,
    showToast,
  } = useLedger();

  const [type, setType] = useState<TransactionType>('expense');
  const [expr, setExpr] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayString());
  const [time, setTime] = useState<string>(getNowTimeString());
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [categories, type],
  );

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setType(editingTx.type);
      setExpr((editingTx.amountCents / 100).toString());
      setCategoryId(editingTx.categoryId ?? '');
      setAccountId(editingTx.accountId);
      setToAccountId(editingTx.toAccountId ?? '');
      setDate(editingTx.date);
      setTime(editingTx.time);
      setNote(editingTx.note);
    } else {
      const targetType = prefill?.type ?? initialType;
      setType(targetType);
      setExpr(prefill?.amount && /^[0-9.+-]+$/.test(prefill.amount) ? prefill.amount : '');
      const matchedAcc = prefill?.accountName
        ? accountsWithBalance.find((a) => a.name.includes(prefill.accountName!))?.id
        : undefined;
      const firstAcc = matchedAcc || initialAccountId || accountsWithBalance[0]?.id || '';
      const secondAcc =
        accountsWithBalance.find((a) => a.id !== firstAcc)?.id || accountsWithBalance[0]?.id || '';
      setAccountId(firstAcc);
      setToAccountId(secondAcc);
      if (prefill?.categoryName && targetType !== 'transfer') {
        const matchedCat = categories.find(
          (c) => c.type === targetType && c.name.includes(prefill.categoryName!),
        );
        if (matchedCat) setCategoryId(matchedCat.id);
      }
      setDate(initialDate ?? getTodayString());
      setTime(getNowTimeString());
      setNote(prefill?.note ?? '');
    }
  }, [open, editingTx, initialType, initialAccountId, initialDate, prefill, accountsWithBalance, categories]);

  useEffect(() => {
    if (!open || type === 'transfer') return;
    if (!visibleCategories.some((c) => c.id === categoryId)) {
      setCategoryId(visibleCategories[0]?.id ?? '');
    }
  }, [open, type, visibleCategories, categoryId]);

  const hasOperator = /[+-]/.test(expr.slice(1));
  const evaluatedCents = useMemo(() => evaluateKeypadExpression(expr), [expr]);

  const handleKey = (key: string) => {
    if (key === 'del') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === 'clear') {
      setExpr('');
      return;
    }
    if (key === '+' || key === '-') {
      setExpr((prev) => {
        if (!prev) return '';
        if (prev.endsWith('+') || prev.endsWith('-')) return prev.slice(0, -1) + key;
        if (prev.endsWith('.')) return prev.slice(0, -1) + key;
        return prev + key;
      });
      return;
    }
    if (key === '.') {
      setExpr((prev) => {
        const lastPart = prev.split(/[+-]/).pop() ?? '';
        if (lastPart.includes('.')) return prev;
        return lastPart === '' ? `${prev}0.` : `${prev}.`;
      });
      return;
    }
    setExpr((prev) => {
      const lastPart = prev.split(/[+-]/).pop() ?? '';
      if (lastPart.includes('.') && lastPart.split('.')[1].length >= 2) return prev;
      if (lastPart.length >= 9) return prev;
      if (lastPart === '0') return prev.slice(0, -1) + key;
      return prev + key;
    });
  };

  const handleEvaluateOnly = () => {
    if (evaluatedCents === null || evaluatedCents <= 0) {
      showToast('请输入有效的正数金额', 'error');
      return;
    }
    setExpr((evaluatedCents / 100).toString());
  };

  const handleSubmit = async (keepOpen: boolean) => {
    if (saving) return;
    const cents = evaluateKeypadExpression(expr);
    if (cents === null || cents <= 0) {
      showToast('请输入大于 0 的金额', 'error');
      return;
    }
    if (!accountId) {
      showToast('请先选择账户', 'error');
      return;
    }
    if (type === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        showToast('转出和转入账户不能相同', 'error');
        return;
      }
    } else if (!categoryId) {
      showToast('请选择分类', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveTransaction({
        id: editingTx?.id,
        createdAt: editingTx?.createdAt,
        type,
        amountCents: cents,
        categoryId: type === 'transfer' ? undefined : categoryId,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        date,
        time: editingTx ? time : getNowTimeString(),
        note: note.trim(),
      });
      showToast(editingTx ? '已更新' : '已记一笔', 'success');
      if (keepOpen && !editingTx) {
        setExpr('');
        setNote('');
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApplyTemplate = (tpl: TransactionTemplate) => {
    setType(tpl.type);
    setExpr((tpl.amountCents / 100).toString());
    if (tpl.categoryId) setCategoryId(tpl.categoryId);
    setAccountId(tpl.accountId);
    if (tpl.toAccountId) setToAccountId(tpl.toAccountId);
    setNote(tpl.note);
  };

  const handleSaveAsTemplate = async () => {
    const cents = evaluateKeypadExpression(expr);
    if (cents === null || cents <= 0) {
      showToast('请先输入金额再保存为模板', 'error');
      return;
    }
    const catName = categoryMap.get(categoryId)?.name;
    const defaultName = note.trim() || catName || '常用账单';
    await saveTemplate({
      name: defaultName.slice(0, 10),
      type,
      amountCents: cents,
      categoryId: type === 'transfer' ? undefined : categoryId,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      note: note.trim(),
    });
    showToast(`已存模板「${defaultName.slice(0, 10)}」`, 'success');
  };

  const handleDelete = async () => {
    if (!editingTx) return;
    if (!window.confirm('确定删除这笔账单吗？')) return;
    await deleteTransaction(editingTx.id);
    showToast('已删除');
    onClose();
  };

  const swapTransferAccounts = () => {
    setAccountId(toAccountId);
    setToAccountId(accountId);
  };

  const todayStr = getTodayString();
  const displayAmount = expr || '0';
  const amountColor =
    type === 'income' ? 'text-emerald-600' : type === 'transfer' ? 'text-blue-600' : 'text-gray-900';

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      maxHeightClass="max-h-[94dvh]"
      noPadding
      title={editingTx ? '编辑账单' : '记一笔'}
      headerRight={
        editingTx ? (
          <button
            type="button"
            onClick={() => void handleDelete()}
            aria-label="删除"
            className="w-8 h-8 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:bg-rose-100 cursor-pointer"
          >
            <Trash2 size={16} />
          </button>
        ) : null
      }
    >
      <div className="record-body flex flex-col">
        {/* Segmented control + Amount row */}
        <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-gray-100 space-y-2.5">
          <div className="grid grid-cols-3 bg-gray-100 p-1 rounded-xl">
            {TYPE_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setType(t.key)}
                className={`py-1.5 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                  type === t.key ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-baseline justify-between px-1">
            <span className="text-xs text-gray-400">
              {hasOperator && evaluatedCents !== null && evaluatedCents > 0
                ? `= ${formatMoney(evaluatedCents, settings.currencySymbol)}`
                : type === 'expense'
                  ? '支出'
                  : type === 'income'
                    ? '收入'
                    : '转账'}
            </span>
            <div className={`text-[34px] leading-none font-bold tabular-nums tracking-tight ${amountColor} truncate max-w-[78%]`}>
              <span className="text-xl font-semibold mr-0.5">{settings.currencySymbol}</span>
              {displayAmount}
            </div>
          </div>
        </div>

        {/* Quick template strip */}
        {!editingTx && templates.length > 0 && (
          <div className="px-4 pt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyTemplate(tpl)}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-medium active:bg-teal-100 cursor-pointer"
              >
                <span>{tpl.name}</span>
                <span className="tabular-nums opacity-70">
                  {formatMoney(tpl.amountCents, settings.currencySymbol, false, settings.hideAmounts)}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Category grid (4 spacious columns) OR Visual transfer account selector */}
        <div className="record-categories px-3.5 py-3 min-h-0 overflow-y-auto">
          {type === 'transfer' ? (
            <div className="space-y-3 py-1">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-gray-500 px-1">
                  <span>转出账户</span>
                  <button
                    type="button"
                    onClick={swapTransferAccounts}
                    className="inline-flex items-center gap-1 text-teal-700 font-medium cursor-pointer"
                  >
                    <ArrowLeftRight size={13} />
                    <span>互换</span>
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {accountsWithBalance.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAccountId(a.id)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        accountId === a.id
                          ? 'bg-gray-900 text-white border-gray-900'
                          : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: accountId === a.id ? '#fff' : a.color }}
                      />
                      <span>{a.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-gray-500 px-1">转入账户</div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {accountsWithBalance.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setToAccountId(a.id)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        toAccountId === a.id
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: toAccountId === a.id ? '#fff' : a.color }}
                      />
                      <span>{a.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-y-3 gap-x-1.5">
              {visibleCategories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex flex-col items-center gap-1.5 py-1.5 rounded-2xl transition-all cursor-pointer ${
                      selected ? 'bg-teal-50/70' : 'active:bg-gray-50'
                    }`}
                  >
                    <IconBadge icon={cat.icon} color={cat.color} size="md" solid={selected} />
                    <span
                      className={`text-xs truncate max-w-full px-1 ${
                        selected ? 'font-semibold text-gray-900' : 'text-gray-500'
                      }`}
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              })}
              {onManageCategories && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onManageCategories();
                  }}
                  className="flex flex-col items-center gap-1.5 py-1.5 rounded-2xl active:bg-gray-50 cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-2xl border border-dashed border-gray-300 text-gray-400 flex items-center justify-center">
                    <Settings2 size={18} />
                  </div>
                  <span className="text-xs text-gray-400">管理</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Account pills + Date & Note row */}
        <div className="px-3.5 py-2 bg-gray-50 border-t border-gray-100 space-y-2 shrink-0">
          {type !== 'transfer' && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {accountsWithBalance.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAccountId(a.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                    accountId === a.id
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-600 border-gray-200'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: accountId === a.id ? '#fff' : a.color }}
                  />
                  <span>{a.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <label className="shrink-0 relative inline-flex items-center gap-1 rounded-full bg-white border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 cursor-pointer">
              <Calendar size={13} className="text-gray-400" />
              <span>{date === todayStr ? '今天' : date.slice(0, 4) === todayStr.slice(0, 4) ? date.slice(5) : date}</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || todayStr)}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="备注（可选）"
              maxLength={80}
              className="flex-1 min-w-0 rounded-full bg-white border border-gray-200 px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-teal-500"
            />
            {!editingTx && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleSaveAsTemplate()}
                title="存为模板"
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-teal-700 active:bg-teal-50 cursor-pointer"
              >
                <BookmarkPlus size={13} />
                <span>模板</span>
              </button>
            )}
          </div>
        </div>

        {/* Custom iOS-style numeric keypad */}
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="grid grid-cols-4 gap-1.5 p-2.5 pb-4 bg-gray-100 select-none shrink-0"
        >
          {['7', '8', '9'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleKey(k)}
              className="h-12.5 rounded-2xl bg-white text-xl font-semibold text-gray-900 shadow-[0_1px_0_rgba(0,0,0,0.06)] active:bg-gray-200 tabular-nums cursor-pointer"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleKey('del')}
            onDoubleClick={() => handleKey('clear')}
            aria-label="退格"
            className="h-12.5 rounded-2xl bg-gray-200/80 text-gray-700 flex items-center justify-center active:bg-gray-300 cursor-pointer"
          >
            <Delete size={20} />
          </button>

          {['4', '5', '6'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleKey(k)}
              className="h-12.5 rounded-2xl bg-white text-xl font-semibold text-gray-900 shadow-[0_1px_0_rgba(0,0,0,0.06)] active:bg-gray-200 tabular-nums cursor-pointer"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleKey('+')}
            className="h-12.5 rounded-2xl bg-gray-200/80 text-xl font-semibold text-gray-800 active:bg-gray-300 cursor-pointer"
          >
            +
          </button>

          {['1', '2', '3'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleKey(k)}
              className="h-12.5 rounded-2xl bg-white text-xl font-semibold text-gray-900 shadow-[0_1px_0_rgba(0,0,0,0.06)] active:bg-gray-200 tabular-nums cursor-pointer"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleKey('-')}
            className="h-12.5 rounded-2xl bg-gray-200/80 text-xl font-semibold text-gray-800 active:bg-gray-300 cursor-pointer"
          >
            -
          </button>

          <button
            type="button"
            onClick={() => handleKey('.')}
            className="h-12.5 rounded-2xl bg-white text-xl font-semibold text-gray-900 shadow-[0_1px_0_rgba(0,0,0,0.06)] active:bg-gray-200 cursor-pointer"
          >
            .
          </button>
          <button
            type="button"
            onClick={() => handleKey('0')}
            className="h-12.5 rounded-2xl bg-white text-xl font-semibold text-gray-900 shadow-[0_1px_0_rgba(0,0,0,0.06)] active:bg-gray-200 tabular-nums cursor-pointer"
          >
            0
          </button>
          {editingTx ? (
            <button
              type="button"
              onClick={() => handleKey('clear')}
              className="h-12.5 rounded-2xl bg-white text-sm font-medium text-gray-500 shadow-[0_1px_0_rgba(0,0,0,0.06)] active:bg-gray-200 cursor-pointer"
            >
              清零
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(true)}
              className="h-12.5 rounded-2xl bg-white text-sm font-semibold text-teal-700 shadow-[0_1px_0_rgba(0,0,0,0.06)] active:bg-gray-200 cursor-pointer"
            >
              再记
            </button>
          )}
          {hasOperator ? (
            <button
              type="button"
              onClick={handleEvaluateOnly}
              className="h-12.5 rounded-2xl bg-teal-600 text-xl font-bold text-white shadow-sm active:bg-teal-700 cursor-pointer"
            >
              =
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(false)}
              className="h-12.5 rounded-2xl hero-gradient text-base font-semibold text-white shadow-sm active:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              完成
            </button>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}
