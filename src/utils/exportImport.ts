import type {
  Account,
  Category,
  LedgerData,
  LedgerSnapshot,
  Transaction,
  TransactionType,
} from '../types/ledger';
import { DEFAULT_BUDGET, DEFAULT_SETTINGS } from '../data/defaults';
import { createId, formatMoneyPlain, parseYuanToCents } from './format';

export function createSnapshot(data: LedgerData): LedgerSnapshot {
  return {
    version: 1,
    appName: '轻账',
    exportedAt: Date.now(),
    categories: data.categories,
    accounts: data.accounts,
    transactions: data.transactions,
    templates: data.templates,
    recurringRules: data.recurringRules,
    projects: data.projects,
    budget: data.budget,
    settings: data.settings,
  };
}

export function serializeSnapshot(data: LedgerData): string {
  return JSON.stringify(createSnapshot(data), null, 2);
}

export function parseSnapshotJson(raw: string): LedgerSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('JSON 文件格式无效，请检查是否损坏。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件内容格式不正确。');
  }
  const obj = parsed as Partial<LedgerSnapshot>;
  if (!Array.isArray(obj.categories) || !Array.isArray(obj.accounts) || !Array.isArray(obj.transactions)) {
    throw new Error('备份文件缺少必要的分类、账户或账单数据。');
  }

  return {
    version: 1,
    appName: '轻账',
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    categories: obj.categories,
    accounts: obj.accounts,
    transactions: obj.transactions,
    templates: Array.isArray(obj.templates) ? obj.templates : [],
    recurringRules: Array.isArray(obj.recurringRules) ? obj.recurringRules : [],
    projects: Array.isArray(obj.projects) ? obj.projects : [],
    budget: {
      ...DEFAULT_BUDGET,
      ...(obj.budget ?? {}),
      categoryBudgets: { ...(obj.budget?.categoryBudgets ?? {}) },
      monthlyOverrides: { ...(obj.budget?.monthlyOverrides ?? {}) },
    },
    settings: {
      ...DEFAULT_SETTINGS,
      ...(obj.settings ?? {}),
      cloudSync: {
        ...DEFAULT_SETTINGS.cloudSync,
        ...(obj.settings?.cloudSync ?? {}),
      },
    },
  };
}

const TYPE_LABEL: Record<TransactionType, string> = {
  expense: '支出',
  income: '收入',
  transfer: '转账',
};

const LABEL_TO_TYPE: Record<string, TransactionType> = {
  支出: 'expense',
  expense: 'expense',
  收入: 'income',
  income: 'income',
  转账: 'transfer',
  transfer: 'transfer',
};

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportTransactionsToCsv(
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[],
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

  const header = ['日期', '时间', '类型', '分类', '金额(元)', '账户', '转入账户', '备注'];
  const sorted = [...transactions].sort((a, b) => {
    const d = b.date.localeCompare(a.date);
    return d !== 0 ? d : b.time.localeCompare(a.time);
  });

  const rows = sorted.map((tx) => {
    const cells = [
      tx.date,
      tx.time,
      TYPE_LABEL[tx.type],
      tx.type === 'transfer' ? '转账' : (catMap.get(tx.categoryId ?? '') ?? '未分类'),
      formatMoneyPlain(tx.amountCents),
      accMap.get(tx.accountId) ?? '未知账户',
      tx.toAccountId ? (accMap.get(tx.toAccountId) ?? '') : '',
      tx.note ?? '',
    ];
    return cells.map(escapeCsvCell).join(',');
  });

  // Prepend UTF-8 BOM so Excel and Apple Numbers display Chinese characters cleanly.
  return `\uFEFF${[header.join(','), ...rows].join('\r\n')}`;
}

/**
 * Decodes an uploaded CSV file buffer. Tries strict UTF-8 first, then falls back to
 * GB18030/GBK (standard for Alipay official Chinese CSV exports).
 */
export function decodeCsvBuffer(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(buffer);
    } catch {
      return new TextDecoder('utf-8').decode(buffer);
    }
  }
}

export function parseCsvRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

export type CsvSource = 'generic' | 'wechat' | 'alipay';

export interface CsvImportResult {
  source: CsvSource;
  transactions: Transaction[];
  newCategories: Category[];
  newAccounts: Account[];
  skipped: number;
  duplicates: number;
}

