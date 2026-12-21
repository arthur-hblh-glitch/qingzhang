import { Bookmark, Plus, Repeat, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLedger } from '../context/LedgerContext';
import type { RecurringFrequency, TransactionType } from '../types/ledger';
import { formatMoney, parseYuanToCents } from '../utils/format';
import { IconBadge } from '../utils/icons';
import { computeInitialNextRunDate } from '../utils/recurring';
import { ModalSheet } from './ModalSheet';

interface RecurringModalProps {
  open: boolean;
  onClose: () => void;
}

const WEEK_OPTIONS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function RecurringModal({ open, onClose }: RecurringModalProps) {
  const {
    recurringRules,
    templates,
    categories,
    accountsWithBalance,
    categoryMap,
    settings,
    saveRecurringRule,
    deleteRecurringRule,
    toggleRecurringRule,
    deleteTemplate,
    showToast,
  } = useLedger();

  const [tab, setTab] = useState<'recurring' | 'templates'>('recurring');
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('cat-home');
  const [accountId, setAccountId] = useState(accountsWithBalance[0]?.id ?? 'acc-bank');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [note, setNote] = useState('');

  const visibleCats = useMemo(
    () => categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [categories, type],
  );

  const startCreate = () => {
    setName('');
    setType('expense');
    setAmountInput('');
    setCategoryId(categories.find((c) => c.type === 'expense')?.id ?? '');
    setAccountId(accountsWithBalance[0]?.id ?? '');
    setFrequency('monthly');
    setDayOfMonth(1);
    setDayOfWeek(1);
    setNote('');
    setCreating(true);
  };

  const handleSaveRule = async () => {
    const trimmed = name.trim();
    const amountCents = parseYuanToCents(amountInput);
    if (!trimmed) {
      showToast('请输入规则名称（如：房租、工资）', 'error');
      return;
    }
    if (amountCents <= 0) {
      showToast('请输入大于 0 的金额', 'error');
      return;
    }
    const nextRunDate = computeInitialNextRunDate(frequency, dayOfMonth, dayOfWeek);
    await saveRecurringRule({
      name: trimmed,
      type,
      amountCents,
      categoryId: type === 'transfer' ? undefined : (categoryId || visibleCats[0]?.id),
      accountId: accountId || accountsWithBalance[0]?.id || '',
      frequency,
      dayOfMonth: frequency === 'monthly' ? dayOfMonth : undefined,
      dayOfWeek: frequency === 'weekly' ? dayOfWeek : undefined,
      nextRunDate,
      enabled: true,
      note: note.trim(),
    });
    showToast(`已创建，将于 ${nextRunDate} 自动入账`, 'success');
    setCreating(false);
  };

  const c = settings.currencySymbol;

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        setCreating(false);
        onClose();
      }}
      title={creating ? '新增周期账单' : '周期账单与模板'}
      headerRight={
        creating ? (
          <button
            type="button"
            onClick={() => void handleSaveRule()}
            className="px-3.5 py-1.5 rounded-full hero-gradient text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            保存
          </button>
        ) : null
      }
      footer={
        creating ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="py-3 rounded-xl bg-gray-100 text-gray-700 text-sm font-semibold cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleSaveRule()}
              className="py-3 rounded-xl hero-gradient text-white text-sm font-semibold cursor-pointer"
            >
              保存规则
            </button>
          </div>
        ) : tab === 'recurring' ? (
          <button
            type="button"
            onClick={startCreate}
            className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl hero-gradient text-white text-sm font-semibold cursor-pointer"
          >
            <Plus size={16} />
            <span>新增周期账单</span>
          </button>
        ) : undefined
      }
    >
      {creating ? (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 bg-gray-100 p-1 rounded-xl">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  const first = categories.find((cat) => cat.type === t);
                  if (first) setCategoryId(first.id);
                }}
                className={`py-1.5 text-sm font-semibold rounded-lg cursor-pointer ${
                  type === t ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                }`}
              >
                {t === 'expense' ? '定期支出' : '定期收入'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">名称</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：房租 / 工资 / iCloud"
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">金额（元）</label>
              <input
                type="number"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-teal-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">分类</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
              >
                {visibleCats.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">账户</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
              >
                {accountsWithBalance.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">重复周期</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
              >
                <option value="monthly">每月一次</option>
                <option value="weekly">每周一次</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">
                {frequency === 'monthly' ? '每月几号（1-28）' : '每周几'}
              </label>
              {frequency === 'monthly' ? (
                <select
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(Number(e.target.value))}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
                >
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d} 日
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
                >
                  {WEEK_OPTIONS.map((w, idx) => (
                    <option key={w} value={idx}>
                      {w}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">备注（可选）</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：月度固定扣款"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 bg-gray-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('recurring')}
              className={`flex items-center justify-center gap-1 py-1.5 text-sm font-semibold rounded-lg cursor-pointer ${
                tab === 'recurring' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              <Repeat size={14} />
              <span>周期账单 ({recurringRules.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('templates')}
              className={`flex items-center justify-center gap-1 py-1.5 text-sm font-semibold rounded-lg cursor-pointer ${
                tab === 'templates' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              <Bookmark size={14} />
              <span>快捷模板 ({templates.length})</span>
            </button>
          </div>

          {tab === 'recurring' ? (
            <>
              <p className="text-xs text-gray-400">
                到期的规则会在你打开「轻账」时自动补记，适合房租、工资、会员订阅等固定收支。
              </p>
              {recurringRules.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400">暂无周期账单规则</div>
              ) : (
                <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
                  {recurringRules.map((rule) => {
                    const cat = categoryMap.get(rule.categoryId ?? '');
                    return (
                      <div key={rule.id} className="flex items-center gap-3 py-2.5">
                        <IconBadge icon={cat?.icon ?? 'repeat'} color={cat?.color ?? '#0D9488'} size="sm" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gray-900 truncate">{rule.name}</div>
                          <div className="text-[11px] text-gray-400 tabular-nums">
                            {rule.frequency === 'monthly'
                              ? `每月 ${rule.dayOfMonth} 日`
                              : `每${WEEK_OPTIONS[rule.dayOfWeek ?? 1]}`}{' '}
                            · 下次 {rule.nextRunDate}
                          </div>
                        </div>
                        <span
                          className={`text-sm font-semibold tabular-nums ${
                            rule.type === 'income' ? 'text-emerald-600' : 'text-gray-900'
                          }`}
                        >
                          {rule.type === 'income' ? '+' : '-'}
                          {formatMoney(rule.amountCents, c, false, settings.hideAmounts)}
                        </span>
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={() => void toggleRecurringRule(rule.id)}
                          aria-label="启用规则"
                          className="accent-teal-600 w-4 h-4 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => void deleteRecurringRule(rule.id)}
                          aria-label="删除规则"
                          className="p-1 text-gray-400 active:text-rose-500 cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-xs text-gray-400">
                在「记一笔」弹窗中点击「存模板」，即可将常用开销（如早餐、地铁、咖啡）保存为一键模板。
              </p>
              {templates.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400">暂无快捷模板</div>
              ) : (
                <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
                  {templates.map((tpl) => {
                    const cat = categoryMap.get(tpl.categoryId ?? '');
                    return (
                      <div key={tpl.id} className="flex items-center gap-3 py-2.5">
                        <IconBadge icon={cat?.icon ?? 'bookmark'} color={cat?.color ?? '#0D9488'} size="sm" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gray-900 truncate">{tpl.name}</div>
                          {tpl.note && <div className="text-[11px] text-gray-400 truncate">{tpl.note}</div>}
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-gray-900">
                          {formatMoney(tpl.amountCents, c, false, settings.hideAmounts)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteTemplate(tpl.id)}
                          aria-label="删除模板"
                          className="p-1 text-gray-400 active:text-rose-500 cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </ModalSheet>
  );
}
