import type { Account, AppSettings, BudgetSettings, Category, Transaction } from '../types/ledger';

export const DEFAULT_EXPENSE_CATEGORIES: Category[] = [
  { id: 'cat-food', name: '餐饮', type: 'expense', icon: 'utensils', color: '#F97316', sortOrder: 1, isDefault: true },
  { id: 'cat-coffee', name: '饮品零食', type: 'expense', icon: 'coffee', color: '#D97706', sortOrder: 2, isDefault: true },
  { id: 'cat-transport', name: '交通', type: 'expense', icon: 'car', color: '#3B82F6', sortOrder: 3, isDefault: true },
  { id: 'cat-shopping', name: '购物', type: 'expense', icon: 'shopping-bag', color: '#EC4899', sortOrder: 4, isDefault: true },
  { id: 'cat-daily', name: '日用', type: 'expense', icon: 'package', color: '#8B5CF6', sortOrder: 5, isDefault: true },
  { id: 'cat-grocery', name: '买菜水果', type: 'expense', icon: 'apple', color: '#22C55E', sortOrder: 6, isDefault: true },
  { id: 'cat-home', name: '居住水电', type: 'expense', icon: 'home', color: '#0EA5E9', sortOrder: 7, isDefault: true },
  { id: 'cat-fun', name: '娱乐', type: 'expense', icon: 'gamepad-2', color: '#A855F7', sortOrder: 8, isDefault: true },
  { id: 'cat-health', name: '医疗健康', type: 'expense', icon: 'heart-pulse', color: '#EF4444', sortOrder: 9, isDefault: true },
  { id: 'cat-phone', name: '通讯数码', type: 'expense', icon: 'smartphone', color: '#6366F1', sortOrder: 10, isDefault: true },
  { id: 'cat-study', name: '学习办公', type: 'expense', icon: 'book-open', color: '#0D9488', sortOrder: 11, isDefault: true },
  { id: 'cat-social', name: '社交人情', type: 'expense', icon: 'gift', color: '#F43F5E', sortOrder: 12, isDefault: true },
  { id: 'cat-travel', name: '旅行', type: 'expense', icon: 'plane', color: '#06B6D4', sortOrder: 13, isDefault: true },
  { id: 'cat-pet', name: '宠物', type: 'expense', icon: 'paw-print', color: '#EAB308', sortOrder: 14, isDefault: true },
  { id: 'cat-other-exp', name: '其他', type: 'expense', icon: 'circle-ellipsis', color: '#64748B', sortOrder: 99, isDefault: true },
];

export const DEFAULT_INCOME_CATEGORIES: Category[] = [
  { id: 'cat-salary', name: '工资', type: 'income', icon: 'briefcase', color: '#10B981', sortOrder: 1, isDefault: true },
  { id: 'cat-bonus', name: '奖金', type: 'income', icon: 'award', color: '#059669', sortOrder: 2, isDefault: true },
  { id: 'cat-parttime', name: '兼职副业', type: 'income', icon: 'laptop', color: '#0D9488', sortOrder: 3, isDefault: true },
  { id: 'cat-invest', name: '理财收益', type: 'income', icon: 'trending-up', color: '#16A34A', sortOrder: 4, isDefault: true },
  { id: 'cat-refund', name: '报销退款', type: 'income', icon: 'rotate-ccw', color: '#0284C7', sortOrder: 5, isDefault: true },
  { id: 'cat-redpacket', name: '红包礼金', type: 'income', icon: 'gift', color: '#E11D48', sortOrder: 6, isDefault: true },
  { id: 'cat-other-inc', name: '其他收入', type: 'income', icon: 'coins', color: '#64748B', sortOrder: 99, isDefault: true },
];

export const DEFAULT_CATEGORIES: Category[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
];

export const DEFAULT_ACCOUNTS: Account[] = [
  {
    id: 'acc-wechat',
    name: '微信零钱',
    type: 'wechat',
    initialBalanceCents: 0,
    icon: 'message-circle',
    color: '#07C160',
    includeInTotal: true,
    sortOrder: 1,
  },
  {
    id: 'acc-alipay',
    name: '支付宝',
    type: 'alipay',
    initialBalanceCents: 0,
    icon: 'wallet',
    color: '#1677FF',
    includeInTotal: true,
    sortOrder: 2,
  },
  {
    id: 'acc-bank',
    name: '银行卡',
    type: 'bank',
    initialBalanceCents: 0,
    icon: 'landmark',
    color: '#0F766E',
    includeInTotal: true,
    sortOrder: 3,
  },
  {
    id: 'acc-cash',
    name: '现金',
    type: 'cash',
    initialBalanceCents: 0,
    icon: 'banknote',
    color: '#F59E0B',
    includeInTotal: true,
    sortOrder: 4,
  },
  {
    id: 'acc-credit',
    name: '信用卡',
    type: 'credit',
    initialBalanceCents: 0,
    icon: 'credit-card',
    color: '#6366F1',
    includeInTotal: true,
    note: '负债账户，余额可为负',
    sortOrder: 5,
  },
];

