import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCOUNTS, DEFAULT_BUDGET, DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '../../data/defaults';
import type { RecurringRule, Transaction } from '../../types/ledger';
import {
  computeAccountBalances,
  computeBudgetProgress,
  computeCategoryStats,
  computeMonthlySummary,
  computeNetWorth,
} from '../calculations';
import {
  exportTransactionsToCsv,
  importTransactionsFromCsv,
  parseSnapshotJson,
  serializeSnapshot,
} from '../exportImport';
import { evaluateKeypadExpression, formatMoney } from '../format';
import { getDbNameForSession, hashPassword } from '../../storage/auth';
import {
  buildProjectShareText,
  computeProjectSummary,
  createSampleRenovationProject,
  exportProjectToCsv,
  formatQuantitySpec,
  isSampleProject,
} from '../projects';
import {
  buildProjectShareUrl,
  buildSharedProjectPayload,
  decodeSharedProject,
  encodeSharedProject,
  extractSharedProjectFromHash,
} from '../projectShare';
import { processDueRecurringRules } from '../recurring';
import {
  buildSharedPayload,
  buildShareUrl,
  decodeSharePayload,
  encodeSharePayload,
  extractQuickAddFromHash,
  extractShareFromHash,
} from '../share';

const sampleTxs: Transaction[] = [
  {
    id: 't1',
    type: 'income',
    amountCents: 1000000, // ¥10,000
    categoryId: 'cat-salary',
    accountId: 'acc-bank',
    date: '2026-12-01',
    time: '09:00',
    note: '工资',
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 't2',
    type: 'transfer',
    amountCents: 200000, // ¥2,000 bank -> wechat
    accountId: 'acc-bank',
    toAccountId: 'acc-wechat',
    date: '2026-12-02',
    time: '10:00',
    note: '转入零钱',
    createdAt: 2,
    updatedAt: 2,
  },
  {
    id: 't3',
    type: 'expense',
    amountCents: 3550, // ¥35.50
    categoryId: 'cat-food',
    accountId: 'acc-wechat',
    date: '2026-12-03',
    time: '12:30',
    note: '午餐, 加蛋',
    createdAt: 3,
    updatedAt: 3,
  },
  {
    id: 't4',
    type: 'expense',
    amountCents: 50000, // ¥500 on credit card
    categoryId: 'cat-shopping',
    accountId: 'acc-credit',
    date: '2026-12-04',
    time: '20:00',
    note: '耳机',
    createdAt: 4,
    updatedAt: 4,
  },
];

describe('format & keypad expression', () => {
  it('evaluates + and - cleanly in cents without floating point drift', () => {
    expect(evaluateKeypadExpression('0.1+0.2')).toBe(30);
    expect(evaluateKeypadExpression('18.5+6-2.25')).toBe(2225);
    expect(evaluateKeypadExpression('')).toBeNull();
    expect(evaluateKeypadExpression('12..3')).toBeNull();
  });

  it('formats money correctly', () => {
    expect(formatMoney(123456)).toBe('¥1,234.56');
    expect(formatMoney(-500)).toBe('-¥5.00');
    expect(formatMoney(500, '¥', true)).toBe('+¥5.00');
    expect(formatMoney(123456, '¥', false, true)).toBe('****');
  });
});

describe('calculations', () => {
  it('computes account balances and net worth including transfers and credit debt', () => {
    const balances = computeAccountBalances(DEFAULT_ACCOUNTS, sampleTxs);
    const byId = new Map(balances.map((a) => [a.id, a.balanceCents]));

    expect(byId.get('acc-bank')).toBe(800000);
    expect(byId.get('acc-wechat')).toBe(196450);
    expect(byId.get('acc-credit')).toBe(-50000);

    const nw = computeNetWorth(balances);
    expect(nw.totalAssetsCents).toBe(996450);
    expect(nw.totalLiabilitiesCents).toBe(50000);
    expect(nw.netWorthCents).toBe(946450);
  });

  it('excludes transfers from monthly expense/income summary', () => {
    const summary = computeMonthlySummary(sampleTxs);
    expect(summary.incomeCents).toBe(1000000);
    expect(summary.expenseCents).toBe(53550);
    expect(summary.balanceCents).toBe(946450);
  });

  it('computes category stats sorted by amount', () => {
    const stats = computeCategoryStats(sampleTxs, DEFAULT_CATEGORIES, 'expense');
    expect(stats.map((s) => s.categoryId)).toEqual(['cat-shopping', 'cat-food']);
    expect(stats[0].amountCents).toBe(50000);
  });

  it('computes budget progress status accurately', () => {
    const now = new Date(2026, 11, 22); // Dec 22 -> 10 days left in Dec
    const ok = computeBudgetProgress(DEFAULT_BUDGET, '2026-12', 100000, now);
    expect(ok.status).toBe('ok');
    expect(ok.daysLeft).toBe(10);
    expect(ok.dailyAllowanceCents).toBe(30000);

    const warn = computeBudgetProgress(DEFAULT_BUDGET, '2026-12', 320000, now);
    expect(warn.status).toBe('warning');

    const over = computeBudgetProgress(DEFAULT_BUDGET, '2026-12', 450000, now);
    expect(over.status).toBe('over');
    expect(over.remainingCents).toBe(-50000);
  });
});

