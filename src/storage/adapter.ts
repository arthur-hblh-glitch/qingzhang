import type {
  Account,
  AppSettings,
  BudgetSettings,
  Category,
  LedgerData,
  LedgerSnapshot,
  ProjectBook,
  RecurringRule,
  Transaction,
  TransactionTemplate,
} from '../types/ledger';

/**
 * Storage contract decoupled from IndexedDB so future cloud backends
 * (e.g. Supabase, Cloudflare D1, WebDAV, or a custom REST API) can plug in seamlessly.
 */
export interface StorageAdapter {
  readonly name: string;
  loadAll(): Promise<LedgerData>;
  saveTransaction(tx: Transaction): Promise<void>;
  saveTransactionsBulk(txs: Transaction[]): Promise<void>;
  deleteTransaction(id: string): Promise<void>;
  saveCategory(category: Category): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  saveAccount(account: Account): Promise<void>;
  deleteAccount(id: string): Promise<void>;
  saveTemplates(templates: TransactionTemplate[]): Promise<void>;
  saveRecurringRules(rules: RecurringRule[]): Promise<void>;
  saveProjects(projects: ProjectBook[]): Promise<void>;
  saveBudget(budget: BudgetSettings): Promise<void>;
  saveSettings(settings: AppSettings): Promise<void>;
  replaceAll(data: LedgerData): Promise<void>;
}

export interface CloudSyncAdapter {
  readonly provider: string;
  isConfigured(): boolean;
  pushSnapshot(snapshot: LedgerSnapshot): Promise<{ syncedAt: number }>;
  pullSnapshot(): Promise<LedgerSnapshot | null>;
}