export const DEFAULT_BUDGET: BudgetSettings = {
  monthlyBudgetCents: 400000,
  categoryBudgets: {},
  alertThreshold: 0.8,
  monthlyOverrides: {},
};

export const DEFAULT_SETTINGS: AppSettings = {
  currencySymbol: '¥',
  hideAmounts: false,
  lastBackupAt: null,
  cloudSync: {
    enabled: false,
    provider: 'none',
    endpoint: '',
    lastSyncedAt: null,
  },
};

export const ACCOUNT_TYPE_LABELS: Record<Account['type'], string> = {
  wechat: '微信',
  alipay: '支付宝',
  bank: '银行卡',
  cash: '现金',
  credit: '信用/花呗',
  other: '其他账户',
};

export const COLOR_PALETTE = [
  '#F97316', '#EF4444', '#EC4899', '#A855F7', '#6366F1',
  '#3B82F6', '#0EA5E9', '#0D9488', '#10B981', '#22C55E',
  '#EAB308', '#D97706', '#F43F5E', '#06B6D4', '#64748B',
];

export function createSampleTransactions(baseDate = new Date()): Transaction[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const daysAgo = (n: number) => {
    const d = new Date(baseDate);
    d.setDate(Math.max(1, d.getDate() - n));
    return fmtDate(d);
  };
  const now = Date.now();
  const prevMonth = new Date(baseDate.getFullYear(), baseDate.getMonth() - 1, 15);
  const prev2Month = new Date(baseDate.getFullYear(), baseDate.getMonth() - 2, 18);

  const items: Array<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>> = [
    { type: 'expense', amountCents: 3850, categoryId: 'cat-food', accountId: 'acc-wechat', date: daysAgo(0), time: '12:25', note: '午餐轻食沙拉' },
    { type: 'expense', amountCents: 1800, categoryId: 'cat-coffee', accountId: 'acc-alipay', date: daysAgo(0), time: '09:10', note: '美式咖啡' },
    { type: 'expense', amountCents: 600, categoryId: 'cat-transport', accountId: 'acc-alipay', date: daysAgo(0), time: '08:35', note: '地铁通勤' },
    { type: 'expense', amountCents: 12800, categoryId: 'cat-grocery', accountId: 'acc-wechat', date: daysAgo(1), time: '18:40', note: '生鲜水果与蔬菜' },
    { type: 'expense', amountCents: 26900, categoryId: 'cat-shopping', accountId: 'acc-credit', date: daysAgo(2), time: '21:15', note: '换季针织衫' },
    { type: 'transfer', amountCents: 100000, accountId: 'acc-bank', toAccountId: 'acc-wechat', date: daysAgo(3), time: '14:00', note: '银行卡转入零钱备用' },
    { type: 'expense', amountCents: 8600, categoryId: 'cat-food', accountId: 'acc-wechat', date: daysAgo(4), time: '19:30', note: '朋友聚餐 AA' },
    { type: 'expense', amountCents: 14500, categoryId: 'cat-home', accountId: 'acc-alipay', date: daysAgo(5), time: '10:05', note: '本月电费水费' },
    { type: 'expense', amountCents: 5900, categoryId: 'cat-fun', accountId: 'acc-wechat', date: daysAgo(6), time: '20:00', note: '电影票' },
    { type: 'income', amountCents: 1250000, categoryId: 'cat-salary', accountId: 'acc-bank', date: `${baseDate.getFullYear()}-${pad(baseDate.getMonth() + 1)}-01`, time: '09:30', note: '月度工资到账' },
    { type: 'income', amountCents: 6800, categoryId: 'cat-invest', accountId: 'acc-alipay', date: daysAgo(2), time: '07:00', note: '余额宝收益' },
    { type: 'expense', amountCents: 285000, categoryId: 'cat-home', accountId: 'acc-bank', date: fmtDate(prevMonth), time: '11:00', note: '上月日常及房租汇总' },
    { type: 'income', amountCents: 1200000, categoryId: 'cat-salary', accountId: 'acc-bank', date: fmtDate(prevMonth), time: '09:00', note: '上月工资' },
    { type: 'expense', amountCents: 312000, categoryId: 'cat-food', accountId: 'acc-bank', date: fmtDate(prev2Month), time: '18:00', note: '前月生活开销' },
    { type: 'income', amountCents: 1180000, categoryId: 'cat-salary', accountId: 'acc-bank', date: fmtDate(prev2Month), time: '09:00', note: '前月工资' },
  ];

  return items.map((item, idx) => ({
    ...item,
    id: `sample-${now}-${idx}`,
    createdAt: now - idx * 60_000,
    updatedAt: now - idx * 60_000,
  }));
}