function normalizeDateTime(rawDate: string, rawTime = ''): { date: string; time: string } | null {
  const normalized = rawDate.replace(/\//g, '-').trim();
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/.exec(normalized);
  if (!match) return null;
  const date = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  if (match[4] && match[5]) {
    return { date, time: `${match[4].padStart(2, '0')}:${match[5]}` };
  }
  const timeMatch = /^(\d{1,2}):(\d{2})/.exec(rawTime.trim());
  const time = timeMatch ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}` : '12:00';
  return { date, time };
}

function txSignature(tx: Pick<Transaction, 'date' | 'time' | 'type' | 'amountCents' | 'note'>): string {
  return `${tx.date}|${tx.time}|${tx.type}|${tx.amountCents}|${tx.note.slice(0, 24)}`;
}

const EXPENSE_KEYWORD_MAP: Array<[string, RegExp]> = [
  ['饮品零食', /咖啡|星巴克|瑞幸|库迪|喜茶|奈雪|霸王茶姬|蜜雪|茶百道|奶茶|饮品|烘焙|面包|甜品|零食/i],
  ['餐饮', /美团|饿了么|肯德基|麦当劳|餐厅|饭店|小吃|面馆|火锅|烧烤|食堂|外卖|快餐|餐饮/i],
  ['买菜水果', /叮咚|盒马|朴朴|山姆|买菜|菜场|生鲜|水果|超市|永辉|沃尔玛|大润发/i],
  ['交通', /地铁|公交|滴滴|高德打车|打车|出行|铁路|12306|停车|加油|中石化|中石油|充电|单车|哈啰/i],
  ['居住水电', /电费|水费|燃气|物业|房租|宽带|暖气|家政|维修|家居/i],
  ['通讯数码', /移动|联通|电信|话费|流量|apple|icloud|数码|电子|京东数码/i],
  ['医疗健康', /医院|药房|药店|诊所|体检|医保|门诊|挂号/i],
  ['娱乐', /电影|猫眼|淘票票|游戏|steam|网易云|qq音乐|腾讯视频|爱奇艺|bilibili|会员|演出|门票/i],
  ['旅行', /酒店|民宿|机票|携程|去哪儿|飞猪|同程|景区/i],
  ['学习办公', /书店|得到|课程|教育|培训|文具|打印|软件|chatgpt|openai/i],
  ['社交人情', /红包|转账|礼物|鲜花|赞赏/i],
  ['购物', /淘宝|天猫|拼多多|京东|唯品会|抖音|小红书|服饰|鞋|日用|百货/i],
];

const INCOME_KEYWORD_MAP: Array<[string, RegExp]> = [
  ['工资', /工资|薪资|代发|薪酬/i],
  ['奖金', /奖金|绩效|年终/i],
  ['理财收益', /余额宝|理财|基金|收益|利息|分红/i],
  ['报销退款', /退款|报销|返现|退货/i],
  ['红包礼金', /红包|收款|礼金/i],
];

function guessCategoryName(type: 'expense' | 'income', rawCategory: string, text: string): string {
  const cleaned = rawCategory.trim();
  const combined = `${cleaned} ${text}`;
  const rules = type === 'expense' ? EXPENSE_KEYWORD_MAP : INCOME_KEYWORD_MAP;
  for (const [name, regex] of rules) {
    if (regex.test(combined)) return name;
  }
  if (cleaned && cleaned !== '/' && cleaned !== '商户消费' && cleaned !== '其他') {
    return cleaned.slice(0, 8);
  }
  return type === 'expense' ? '其他' : '其他收入';
}

function resolvePaymentAccount(
  rawMethod: string,
  source: CsvSource,
  existingAccounts: Account[],
): string {
  const m = rawMethod.trim();
  if (/花呗|信用/i.test(m)) {
    return existingAccounts.find((a) => a.type === 'credit')?.name ?? '信用卡';
  }
  if (/银行|储蓄|招商|工商|建设|农业|中国银行|交通银行|邮储/i.test(m)) {
    return existingAccounts.find((a) => a.type === 'bank')?.name ?? '银行卡';
  }
  if (/零钱|微信/i.test(m) || source === 'wechat') {
    return existingAccounts.find((a) => a.type === 'wechat')?.name ?? '微信零钱';
  }
  if (/余额|支付宝/i.test(m) || source === 'alipay') {
    return existingAccounts.find((a) => a.type === 'alipay')?.name ?? '支付宝';
  }
  return m || existingAccounts[0]?.name || '默认账户';
}

export function importTransactionsFromCsv(
  csvText: string,
  existingCategories: Category[],
  existingAccounts: Account[],
  existingTransactions: Transaction[] = [],
): CsvImportResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV 文件为空或缺少数据行。');
  }

  // Detect WeChat or Alipay header row inside the first 40 lines
  let source: CsvSource = 'generic';
  let headerIdx = 0;

  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const joined = rows[i].join(',');
    if (joined.includes('交易时间') && joined.includes('收/支') && joined.includes('支付方式')) {
      source = 'wechat';
      headerIdx = i;
      break;
    }
    if (
      joined.includes('交易时间') &&
      joined.includes('收/支') &&
      (joined.includes('交易分类') || joined.includes('收/付款方式'))
    ) {
      source = 'alipay';
      headerIdx = i;
      break;
    }
    if (joined.includes('交易时间') && (joined.includes('金额') || joined.includes('商品名称'))) {
      source = joined.includes('微信') ? 'wechat' : 'alipay';
      headerIdx = i;
      break;
    }
  }

  const header = rows[headerIdx].map((h) => h.trim().toLowerCase());
  const findCol = (candidates: string[], fallback = -1) => {
    const idx = header.findIndex((h) => candidates.some((c) => h.includes(c.toLowerCase())));
    return idx >= 0 ? idx : fallback;
  };

  const catByKey = new Map<string, Category>(
    existingCategories.map((c) => [`${c.type}:${c.name}`, c]),
  );
  const accByName = new Map<string, Account>(
    existingAccounts.map((a) => [a.name, a]),
  );
  const seenSignatures = new Set<string>(existingTransactions.map(txSignature));

  const newCategories: Category[] = [];
  const newAccounts: Account[] = [];
  const transactions: Transaction[] = [];
  let skipped = 0;
  let duplicates = 0;

  const ensureAccount = (nameRaw: string): Account => {
    const name = nameRaw.trim() || existingAccounts[0]?.name || '默认账户';
    const found = accByName.get(name);
    if (found) return found;
    const created: Account = {
      id: createId('acc'),
      name,
      type: 'other',
      initialBalanceCents: 0,
      icon: 'wallet',
      color: '#64748B',
      includeInTotal: true,
      sortOrder: existingAccounts.length + newAccounts.length + 1,
    };
    accByName.set(name, created);
    newAccounts.push(created);
    return created;
  };

  const ensureCategory = (type: 'expense' | 'income', nameRaw: string): Category => {
    const name = nameRaw.trim() || (type === 'expense' ? '其他' : '其他收入');
    const key = `${type}:${name}`;
    const found = catByKey.get(key);
    if (found) return found;
    const created: Category = {
      id: createId('cat'),
      name,
      type,
      icon: type === 'expense' ? 'tag' : 'coins',
      color: type === 'expense' ? '#0EA5E9' : '#10B981',
      sortOrder: existingCategories.length + newCategories.length + 1,
    };
    catByKey.set(key, created);
    newCategories.push(created);
    return created;
  };

  const now = Date.now();

  if (source === 'wechat' || source === 'alipay') {
    const colTime = findCol(['交易时间'], 0);
    const colCat = findCol(['交易分类', '交易类型'], 1);
    const colPeer = findCol(['交易对方'], 2);
    const colItem = findCol(['商品说明', '商品名称', '商品'], 3);
    const colDir = findCol(['收/支'], 4);
    const colAmount = findCol(['金额'], 5);
    const colMethod = findCol(['支付方式', '收/付款方式'], 6);
    const colStatus = findCol(['当前状态', '交易状态'], 7);
    const colNote = findCol(['备注'], -1);

    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const dt = normalizeDateTime(r[colTime] ?? '');
      if (!dt) {
        skipped++;
        continue;
      }
      const dir = (r[colDir] ?? '').trim();
      const type: TransactionType | null =
        dir === '支出' ? 'expense' : dir === '收入' ? 'income' : null;
      if (!type) {
        skipped++;
        continue;
      }
      const status = (colStatus >= 0 ? (r[colStatus] ?? '') : '').trim();
      if (/交易关闭|已全额退款|失败|已撤销/.test(status)) {
        skipped++;
        continue;
      }

      const amountCents = Math.abs(parseYuanToCents(r[colAmount] ?? ''));
      if (amountCents <= 0) {
        skipped++;
        continue;
      }

      const rawCat = colCat >= 0 ? (r[colCat] ?? '') : '';
      const peer = colPeer >= 0 ? (r[colPeer] ?? '').replace(/^\/$/, '') : '';
      const item = colItem >= 0 ? (r[colItem] ?? '').replace(/^\/$/, '') : '';
      const extraNote = colNote >= 0 ? (r[colNote] ?? '').replace(/^\/$/, '') : '';
      const noteParts = [peer, item && item !== peer ? item : '', extraNote].filter(Boolean);
      const note = noteParts.join(' · ').slice(0, 80);

      const catName = guessCategoryName(type, rawCat, note);
      const category = ensureCategory(type, catName);
      const accName = resolvePaymentAccount(colMethod >= 0 ? (r[colMethod] ?? '') : '', source, [
        ...existingAccounts,
        ...newAccounts,
      ]);
      const account = ensureAccount(accName);

      const candidate: Transaction = {
        id: createId('tx'),
        type,
        amountCents,
        categoryId: category.id,
        accountId: account.id,
        date: dt.date,
        time: dt.time,
        note,
        createdAt: now + i,
        updatedAt: now + i,
      };
      const sig = txSignature(candidate);
      if (seenSignatures.has(sig)) {
        duplicates++;
        continue;
      }
      seenSignatures.add(sig);
      transactions.push(candidate);
    }

    return { source, transactions, newCategories, newAccounts, skipped, duplicates };
  }

  // Generic / 轻账 CSV
  const colDate = findCol(['日期', 'date'], 0);
  const colTime = findCol(['时间', 'time'], 1);
  const colType = findCol(['类型', '收支', 'type'], 2);
  const colCat = findCol(['分类', '类别', 'category'], 3);
  const colAmount = findCol(['金额', 'amount'], 4);
  const colAccount = findCol(['账户', 'account'], 5);
  const colToAccount = findCol(['转入账户', '目标账户', 'toaccount'], 6);
  const colNote = findCol(['备注', '说明', 'note'], 7);

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const dt = normalizeDateTime(r[colDate] ?? '', r[colTime] ?? '');
    const typeKey = (r[colType] ?? '').trim().toLowerCase();
    const type = LABEL_TO_TYPE[typeKey] ?? LABEL_TO_TYPE[r[colType] ?? ''];
    const amountCents = Math.abs(parseYuanToCents(r[colAmount] ?? ''));

    if (!dt || !type || amountCents <= 0) {
      skipped++;
      continue;
    }

    const account = ensureAccount(r[colAccount] ?? '');
    const note = (r[colNote] ?? '').trim();

    let candidate: Transaction;
    if (type === 'transfer') {
      const toAcc = ensureAccount(r[colToAccount] ?? '');
      if (toAcc.id === account.id) {
        skipped++;
        continue;
      }
      candidate = {
        id: createId('tx'),
        type: 'transfer',
        amountCents,
        accountId: account.id,
        toAccountId: toAcc.id,
        date: dt.date,
        time: dt.time,
        note,
        createdAt: now + i,
        updatedAt: now + i,
      };
    } else {
      const category = ensureCategory(type, r[colCat] ?? '');
      candidate = {
        id: createId('tx'),
        type,
        amountCents,
        categoryId: category.id,
        accountId: account.id,
        date: dt.date,
        time: dt.time,
        note,
        createdAt: now + i,
        updatedAt: now + i,
      };
    }

    const sig = txSignature(candidate);
    if (seenSignatures.has(sig)) {
      duplicates++;
      continue;
    }
    seenSignatures.add(sig);
    transactions.push(candidate);
  }

  return { source, transactions, newCategories, newAccounts, skipped, duplicates };
}

export function triggerFileDownload(
  content: string | Blob,
  filename: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
