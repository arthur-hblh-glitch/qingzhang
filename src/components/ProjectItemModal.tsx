import { Link2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLedger } from '../context/LedgerContext';
import type { ProjectBook, ProjectItem, ProjectItemStatus } from '../types/ledger';
import { formatMoney, getTodayString, parseYuanToCents } from '../utils/format';
import { COMMON_UNITS, PROJECT_TEMPLATE_PRESETS } from '../utils/projects';
import { ModalSheet } from './ModalSheet';

interface ProjectItemModalProps {
  open: boolean;
  onClose: () => void;
  project: ProjectBook;
  editing?: ProjectItem | null;
  defaultStage?: string;
}

const STATUS_OPTIONS: Array<{ key: ProjectItemStatus; label: string }> = [
  { key: 'paid', label: '已付全款' },
  { key: 'deposit', label: '已付定金' },
  { key: 'pending', label: '待付' },
];

export function ProjectItemModal({
  open,
  onClose,
  project,
  editing,
  defaultStage,
}: ProjectItemModalProps) {
  const {
    accountsWithBalance,
    categories,
    transactions,
    settings,
    saveProjectItem,
    deleteProjectItem,
    showToast,
  } = useLedger();

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories],
  );
  const preset = PROJECT_TEMPLATE_PRESETS.find((p) => p.key === project.templateKey);

  const [name, setName] = useState('');
  const [stage, setStage] = useState('');
  const [customStageMode, setCustomStageMode] = useState(false);
  const [pricingMode, setPricingMode] = useState<'total' | 'unit'>('total');
  const [totalInput, setTotalInput] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [unit, setUnit] = useState('个');
  const [unitPriceInput, setUnitPriceInput] = useState('');
  const [status, setStatus] = useState<ProjectItemStatus>('paid');
  const [paidInput, setPaidInput] = useState('');
  const [vendor, setVendor] = useState('');
  const [date, setDate] = useState(getTodayString());
  const [note, setNote] = useState('');
  const [syncToLedger, setSyncToLedger] = useState(false);
  const [syncAccountId, setSyncAccountId] = useState('');
  const [syncCategoryId, setSyncCategoryId] = useState('');

  useEffect(() => {
    if (!open) return;
    const defaultCat =
      expenseCategories.find((c) => c.id === preset?.suggestedCategoryId)?.id ??
      expenseCategories[0]?.id ??
      '';
    const defaultAcc = accountsWithBalance[0]?.id ?? '';

    if (editing) {
      setName(editing.name);
      setStage(editing.stage);
      setCustomStageMode(false);
      const hasUnitPricing =
        typeof editing.quantity === 'number' &&
        editing.quantity > 0 &&
        typeof editing.unitPriceCents === 'number' &&
        editing.unitPriceCents > 0;
      setPricingMode(hasUnitPricing ? 'unit' : 'total');
      setTotalInput((editing.amountCents / 100).toString());
      setQtyInput(editing.quantity ? String(editing.quantity) : '');
      setUnit(editing.unit || '个');
      setUnitPriceInput(editing.unitPriceCents ? (editing.unitPriceCents / 100).toString() : '');
      setStatus(editing.status);
      setPaidInput(editing.paidCents ? (editing.paidCents / 100).toString() : '');
      setVendor(editing.vendor ?? '');
      setDate(editing.date);
      setNote(editing.note);
      const linkedTx = editing.linkedTransactionId
        ? transactions.find((t) => t.id === editing.linkedTransactionId)
        : undefined;
      setSyncToLedger(Boolean(editing.linkedTransactionId && linkedTx));
      setSyncAccountId(linkedTx?.accountId ?? defaultAcc);
      setSyncCategoryId(linkedTx?.categoryId ?? defaultCat);
    } else {
      setName('');
      setStage(defaultStage && project.stages.includes(defaultStage) ? defaultStage : (project.stages[0] ?? '其他'));
      setCustomStageMode(false);
      setPricingMode('total');
      setTotalInput('');
      setQtyInput('');
      setUnit('个');
      setUnitPriceInput('');
      setStatus('paid');
      setPaidInput('');
      setVendor('');
      setDate(getTodayString());
      setNote('');
      setSyncToLedger(false);
      setSyncAccountId(defaultAcc);
      setSyncCategoryId(defaultCat);
    }
  }, [open, editing, defaultStage, project.stages, preset, expenseCategories, accountsWithBalance, transactions]);

  const computedTotalCents = useMemo(() => {
    if (pricingMode === 'unit') {
      const qty = Number.parseFloat(qtyInput);
      const up = parseYuanToCents(unitPriceInput);
      if (Number.isFinite(qty) && qty > 0 && up > 0) {
        return Math.round(qty * up);
      }
      return 0;
    }
    return Math.max(0, parseYuanToCents(totalInput));
  }, [pricingMode, qtyInput, unitPriceInput, totalInput]);

  const paidCentsForDeposit = Math.min(computedTotalCents, Math.max(0, parseYuanToCents(paidInput)));
  const remainingCentsForDeposit = Math.max(0, computedTotalCents - paidCentsForDeposit);
  const c = settings.currencySymbol;

  const handleSave = async () => {
    const trimmedName = name.trim();
    const trimmedStage = stage.trim() || '其他';
    if (!trimmedName) {
      showToast('请输入花费内容名称（如：客厅地砖）', 'error');
      return;
    }
    if (computedTotalCents <= 0) {
      showToast(pricingMode === 'unit' ? '请填写有效的数量和单价' : '请输入大于 0 的金额', 'error');
      return;
    }
    if (status === 'deposit' && paidCentsForDeposit <= 0) {
      showToast('已付定金状态请填写已付金额', 'error');
      return;
    }

    const qtyNum = Number.parseFloat(qtyInput);
    const hasQty = Number.isFinite(qtyNum) && qtyNum > 0;
    const upCents = pricingMode === 'unit' ? parseYuanToCents(unitPriceInput) : undefined;

    await saveProjectItem(
      project.id,
      {
        id: editing?.id,
        createdAt: editing?.createdAt,
        name: trimmedName,
        stage: trimmedStage,
        quantity: hasQty ? qtyNum : undefined,
        unit: hasQty ? (unit.trim() || '件') : undefined,
        unitPriceCents: pricingMode === 'unit' && upCents && upCents > 0 ? upCents : undefined,
        amountCents: computedTotalCents,
        paidCents: status === 'deposit' ? paidCentsForDeposit : undefined,
        status,
        vendor: vendor.trim() || undefined,
        date,
        note: note.trim(),
        linkedTransactionId: editing?.linkedTransactionId,
      },
      {
        enabled: syncToLedger && status !== 'pending',
        accountId: syncAccountId,
        categoryId: syncCategoryId,
      },
    );
    showToast(editing ? '已更新花费记录' : '已添加一笔花费', 'success');
    onClose();
  };

  const handleDelete = async () => {
    if (!editing) return;
    let removeLinked = false;
    if (editing.linkedTransactionId) {
      if (!window.confirm(`确定删除「${editing.name}」吗？同时会删除关联的日常账单记录。`)) return;
      removeLinked = true;
    } else if (!window.confirm(`确定删除「${editing.name}」吗？`)) {
      return;
    }
    await deleteProjectItem(project.id, editing.id, removeLinked);
    showToast('已删除该条记录');
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editing ? '编辑花费' : '添加花费'}
      maxHeightClass="max-h-[92dvh]"
      headerRight={
        <div className="flex items-center gap-1.5">
          {editing && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              aria-label="删除"
              className="w-8 h-8 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:bg-rose-100 cursor-pointer"
            >
              <Trash2 size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            className="px-3.5 py-1.5 rounded-full hero-gradient text-white text-xs font-semibold shadow-xs active:opacity-90 cursor-pointer"
          >
            保存
          </button>
        </div>
      }
      footer={
        <button
          type="button"
          onClick={() => void handleSave()}
          className="w-full py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
        >
          {editing ? '保存修改' : '保存花费'}
        </button>
      }
    >
      <div className="space-y-4">
        {/* Item name */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">项目 / 内容名称 *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：客厅 800×800 地砖、水电人工费"
            maxLength={32}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-teal-500 focus:bg-white"
          />
        </div>

        {/* Stage chips */}
        <div>
          <div className="text-xs font-medium text-gray-500 mb-1.5">所属阶段</div>
          <div className="flex flex-wrap gap-1.5">
            {project.stages.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStage(st);
                  setCustomStageMode(false);
                }}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  !customStageMode && stage === st
                    ? 'bg-gray-900 text-white'
                    : 'bg-gray-100 text-gray-600 active:bg-gray-200'
                }`}
              >
                {st}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setCustomStageMode(true);
                setStage('');
              }}
              className={`inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full text-xs font-medium border border-dashed cursor-pointer ${
                customStageMode ? 'border-teal-600 text-teal-700 bg-teal-50' : 'border-gray-300 text-gray-500'
              }`}
            >
              <Plus size={12} />
              <span>自定义</span>
            </button>
          </div>
          {customStageMode && (
            <input
              type="text"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              placeholder="输入新阶段名称（保存时自动加入分组）"
              maxLength={10}
              className="mt-2 w-full rounded-xl border border-teal-300 bg-teal-50/40 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          )}
        </div>

        {/* Pricing mode */}
        <div className="rounded-2xl bg-gray-50 p-3.5 space-y-3">
          <div className="grid grid-cols-2 bg-gray-200/75 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setPricingMode('total')}
              className={`py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                pricingMode === 'total' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              一口价（直接填总额）
            </button>
            <button
              type="button"
              onClick={() => setPricingMode('unit')}
              className={`py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                pricingMode === 'unit' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              单价 × 数量（自动算）
            </button>
          </div>

          {pricingMode === 'total' ? (
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs text-gray-500 mb-1">总金额（元）*</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={totalInput}
                  onChange={(e) => setTotalInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xl font-bold tabular-nums outline-none focus:border-teal-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder="数量（可选，如 2）"
                  className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs tabular-nums outline-none focus:border-teal-500"
                />
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="单位（个/套/项）"
                  maxLength={6}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-teal-500"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-[1fr_1fr_76px] gap-2">
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">单价（元）*</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={unitPriceInput}
                    onChange={(e) => setUnitPriceInput(e.target.value)}
                    placeholder="85"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">数量 *</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                    placeholder="120"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-1">单位</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="片"
                    maxLength={6}
                    className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {COMMON_UNITS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] cursor-pointer ${
                      unit === u ? 'bg-teal-600 text-white' : 'bg-white text-gray-500 border border-gray-200'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-gray-200/70">
                <span className="text-xs text-gray-500">自动计算总价</span>
                <span className="text-lg font-bold text-gray-900 tabular-nums">
                  {formatMoney(computedTotalCents, c)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Status */}
        <div className="space-y-2">
          <div className="grid grid-cols-3 bg-gray-100 p-1 rounded-xl">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatus(opt.key)}
                className={`py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  status === opt.key ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {status === 'deposit' && (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50/80 border border-amber-200/60 px-3 py-2">
              <span className="text-xs text-amber-800 shrink-0">已付定金</span>
              <input
                type="number"
                inputMode="decimal"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                placeholder="输入已付元"
                className="flex-1 min-w-0 bg-white rounded-lg border border-amber-200 px-2.5 py-1 text-sm font-semibold tabular-nums outline-none"
              />
              <span className="text-[11px] text-amber-700 shrink-0 tabular-nums">
                尾款 {formatMoney(remainingCentsForDeposit, c)}
              </span>
            </div>
          )}
        </div>

        {/* Vendor, Date, Note */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-gray-500 mb-1">商家 / 品牌（可选）</label>
            <input
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="如：东鹏瓷砖"
              maxLength={20}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">日期</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value || getTodayString())}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-gray-500 mb-1">备注（可选）</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="如：含 5% 损耗、送货上门"
            maxLength={80}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white"
          />
        </div>

        {/* Optional sync to main ledger */}
        <div className="rounded-2xl border border-gray-200 p-3 space-y-2.5">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <div className="flex items-center gap-2 min-w-0">
              <Link2 size={15} className="text-teal-600 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-gray-800">同步计入日常账单</div>
                <div className="text-[11px] text-gray-400">
                  {status === 'pending'
                    ? '待付状态暂不扣款，改为已付/定金后可同步'
                    : '默认关闭以免影响日常月度预算；开启后会扣减对应账户余额'}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              disabled={status === 'pending'}
              checked={syncToLedger && status !== 'pending'}
              onChange={(e) => setSyncToLedger(e.target.checked)}
              className="accent-teal-600 w-4.5 h-4.5 shrink-0 disabled:opacity-40"
            />
          </label>
          {syncToLedger && status !== 'pending' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <select
                value={syncAccountId}
                onChange={(e) => setSyncAccountId(e.target.value)}
                aria-label="扣款账户"
                className="rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs"
              >
                {accountsWithBalance.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select
                value={syncCategoryId}
                onChange={(e) => setSyncCategoryId(e.target.value)}
                aria-label="归属分类"
                className="rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs"
              >
                {expenseCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}
