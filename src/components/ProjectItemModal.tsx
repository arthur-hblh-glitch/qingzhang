import { ChevronDown, ChevronUp, Link2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLedger } from '../context/LedgerContext';
import type { ProjectBook, ProjectItem, ProjectItemStatus } from '../types/ledger';
import { createId, formatMoney, getTodayString, parseYuanToCents } from '../utils/format';
import { COMMON_UNITS, PROJECT_TEMPLATE_PRESETS } from '../utils/projects';
import { linkedIds, readPayments, type PaymentInput } from '../utils/payments';
import { PaymentEditor, type PaymentRow } from './PaymentEditor';
import { ModalSheet } from './ModalSheet';

interface ProjectItemModalProps {
  open: boolean;
  onClose: () => void;
  project: ProjectBook;
  editing?: ProjectItem | null;
  defaultStage?: string;
  focusTx?: string;
}

const STATUS_OPTIONS: Array<{ key: ProjectItemStatus; label: string }> = [
  { key: 'paid', label: '已付' },
  { key: 'deposit', label: '定金' },
  { key: 'pending', label: '待付' },
];

export function ProjectItemModal({
  open,
  onClose,
  project,
  editing,
  defaultStage,
  focusTx,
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
  const [moreOpen, setMoreOpen] = useState(false);

  const [rows, setRows] = useState<PaymentRow[]>([]);
  const saving = useRef(false);
  const initKeyRef = useRef<string | null>(null);
  const hasPayments = Boolean(editing && (editing.status !== 'pending' || linkedIds(editing).length));
  const legacyConflict = editing && !editing.payments && editing.linkedTransactionId &&
    transactions.some(tx => tx.id === editing.linkedTransactionId &&
      (tx.amountCents !== (editing.status === 'paid' ? editing.amountCents : editing.paidCents) || tx.date !== editing.date));

  useEffect(() => {
    if (!open) {
      initKeyRef.current = null;
      return;
    }
    const key = `${project.id}:${editing?.id ?? 'new'}:${focusTx ?? ''}:${defaultStage ?? ''}`;
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;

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
      setRows(readPayments(editing, transactions).map(p => ({ ...p, amount: String(p.amountCents / 100) })));
      setSyncToLedger(false);
      setSyncAccountId(defaultAcc);
      setSyncCategoryId(defaultCat);
      setMoreOpen(Boolean(editing.vendor || editing.note));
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
      setMoreOpen(false);
    }
  }, [open, project.id, editing, focusTx, defaultStage, project.stages, preset, expenseCategories, accountsWithBalance, transactions]);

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

  const paidCentsForDeposit = parseYuanToCents(paidInput);
  const remainingCentsForDeposit = Math.max(0, computedTotalCents - paidCentsForDeposit);
  const c = settings.currencySymbol;

  const handleSave = async () => {
    const trimmedName = name.trim();
    const trimmedStage = stage.trim() || '其他';
    if (!trimmedName) {
      showToast('请输入项目内容（如：客厅地砖）', 'error');
      return;
    }
    if (computedTotalCents <= 0) {
      showToast(pricingMode === 'unit' ? '请填写有效的单价和数量' : '请输入大于 0 的金额', 'error');
      return;
    }
    if (!hasPayments && status === 'deposit' && (paidCentsForDeposit <= 0 || paidCentsForDeposit > computedTotalCents)) {
      showToast('定金需大于零且不超过总价', 'error');
      return;
    }

    const qtyNum = Number.parseFloat(qtyInput);
    const hasQty = Number.isFinite(qtyNum) && qtyNum > 0;
    const upCents = pricingMode === 'unit' ? parseYuanToCents(unitPriceInput) : undefined;

    if (saving.current) return;
    const payments: PaymentInput[] = hasPayments
      ? rows.map(row => ({ ...row, amountCents: parseYuanToCents(row.amount) }))
      : status === 'pending' ? [] : [{
          id: createId('payment'), date,
          amountCents: status === 'paid' ? computedTotalCents : paidCentsForDeposit,
          accountId: syncToLedger ? syncAccountId : undefined, categoryId: syncCategoryId,
        }];
    const removed = editing && linkedIds(editing).filter(id =>
      !payments.some(p => p.linkedTransactionId === id && p.accountId));
    if (removed?.length && !window.confirm(`保存后将同时移除 ${removed.length} 笔关联的日常支出，继续吗？`)) return;
    if (legacyConflict && !window.confirm('原日常流水与专项记录不一致。请核对下方付款记录，确认按当前金额和日期保存吗？')) return;
    saving.current = true;
    try {
      await saveProjectItem(project.id, {
        id: editing?.id, createdAt: editing?.createdAt,
        name: trimmedName, stage: trimmedStage,
        quantity: hasQty ? qtyNum : undefined,
        unit: hasQty ? (unit.trim() || '件') : undefined,
        unitPriceCents: pricingMode === 'unit' && upCents && upCents > 0 ? upCents : undefined,
        amountCents: computedTotalCents, status,
        vendor: vendor.trim() || undefined,
        date: payments[0]?.date ?? date, note: note.trim(),
      }, payments);
    } catch (error) {
      showToast(error instanceof Error && error.name === 'Error' ? error.message : '保存失败，请重试', 'error');
      return;
    } finally {
      saving.current = false;
    }
    showToast(editing ? '已更新' : '已添加', 'success');
    onClose();
  };

  const handleDelete = async () => {
    if (!editing) return;
    let removeLinked = false;
    if (linkedIds(editing).length) {
      if (!window.confirm(`确定删除「${editing.name}」及全部关联的日常账单吗？`)) return;
      removeLinked = true;
    } else if (!window.confirm(`确定删除「${editing.name}」吗？`)) {
      return;
    }
    await deleteProjectItem(project.id, editing.id, removeLinked);
    showToast('已删除');
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={focusTx ? '编辑关联付款' : editing ? '编辑花费' : '添加花费'}
      maxHeightClass="max-h-[90dvh]"
      headerRight={
        <div className="flex items-center gap-1.5">
          {editing && !focusTx && (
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
      <div className="space-y-3.5">
        {/* 1. Name */}
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="花费名称（如：客厅地砖、水电人工）"
          maxLength={32}
          className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-[15px] font-medium outline-none focus:border-teal-500 focus:bg-white"
        />

        {/* 2. Amount (Lump-sum vs Unit x Qty) */}
        <div className="rounded-2xl bg-gray-50 p-3.5 space-y-3">
          <div className="grid grid-cols-2 bg-gray-200/70 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setPricingMode('total')}
              className={`py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                pricingMode === 'total' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              {hasPayments ? '项目总价' : '一口价'}
            </button>
            <button
              type="button"
              onClick={() => setPricingMode('unit')}
              className={`py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                pricingMode === 'unit' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              单价 × 数量
            </button>
          </div>

          {pricingMode === 'total' ? (
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-gray-400">
                {c}
              </span>
              <input
                type="number"
                inputMode="decimal"
                aria-label="项目总价"
                value={totalInput}
                onChange={(e) => setTotalInput(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3.5 py-2.5 text-2xl font-bold tabular-nums outline-none focus:border-teal-500"
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-[1fr_1fr_72px] gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  value={unitPriceInput}
                  onChange={(e) => setUnitPriceInput(e.target.value)}
                  placeholder="单价(元)"
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-teal-500"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder="数量"
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-teal-500"
                />
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="单位"
                  maxLength={6}
                  className="w-full rounded-xl border border-gray-200 bg-white px-2.5 py-2.5 text-sm text-center outline-none focus:border-teal-500"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {COMMON_UNITS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`shrink-0 px-2.5 py-1 rounded-lg text-xs cursor-pointer ${
                      unit === u ? 'bg-teal-600 text-white font-semibold' : 'bg-white text-gray-500 border border-gray-200'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-gray-200/70">
                <span className="text-xs text-gray-500">合计</span>
                <span className="text-xl font-bold text-gray-900 tabular-nums">
                  {formatMoney(computedTotalCents, c)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 3. Stage (single clean scrollable row) */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {project.stages.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStage(st);
                  setCustomStageMode(false);
                }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  !customStageMode && stage === st
                    ? 'bg-gray-900 text-white'
                    : 'bg-gray-100 text-gray-600'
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
              className={`shrink-0 inline-flex items-center gap-0.5 px-3 py-1.5 rounded-full text-xs font-medium border border-dashed cursor-pointer ${
                customStageMode ? 'border-teal-600 text-teal-700 bg-teal-50' : 'border-gray-300 text-gray-500'
              }`}
            >
              <Plus size={12} />
              <span>新阶段</span>
            </button>
          </div>
          {customStageMode && (
            <input
              type="text"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              placeholder="输入新阶段名"
              maxLength={10}
              className="w-full rounded-xl border border-teal-300 bg-teal-50/40 px-3 py-2 text-xs outline-none"
            />
          )}
        </div>

        {hasPayments ? (
          <>
            {legacyConflict && <p className="text-xs text-amber-800">原账单与专项不一致，已带入日常流水，请核对后保存。</p>}
            <PaymentEditor rows={rows} onChange={setRows} total={computedTotalCents}
              categoryId={syncCategoryId} focusTx={focusTx} />
          </>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-3 bg-gray-100 p-1 rounded-xl">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatus(opt.key)}
                  className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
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
                  placeholder="输入元"
                  className="flex-1 min-w-0 bg-white rounded-lg border border-amber-200 px-2.5 py-1 text-sm font-semibold tabular-nums outline-none"
                />
                <span className="text-xs text-amber-700 shrink-0 tabular-nums">
                  余 {formatMoney(remainingCentsForDeposit, c)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Progressive disclosure: More options */}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gray-50 text-xs font-medium text-gray-500 active:bg-gray-100 cursor-pointer"
        >
          <span>
            {hasPayments ? '更多选项（商家 · 备注）' : '更多选项（商家 · 日期 · 备注 · 同步账单）'}
            {(vendor || note || syncToLedger) && <span className="text-teal-600 ml-1">· 已设</span>}
          </span>
          {moreOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        {moreOpen && (
          <div className="space-y-3 pt-0.5">
            {pricingMode === 'total' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder="数量（可选）"
                  className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs tabular-nums outline-none focus:bg-white focus:border-teal-500"
                />
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="单位（个/套/项）"
                  maxLength={6}
                  className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:bg-white focus:border-teal-500"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="商家 / 品牌"
                maxLength={20}
                className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white"
              />
              {!hasPayments && <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || getTodayString())}
                className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white"
              />}
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="备注说明"
              maxLength={80}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white"
            />

            {!hasPayments && <div className="rounded-2xl border border-gray-200 p-3 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div className="flex items-center gap-2 min-w-0">
                  <Link2 size={15} className="text-teal-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-800">同步计入日常账单</div>
                    <div className="text-[11px] text-gray-400">
                      {status === 'pending' ? '待付暂不扣款' : '开启后同步扣减所选账户余额'}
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
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {accountsWithBalance.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSyncAccountId(a.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer ${
                          syncAccountId === a.id
                            ? 'bg-gray-900 text-white'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {a.name}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {expenseCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSyncCategoryId(cat.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer ${
                          syncCategoryId === cat.id
                            ? 'bg-teal-700 text-white'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