describe('JSON and CSV import/export', () => {
  it('round-trips JSON snapshots cleanly', () => {
    const json = serializeSnapshot({
      categories: DEFAULT_CATEGORIES,
      accounts: DEFAULT_ACCOUNTS,
      transactions: sampleTxs,
      templates: [],
      recurringRules: [],
      projects: [],
      budget: DEFAULT_BUDGET,
      settings: DEFAULT_SETTINGS,
    });
    const parsed = parseSnapshotJson(json);
    expect(parsed.transactions).toHaveLength(4);
    expect(parsed.accounts).toHaveLength(DEFAULT_ACCOUNTS.length);
  });

  it('round-trips CSV with commas in notes and transfers', () => {
    const csv = exportTransactionsToCsv(sampleTxs, DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const imported = importTransactionsFromCsv(csv, DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS);
    expect(imported.skipped).toBe(0);
    expect(imported.transactions).toHaveLength(4);
    expect(imported.newCategories).toHaveLength(0);
    expect(imported.newAccounts).toHaveLength(0);
    const lunch = imported.transactions.find((t) => t.amountCents === 3550);
    expect(lunch?.note).toBe('午餐, 加蛋');
  });

  it('imports WeChat Pay CSV with preamble, smart category matching, and dedupe', () => {
    const wechatCsv = [
      '微信支付账单明细,,,,,,,,',
      '微信昵称：[测试],,,,,,,,',
      '----------------------微信支付账单明细列表--------------------,,,,,,,,',
      '交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,备注',
      '2026-12-10 08:30:00,商户消费,瑞幸咖啡,生椰拿铁,支出,¥18.00,零钱,支付成功,/',
      '2026-12-10 09:00:00,转账,零钱通,/,/,¥100.00,零钱,支付成功,/',
      '2026-12-10 12:00:00,商户消费,美团外卖,午餐,支出,¥32.50,招商银行信用卡,支付成功,/',
      '2026-12-10 15:00:00,商户消费,某店,取消,支出,¥50.00,零钱,已全额退款,/',
    ].join('\n');

    const first = importTransactionsFromCsv(wechatCsv, DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS, []);
    expect(first.source).toBe('wechat');
    expect(first.transactions).toHaveLength(2);
    expect(first.skipped).toBe(2);
    expect(first.transactions[0].categoryId).toBe('cat-coffee');
    expect(first.transactions[0].accountId).toBe('acc-wechat');
    expect(first.transactions[1].categoryId).toBe('cat-food');
    expect(first.transactions[1].accountId).toBe('acc-credit');

    // Re-importing should deduplicate cleanly
    const second = importTransactionsFromCsv(
      wechatCsv,
      DEFAULT_CATEGORIES,
      DEFAULT_ACCOUNTS,
      first.transactions,
    );
    expect(second.transactions).toHaveLength(0);
    expect(second.duplicates).toBe(2);
  });

  it('imports Alipay CSV and maps Huabei to credit account', () => {
    const alipayCsv = [
      '支付宝交易明细查询,,,,,,,,',
      '起始时间：2026-12-01,,,,,,,,',
      '交易时间,交易分类,交易对方,对方账号,商品说明,收/支,金额,收/付款方式,交易状态,备注',
      '2026-12-11 08:15:00,交通出行,深圳地铁,/,乘车码,支出,5.00,花呗,交易成功,',
      '2026-12-11 10:00:00,投资理财,余额宝,/,收益发放,收入,3.21,余额宝,交易成功,',
      '2026-12-11 11:00:00,日用百货,某商户,/,未付款,支出,99.00,余额,交易关闭,',
    ].join('\n');

    const res = importTransactionsFromCsv(alipayCsv, DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS, []);
    expect(res.source).toBe('alipay');
    expect(res.transactions).toHaveLength(2);
    expect(res.transactions[0].categoryId).toBe('cat-transport');
    expect(res.transactions[0].accountId).toBe('acc-credit');
    expect(res.transactions[1].type).toBe('income');
    expect(res.transactions[1].categoryId).toBe('cat-invest');
  });
});

describe('recurring rules & iOS shortcut hash', () => {
  it('generates due recurring transactions and advances nextRunDate', () => {
    const rules: RecurringRule[] = [
      {
        id: 'r1',
        name: '房租',
        type: 'expense',
        amountCents: 250000,
        categoryId: 'cat-home',
        accountId: 'acc-bank',
        frequency: 'monthly',
        dayOfMonth: 5,
        nextRunDate: '2026-11-05',
        enabled: true,
        note: '月租',
      },
    ];
    const res = processDueRecurringRules(rules, '2026-12-18');
    expect(res.changed).toBe(true);
    expect(res.generated).toHaveLength(2);
    expect(res.generated.map((t) => t.date)).toEqual(['2026-11-05', '2026-12-05']);
    expect(res.updatedRules[0].nextRunDate).toBe('2027-01-05');
  });

  it('parses iOS Shortcuts #add quick-add hash', () => {
    const prefill = extractQuickAddFromHash('#add?type=expense&amount=18&cat=%E9%A5%AE%E5%93%81&note=%E5%92%96%E5%95%A1');
    expect(prefill).toEqual({
      type: 'expense',
      amount: '18',
      categoryName: '饮品',
      accountName: undefined,
      note: '咖啡',
    });
    expect(extractQuickAddFromHash('#other')).toBeNull();
  });
});

describe('project books (renovation & special budgets)', () => {
  it('computes totals, paid, deposit pending, and stage breakdown accurately', () => {
    const proj = createSampleRenovationProject();
    const summary = computeProjectSummary(proj);
    // 931000 (paid) + 1020000 (paid) + 2800000 (deposit, paid 800000) + 276000 (pending)
    expect(summary.totalCents).toBe(5027000);
    expect(summary.paidCents).toBe(2751000);
    expect(summary.pendingCents).toBe(2276000);
    expect(summary.itemCount).toBe(4);
    expect(summary.remainingBudgetCents).toBe(15000000 - 5027000);

    const tile = proj.items.find((i) => i.name.includes('地砖'))!;
    expect(formatQuantitySpec(tile)).toBe('120片 × ¥85.00');

    const csv = exportProjectToCsv(proj);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('120');
    expect(csv).toContain('东鹏瓷砖');

    const text = buildProjectShareText(proj);
    expect(text).toContain('新房装修（示例）');
    expect(text).toContain('120片 × ¥85.00');
    expect(isSampleProject(proj)).toBe(true);
  });

  it('encodes/decodes shared project link with privacy flags', () => {
    const proj = createSampleRenovationProject();
    const payload = buildSharedProjectPayload(proj, {
      currency: '¥',
      includeDetails: true,
      hideVendor: true,
      hideNotes: true,
      hidePending: true,
    });
    // 1 pending item (乳胶漆 276000) excluded
    expect(payload.items).toHaveLength(3);
    expect(payload.totalCents).toBe(5027000 - 276000);
    expect(payload.items.every((i) => i.vendor === undefined && i.note === '')).toBe(true);

    const encoded = encodeSharedProject(payload);
    const decoded = decodeSharedProject(encoded);
    expect(decoded?.name).toBe('新房装修（示例）');
    expect(decoded?.items).toHaveLength(3);

    const url = buildProjectShareUrl(payload, 'https://example.com/qingzhang/');
    const hash = url.slice(url.indexOf('#'));
    const fromHash = extractSharedProjectFromHash(hash);
    expect(fromHash?.paidCents).toBe(2751000);
  });
});

describe('local auth helpers', () => {
  it('isolates DB names per user and preserves legacy DB for guest', () => {
    expect(getDbNameForSession({ mode: 'guest', displayName: '游客' })).toBe('qingzhang-ledger-db');
    expect(
      getDbNameForSession({ mode: 'user', userId: 'usr-abc', username: 'alice', displayName: 'Alice' }),
    ).toBe('qingzhang-ledger-user-usr-abc');
  });

  it('hashes passwords deterministically with salt', async () => {
    const h1 = await hashPassword('pass1234', 'salt-a');
    const h2 = await hashPassword('pass1234', 'salt-a');
    const h3 = await hashPassword('pass1234', 'salt-b');
    const h4 = await hashPassword('wrong', 'salt-a');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).not.toBe(h4);
    expect(h1).toHaveLength(64);
  });
});

describe('share payload encode/decode', () => {
  it('encodes and decodes read-only share links while respecting privacy flags', () => {
    const payload = buildSharedPayload(sampleTxs, DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS, {
      month: '2026-12',
      currency: '¥',
      budgetCents: 400000,
      includeDetails: true,
      hideAccountNames: true,
      hideNotes: true,
      includeTransfers: false,
    });

    expect(payload.transactions).toHaveLength(3); // transfer excluded
    expect(payload.transactions.every((t) => t.accountName === undefined)).toBe(true);
    expect(payload.transactions.every((t) => t.note === '')).toBe(true);

    const encoded = encodeSharePayload(payload);
    const decoded = decodeSharePayload(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.expenseCents).toBe(53550);
    expect(decoded?.transactions).toHaveLength(3);

    const url = buildShareUrl(payload, 'https://example.com/qingzhang/');
    const hash = url.slice(url.indexOf('#'));
    const fromHash = extractShareFromHash(hash);
    expect(fromHash?.title).toBe('2026年12月账单');
  });
});
