import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ModalSheet } from '../components/ModalSheet';
import { useLedger } from '../context/LedgerContext';
import { ACCOUNT_TYPE_LABELS, COLOR_PALETTE } from '../data/defaults';
import type { Account, AccountType } from '../types/ledger';
import {
  computeBudgetProgress,
  computeCategoryStats,
  computeMonthlySummary,
  computeNetWorth,
  filterTransactionsByMonth,
  type AccountWithBalance,
} from '../utils/calculations';
import { budgetPercent, formatMoney, formatMonthLabel, parseYuanToCents } from '../utils/format';
import { ACCOUNT_ICON_KEYS, IconBadge } from '../utils/icons';

interface AssetsPageProps {
  month: string;
  onQuickTransfer: (fromAccountId?: string) => void;
  budgetModalOpen: boolean;
  onBudgetModalChange: (open: boolean) => void;
}

export function AssetsPage({
  month,
  onQuickTransfer,
  budgetModalOpen,
  onBudgetModalChange,
}: AssetsPageProps) {
  const {
    accountsWithBalance,
    transactions,
    categories,
    budget,
    settings,
    toggleHideAmounts,
    saveAccount,
    deleteAccount,
    updateBudget,
    showToast,
  } = useLedger();

  const [editingAcc, setEditingAcc] = useState<AccountWithBalance | null>(null);
  const [accModalOpen, setAccModalOpen] = useState(false);

  // Account form fields
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accBalanceInput, setAccBalanceInput] = useState('0');
  const [accIcon, setAccIcon] = useState('landmark');
  const [accColor, setAccColor] = useState('#0F766E');
  const [accInclude, setAccInclude] = useState(true);

  // Budget form fields
  const [monthlyInput, setMonthlyInput] = useState('');
  const [thresholdInput, setThresholdInput] = useState(80);
  const [catBudgetInputs, setCatBudgetInputs] = useState<Record<string, string>>({});
  const [catBudgetOpen, setCatBudgetOpen] = useState(false);

  const c = settings.currencySymbol;
  const hidden = settings.hideAmounts;
  const unchecked = accountsWithBalance.find(a =>
    a.includeInTotal && a.type !== 'credit' && a.initialBalanceCents === 0 && a.balanceCents < 0);
  const netWorth = useMemo(() => computeNetWorth(accountsWithBalance), [accountsWithBalance]);
  const monthTxs = useMemo(() => filterTransactionsByMonth(transactions, month), [transactions, month]);
  const summary = useMemo(() => computeMonthlySummary(monthTxs), [monthTxs]);
  const budgetProgress = useMemo(
    () => computeBudgetProgress(budget, month, summary.expenseCents),
    [budget, month, summary.expenseCents],
  );
  const expenseCategories = useMemo(
    () => categories.filter((cat) => cat.type === 'expense'),
    [categories],
  );
  const expenseStats = useMemo(
    () => computeCategoryStats(monthTxs, categories, 'expense'),
    [monthTxs, categories],
  );
  const spentByCat = useMemo(
    () => new Map(expenseStats.map((s) => [s.categoryId, s.amountCents])),
    [expenseStats],
  );

  useEffect(() => {
    if (!budgetModalOpen) return;
    setMonthlyInput(budget.monthlyBudgetCents > 0 ? (budget.monthlyBudgetCents / 100).toString() : '');
    setThresholdInput(Math.round(budget.alertThreshold * 100));
    const map: Record<string, string> = {};
    for (const [k, v] of Object.entries(budget.categoryBudgets)) {
      if (v > 0) map[k] = (v / 100).toString();
    }
    setCatBudgetInputs(map);
    setCatBudgetOpen(Object.keys(map).length > 0);
  }, [budgetModalOpen, budget]);

  const openBudgetEditor = () => {
    onBudgetModalChange(true);
  };

  // Sync budget form when opened externally (e.g. from LedgerPage hero bar)
  const handleSaveBudget = async () => {
    const monthlyBudgetCents = Math.max(0, parseYuanToCents(monthlyInput));
    const categoryBudgets: Record<string, number> = {};
    for (const [k, v] of Object.entries(catBudgetInputs)) {
      const cents = parseYuanToCents(v);
      if (cents > 0) categoryBudgets[k] = cents;
    }
    await updateBudget({
      ...budget,
      monthlyBudgetCents,
      alertThreshold: Math.min(0.99, Math.max(0.5, thresholdInput / 100)),
      categoryBudgets,
    });
    showToast('预算设置已保存', 'success');
    onBudgetModalChange(false);
  };

  const openCreateAccount = () => {
    setEditingAcc(null);
    setAccName('');
    setAccType('bank');
    setAccBalanceInput('0');
    setAccIcon('landmark');
    setAccColor('#0F766E');
    setAccInclude(true);
    setAccModalOpen(true);
  };

  const openEditAccount = (acc: AccountWithBalance) => {
    setEditingAcc(acc);
    setAccName(acc.name);
    setAccType(acc.type);
    // Show current balance so user can directly adjust to match reality!
    setAccBalanceInput((acc.balanceCents / 100).toString());
    setAccIcon(acc.icon);
    setAccColor(acc.color);
    setAccInclude(acc.includeInTotal);
    setAccModalOpen(true);
  };

  const handleSaveAccount = async () => {
    const trimmed = accName.trim();
    if (!trimmed) {
      showToast('请输入账户名称', 'error');
      return;
    }
    const desiredBalanceCents = parseYuanToCents(accBalanceInput);
    // When editing, shift initialBalanceCents so the resulting live balance matches what user entered.
    const initialBalanceCents = editingAcc
      ? editingAcc.initialBalanceCents + (desiredBalanceCents - editingAcc.balanceCents)
      : desiredBalanceCents;

    const payload: Omit<Account, 'id'> & { id?: string } = {
      id: editingAcc?.id,
      name: trimmed,
      type: accType,
      initialBalanceCents,
      icon: accIcon,
      color: accColor,
      includeInTotal: accInclude,
      sortOrder: editingAcc?.sortOrder ?? accountsWithBalance.length + 1,
    };
    await saveAccount(payload);
    showToast(editingAcc ? '账户已更新' : '已添加新账户', 'success');
    setAccModalOpen(false);
  };

  const handleDeleteAccount = async () => {
    if (!editingAcc) return;
    if (!window.confirm(`确定删除账户「${editingAcc.name}」吗？`)) return;
    const ok = await deleteAccount(editingAcc.id);
    if (ok) {
      showToast('账户已删除');
      setAccModalOpen(false);
    }
  };

  const activeCategoryBudgets = expenseCategories.filter(
    (cat) => (budget.categoryBudgets[cat.id] ?? 0) > 0,
  );

  return (
    <div className="pb-24 pt-safe">
      <div className="px-4 pt-1 pb-2 flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">资产与预算</h1>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void toggleHideAmounts()}
            aria-label={hidden ? '显示金额' : '隐藏金额'}
            className="w-8 h-8 rounded-full bg-white text-gray-600 border border-black/5 shadow-xs flex items-center justify-center active:bg-gray-100 cursor-pointer"
          >
            {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <button
            type="button"
            onClick={() => onQuickTransfer()}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-teal-700 text-xs font-semibold border border-black/5 shadow-xs active:bg-gray-100 cursor-pointer"
        >
          <ArrowLeftRight size={14} />
            <span>转账</span>
          </button>
        </div>
      </div>

      <div className="px-4 pt-2 space-y-4">
        {/* Net worth card */}
        <div className="hero-gradient rounded-[24px] p-5 text-white shadow-md shadow-teal-900/10">
          <div className="text-xs text-white/80">净资产（计入总资产的账户）</div>
          <div className="text-3xl font-bold tabular-nums mt-1">
            {formatMoney(netWorth.netWorthCents, c, false, hidden)}
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4 pt-3 border-t border-white/15 text-xs">
            <div>
              <span className="text-white/75">总资产</span>
              <div className="text-sm font-semibold tabular-nums mt-0.5">
                {formatMoney(netWorth.totalAssetsCents, c, false, hidden)}
              </div>
            </div>
            <div>
              <span className="text-white/75">{unchecked ? '负余额合计' : '总负债'}</span>
              <div className="text-sm font-semibold tabular-nums mt-0.5">
                {formatMoney(netWorth.totalLiabilitiesCents, c, false, hidden)}
              </div>
            </div>
          </div>
        </div>

        {unchecked && !hidden && (
          <button type="button" onClick={() => openEditAccount(unchecked)}
            className="ios-card w-full p-4 text-left text-xs leading-relaxed text-gray-600">
            <strong className="block text-sm text-teal-700">核对「{unchecked.name}」余额 ›</strong>
            这个账户从零开始记账，负余额可能来自未填写的期初余额。点此校准当前余额。
          </button>
        )}

        {/* Monthly budget card */}
        <div className="ios-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <Target size={17} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-900">
                  {formatMonthLabel(month)}预算
                </h2>
                <p className="text-[11px] text-gray-400">
                  预警阈值 {Math.round(budget.alertThreshold * 100)}%
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openBudgetEditor}
              className="text-xs font-semibold text-teal-700 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>设置</span>
              <ChevronRight size={14} />
            </button>
          </div>

          {budgetProgress.status === 'unset' ? (
            <button
              type="button"
              onClick={openBudgetEditor}
              className="w-full mt-3 py-5 rounded-2xl border border-dashed border-gray-200 text-xs text-gray-500 active:bg-gray-50 cursor-pointer"
            >
              暂未设置月度预算，点击设置以开启超支提醒
            </button>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-xs text-gray-400">
                    {budgetProgress.status === 'over' ? '已超支' : '剩余可用'}
                  </span>
                  <div
                    className={`text-2xl font-bold tabular-nums mt-0.5 ${
                      budgetProgress.status === 'over'
                        ? 'text-rose-600'
                        : budgetProgress.status === 'warning'
                          ? 'text-amber-600'
                          : 'text-gray-900'
                    }`}
                  >
                    {formatMoney(Math.abs(budgetProgress.remainingCents), c, false, hidden)}
                  </div>
                </div>
                <div className="text-right text-xs text-gray-500 tabular-nums space-y-0.5">
                  <div>总预算 {formatMoney(budgetProgress.budgetCents, c, false, hidden)}</div>
                  <div>已支出 {formatMoney(budgetProgress.spentCents, c, false, hidden)}</div>
                </div>
              </div>

              <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    budgetProgress.status === 'over'
                      ? 'bg-rose-500'
                      : budgetProgress.status === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-teal-600'
                  }`}
                  style={{ width: `${Math.min(100, budgetProgress.ratio * 100)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-gray-500">
                <span className="tabular-nums">已用 {budgetPercent(budgetProgress.ratio)}</span>
                {budgetProgress.daysLeft > 0 && budgetProgress.remainingCents > 0 ? (
                  <span className="tabular-nums">
                    剩 {budgetProgress.daysLeft} 天，日均可用{' '}
                    {formatMoney(budgetProgress.dailyAllowanceCents, c, false, hidden)}
                  </span>
                ) : budgetProgress.status === 'over' ? (
                  <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                    <AlertTriangle size={12} />
                    已超出本月预算
                  </span>
                ) : null}
              </div>

              {/* Per-category budgets */}
              {activeCategoryBudgets.length > 0 && (
                <div className="pt-3 border-t border-gray-100 space-y-2.5">
                  <div className="text-xs font-medium text-gray-500">分类预算</div>
                  {activeCategoryBudgets.map((cat) => {
                    const cap = budget.categoryBudgets[cat.id];
                    const spent = spentByCat.get(cat.id) ?? 0;
                    const ratio = spent / cap;
                    return (
                      <div key={cat.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-gray-700">{cat.name}</span>
                          <span
                            className={`tabular-nums ${ratio > 1 ? 'text-rose-600 font-semibold' : 'text-gray-500'}`}
                          >
                            {formatMoney(spent, c)} / {formatMoney(cap, c)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, ratio * 100)}%`,
                              backgroundColor: ratio > 1 ? '#EF4444' : cat.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Accounts list */}
        <div className="ios-card overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-900">
              我的账户（{accountsWithBalance.length}）
            </h2>
            <button
              type="button"
              onClick={openCreateAccount}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 cursor-pointer"
            >
              <Plus size={15} />
              <span>添加账户</span>
            </button>
          </div>
          <div className="divide-y divide-gray-100">
            {accountsWithBalance.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => openEditAccount(acc)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-gray-50 transition-colors cursor-pointer"
              >
                <IconBadge icon={acc.icon} color={acc.color} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[15px] font-medium text-gray-900 truncate">
                      {acc.name}
                    </span>
                    {!acc.includeInTotal && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-400">
                        不计入总资产
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-400">{ACCOUNT_TYPE_LABELS[acc.type]}</span>
                </div>
                <div
                  className={`text-[15px] font-semibold tabular-nums ${
                    acc.balanceCents < 0 ? 'text-rose-600' : 'text-gray-900'
                  }`}
                >
                  {formatMoney(acc.balanceCents, c, false, hidden)}
                </div>
                <ChevronRight size={15} className="text-gray-300 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Budget settings modal */}
      <ModalSheet
        open={budgetModalOpen}
        onClose={() => onBudgetModalChange(false)}
        title="月度预算"
        headerRight={
          <button
            type="button"
            onClick={() => void handleSaveBudget()}
            className="px-3.5 py-1.5 rounded-full hero-gradient text-white text-xs font-semibold shadow-xs active:opacity-90 cursor-pointer"
          >
            保存
          </button>
        }
        footer={
          <button
            type="button"
            onClick={() => void handleSaveBudget()}
            className="w-full py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
          >
            保存预算
          </button>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">
              每月总预算（元，留空或填 0 关闭）
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-gray-400">
                {c}
              </span>
              <input
                type="number"
                inputMode="decimal"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                placeholder="4000"
                className="w-full rounded-2xl border border-gray-200 bg-gray-50 pl-9 pr-3.5 py-3 text-xl font-bold tabular-nums outline-none focus:border-teal-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-gray-50 p-3.5">
            <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
              <span>超支预警线</span>
              <span className="font-semibold text-gray-900 tabular-nums">{thresholdInput}%</span>
            </div>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(Number(e.target.value))}
              className="w-full accent-teal-600"
            />
          </div>

          <button
            type="button"
            onClick={() => setCatBudgetOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gray-50 text-xs font-medium text-gray-600 active:bg-gray-100 cursor-pointer"
          >
            <span>
              分类预算（可选）
              {Object.values(catBudgetInputs).some((v) => parseYuanToCents(v) > 0) && (
                <span className="text-teal-600 ml-1">· 已设</span>
              )}
            </span>
            {catBudgetOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {catBudgetOpen && (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {expenseCategories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <IconBadge icon={cat.icon} color={cat.color} size="sm" />
                    <span className="text-sm text-gray-800 truncate">{cat.name}</span>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={catBudgetInputs[cat.id] ?? ''}
                    onChange={(e) =>
                      setCatBudgetInputs((prev) => ({ ...prev, [cat.id]: e.target.value }))
                    }
                    placeholder="不限"
                    className="w-28 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-right tabular-nums outline-none focus:border-teal-500 focus:bg-white"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </ModalSheet>

      {/* Account create/edit modal */}
      <ModalSheet
        open={accModalOpen}
        onClose={() => setAccModalOpen(false)}
        title={editingAcc ? '编辑账户' : '添加账户'}
        headerRight={
          <div className="flex items-center gap-1.5">
            {editingAcc && (
              <button
                type="button"
                onClick={() => void handleDeleteAccount()}
                aria-label="删除账户"
                className="w-8 h-8 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:bg-rose-100 cursor-pointer"
              >
                <Trash2 size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSaveAccount()}
              className="px-3.5 py-1.5 rounded-full hero-gradient text-white text-xs font-semibold shadow-xs active:opacity-90 cursor-pointer"
            >
              保存
            </button>
          </div>
        }
        footer={
          <button
            type="button"
            onClick={() => void handleSaveAccount()}
            className="w-full py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
          >
            保存账户
          </button>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <IconBadge icon={accIcon} color={accColor} size="lg" solid />
            <input
              type="text"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="账户名称（如：招商银行）"
              maxLength={14}
              className="flex-1 rounded-2xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1.5">
              {editingAcc ? '当前余额（元，可直接校准）' : '初始余额（元，负债填负数）'}
            </label>
            <input
              type="number"
              inputMode="decimal"
              value={accBalanceInput}
              onChange={(e) => setAccBalanceInput(e.target.value)}
              className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-lg font-bold tabular-nums outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>

          <div>
            <div className="text-xs text-gray-500 mb-1.5">账户类型</div>
            <div className="grid grid-cols-3 gap-1.5">
              {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAccType(k as AccountType)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    accType === k
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-gray-50 text-gray-600 border-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs text-gray-500 mb-2">颜色与图标</div>
            <div className="flex flex-wrap gap-2 mb-3">
              {COLOR_PALETTE.slice(0, 12).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setAccColor(col)}
                  className={`w-7 h-7 rounded-full cursor-pointer ${
                    accColor === col ? 'ring-2 ring-offset-2 ring-gray-800 scale-110' : ''
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {ACCOUNT_ICON_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAccIcon(key)}
                  className={`rounded-xl p-0.5 cursor-pointer ${
                    accIcon === key ? 'ring-2 ring-teal-600' : ''
                  }`}
                >
                  <IconBadge icon={key} color={accColor} size="sm" solid={accIcon === key} />
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between py-1 text-sm text-gray-700 cursor-pointer">
            <span>计入总资产</span>
            <input
              type="checkbox"
              checked={accInclude}
              onChange={(e) => setAccInclude(e.target.checked)}
              className="accent-teal-600 w-4.5 h-4.5"
            />
          </label>
        </div>
      </ModalSheet>
    </div>
  );
}
