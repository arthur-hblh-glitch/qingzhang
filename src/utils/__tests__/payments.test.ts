import { describe, it, expect } from 'vitest';
import { DEFAULT_ACCOUNTS, DEFAULT_BUDGET, DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '../../data/defaults';
import type { ProjectItem, Transaction } from '../../types/ledger';
import { computeAccountBalances, computeMonthlySummary, filterTransactionsByMonth } from '../calculations';
import { parseSnapshotJson, serializeSnapshot } from '../exportImport';
import { findLinkedItem, linkedIds, readPayments, reconcilePayments } from '../payments';
import { createSampleRenovationProject, getItemPendingCents } from '../projects';
import { buildSharedPayload, decodeSharePayload, encodeSharePayload } from '../share';

const old: ProjectItem = {
  id: 'lamp', name: '灯具', stage: '设计', amountCents: 10000, status: 'deposit', paidCents: 2000,
  date: '2026-11-18', createdAt: 1, updatedAt: 2, note: '', linkedTransactionId: 'nov',
};
const deposit: Transaction = {
  id: 'nov', type: 'expense', accountId: 'acc-wechat', categoryId: 'cat-home', amountCents: 2000,
  date: old.date, time: '14:00', note: '原备注', createdAt: 1, updatedAt: 1,
};
const book = { ...createSampleRenovationProject(), items: [old] };
const first = readPayments(old, [deposit])[0];
const last = { id: 'final', date: '2026-12-21', accountId: 'acc-alipay', categoryId: 'cat-home', amountCents: 8000 };
const finish = () => reconcilePayments(book, old, [first, last], [deposit]);

describe('专项付款和日常收支', () => {
  it('兼容旧单笔关联，按日常更正后的金额载入，不在读取时写回', () => {
    const changed = { ...deposit, amountCents: 3000 };
    const entries = readPayments(old, [changed]);
    const result = reconcilePayments(book, { ...old, note: '只改备注' }, entries, [changed]);
    expect(getItemPendingCents(result.item)).toBe(7000);
    expect(result.upserts[0]).toMatchObject({ id: 'nov', amountCents: 3000, time: '14:00', createdAt: 1 });
    expect(old.paidCents).toBe(2000);
  });

  it('付尾款保留原定金，分月分账户扣款', () => {
    const { item, upserts, deletes } = finish();
    expect(deletes).toEqual([]);
    expect(upserts).toHaveLength(1);
    expect(item.status).toBe('paid');
    expect(getItemPendingCents(item)).toBe(0);
    const txs = [deposit, ...upserts];
    const spent = (m: string) => computeMonthlySummary(filterTransactionsByMonth(txs, m)).expenseCents;
    expect([spent('2026-11'), spent('2026-12')]).toEqual([2000, 8000]);
    const balances = computeAccountBalances(DEFAULT_ACCOUNTS, txs);
    expect(balances.find(a => a.id === 'acc-wechat')?.balanceCents).toBe(-2000);
    expect(balances.find(a => a.id === 'acc-alipay')?.balanceCents).toBe(-8000);
  });

  it('同一付款再次保存不重复扣款，两笔日常流水均能定位到原专项', () => {
    const { item, upserts } = finish();
    const project = { ...book, items: [item] };
    const txs = [deposit, ...upserts];
    for (const tx of txs) expect(findLinkedItem([project], tx.id)?.item.id).toBe(old.id);
    const result = reconcilePayments(project, item, readPayments(item, txs), txs);
    expect(result.upserts).toEqual([]);
    expect(result.deletes).toEqual([]);
  });

  it('取消一笔同步只移除对应流水，保留专项已付金额', () => {
    const { item, upserts } = finish();
    const txs = [deposit, ...upserts];
    const rows = readPayments(item, txs);
    rows[1].accountId = undefined;
    const result = reconcilePayments({ ...book, items: [item] }, item, rows, txs);
    expect(result.deletes).toEqual([upserts[0].id]);
    expect(linkedIds(result.item)).toEqual(['nov']);
    expect(result.item.paidCents).toBe(10000);
  });

  it('移除全部付款后恢复待付状态', () => {
    const { item, deletes } = reconcilePayments(book, old, [], [deposit]);
    expect(deletes).toEqual(['nov']);
    expect(item.status).toBe('pending');
    expect(getItemPendingCents(item)).toBe(10000);
  });

  it('拦截重复关联、超付、负数与空日期', () => {
    for (const rows of [[first, first], [first, last, { ...last, id: 'extra' }],
      [{ ...first, amountCents: -1 }], [{ ...first, date: '' }]]) {
      expect(() => reconcilePayments(book, old, rows, [deposit])).toThrow();
    }
  });

  it('备份恢复后保留分笔关联与金额隐藏偏好', () => {
    const { item, upserts } = finish();
    const restored = parseSnapshotJson(serializeSnapshot({
      categories: DEFAULT_CATEGORIES, accounts: DEFAULT_ACCOUNTS, transactions: [deposit, ...upserts],
      projects: [{ ...book, items: [item] }], recurringRules: [], templates: [], budget: DEFAULT_BUDGET,
      settings: { ...DEFAULT_SETTINGS, hideAmounts: true },
    }));
    expect(readPayments(restored.projects[0].items[0], restored.transactions).map(p => p.amountCents)).toEqual([2000, 8000]);
    expect(restored.settings.hideAmounts).toBe(true);
  });
});

describe('筛选分享', () => {
  it('仅有转账时关闭转账选项生成空结果，开启后不带账户或备注', () => {
    const transfer: Transaction = { ...deposit, type: 'transfer', toAccountId: 'acc-alipay', categoryId: undefined };
    const shared = (includeTransfers: boolean) => buildSharedPayload([transfer], DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS, {
      month: '2026-11', currency: '¥', budgetCents: 0, includeDetails: true,
      hideAccountNames: true, hideNotes: true, includeTransfers,
    });
    expect(shared(false).transactions).toHaveLength(0);
    const payload = decodeSharePayload(encodeSharePayload(shared(true)));
    expect(payload?.transactions).toHaveLength(1);
    expect(payload?.expenseCents).toBe(0);
    expect(JSON.stringify(payload)).not.toMatch(/原备注|微信零钱|支付宝/);
  });
});
