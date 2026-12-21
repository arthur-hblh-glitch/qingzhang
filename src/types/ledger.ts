export type TransactionType = 'expense' | 'income' | 'transfer';

export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  sortOrder: number;
  isDefault?: boolean;
}

export type AccountType = 'wechat' | 'alipay' | 'bank' | 'cash' | 'credit' | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Initial balance in integer cents (can be negative for debt/credit). */
  initialBalanceCents: number;
  icon: string;
  color: string;
  includeInTotal: boolean;
  note?: string;
  sortOrder: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Always positive integer cents. */
  amountCents: number;
  /** Required for expense/income, omitted for transfer. */
  categoryId?: string;
  /** Source account for expense/transfer, target account for income. */
  accountId: string;
  /** Destination account for transfer. */
  toAccountId?: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface TransactionTemplate {
  id: string;
  name: string;
  type: TransactionType;
  amountCents: number;
  categoryId?: string;
  accountId: string;
  toAccountId?: string;
  note: string;
}

export type RecurringFrequency = 'monthly' | 'weekly';

export interface RecurringRule {
  id: string;
  name: string;
  type: TransactionType;
  amountCents: number;
  categoryId?: string;
  accountId: string;
  toAccountId?: string;
  frequency: RecurringFrequency;
  /** 1..28 for monthly */
  dayOfMonth?: number;
  /** 0 (Sun)..6 (Sat) for weekly */
  dayOfWeek?: number;
  /** Next due date YYYY-MM-DD */
  nextRunDate: string;
  enabled: boolean;
  note: string;
}

export interface BudgetSettings {
  /** Monthly total expense budget in integer cents. 0 means unset. */
  monthlyBudgetCents: number;
  /** Optional per-category monthly budget in cents (categoryId -> cents). */
  categoryBudgets: Record<string, number>;
  /** Warning ratio (e.g. 0.8 means 80%). */
  alertThreshold: number;
  /** Optional month-specific override (YYYY-MM -> cents). */
  monthlyOverrides?: Record<string, number>;
}

export interface CloudSyncConfig {
  enabled: boolean;
  provider: 'none' | 'supabase' | 'custom';
  endpoint: string;
  lastSyncedAt: number | null;
}

export interface AppSettings {
  currencySymbol: string;
  hideAmounts: boolean;
  lastBackupAt: number | null;
  cloudSync: CloudSyncConfig;
}

export type ProjectItemStatus = 'paid' | 'deposit' | 'pending';

export type ProjectTemplateKey = 'renovation' | 'travel' | 'wedding' | 'moving' | 'custom';

export interface ProjectPayment {
  id: string;
  amountCents: number;
  date: string;
  linkedTransactionId?: string;
}

export interface ProjectItem {
  /** Undefined on legacy items. Each installment owns its own ledger entry. */
  payments?: ProjectPayment[];
  id: string;
  name: string;
  stage: string;
  quantity?: number;
  unit?: string;
  /** Optional unit price in integer cents. */
  unitPriceCents?: number;
  /** Total item amount in integer cents. */
  amountCents: number;
  /** Paid portion in integer cents (used when status === 'deposit'). */
  paidCents?: number;
  status: ProjectItemStatus;
  vendor?: string;
  /** YYYY-MM-DD */
  date: string;
  note: string;
  /** Legacy single payment, read until the first edit. */
  linkedTransactionId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectBook {
  id: string;
  name: string;
  templateKey: ProjectTemplateKey;
  icon: string;
  color: string;
  /** Total project budget in integer cents (0 = unset). */
  budgetCents: number;
  stages: string[];
  note?: string;
  items: ProjectItem[];
  createdAt: number;
  updatedAt: number;
}

export interface LedgerData {
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  templates: TransactionTemplate[];
  recurringRules: RecurringRule[];
  projects: ProjectBook[];
  budget: BudgetSettings;
  settings: AppSettings;
}

export interface LedgerSnapshot extends LedgerData {
  version: 1;
  appName: '轻账';
  exportedAt: number;
}

export interface SharedCategory {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface SharedTransaction {
  type: TransactionType;
  amountCents: number;
  categoryIndex: number; // -1 if none/transfer
  accountName?: string;
  toAccountName?: string;
  date: string;
  note: string;
}

export interface SharedPayload {
  v: 1;
  title: string;
  month: string; // YYYY-MM or 'all'
  currency: string;
  expenseCents: number;
  incomeCents: number;
  budgetCents: number;
  createdAt: number;
  includeDetails: boolean;
  categories: SharedCategory[];
  /** Category summary for summary-only sharing: [categoryIndex, totalCents, type] */
  categoryTotals: Array<{ categoryIndex: number; amountCents: number; type: CategoryType }>;
  transactions: SharedTransaction[];
}

export type TabKey = 'ledger' | 'projects' | 'stats' | 'assets' | 'settings';

export interface QuickAddPrefill {
  type?: TransactionType;
  amount?: string;
  categoryName?: string;
  accountName?: string;
  note?: string;
}
