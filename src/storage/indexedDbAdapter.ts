import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_BUDGET,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
} from '../data/defaults';
import type {
  Account,
  AppSettings,
  BudgetSettings,
  Category,
  LedgerData,
  ProjectBook,
  RecurringRule,
  Transaction,
  TransactionTemplate,
} from '../types/ledger';
import type { StorageAdapter } from './adapter';

interface LedgerDBSchema extends DBSchema {
  transactions: {
    key: string;
    value: Transaction;
    indexes: { 'by-date': string };
  };
  categories: {
    key: string;
    value: Category;
  };
  accounts: {
    key: string;
    value: Account;
  };
  meta: {
    key: string;
    value: unknown;
  };
}

const DEFAULT_DB_NAME = 'qingzhang-ledger-db';
const DB_VERSION = 1;
const META_BUDGET = 'budget';
const META_SETTINGS = 'settings';
const META_TEMPLATES = 'templates';
const META_RECURRING = 'recurringRules';
const META_PROJECTS = 'projects';
const META_INITIALIZED = 'initialized';

export class IndexedDBAdapter implements StorageAdapter {
  readonly name: string;
  private readonly dbName: string;
  private dbPromise: Promise<IDBPDatabase<LedgerDBSchema>> | null = null;

  constructor(dbName = DEFAULT_DB_NAME) {
    this.dbName = dbName;
    this.name = `IndexedDB (${dbName})`;
  }

  private getDb(): Promise<IDBPDatabase<LedgerDBSchema>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<LedgerDBSchema>(this.dbName, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('transactions')) {
            const store = db.createObjectStore('transactions', { keyPath: 'id' });
            store.createIndex('by-date', 'date');
          }
          if (!db.objectStoreNames.contains('categories')) {
            db.createObjectStore('categories', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('accounts')) {
            db.createObjectStore('accounts', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('meta')) {
            db.createObjectStore('meta');
          }
        },
      });
    }
    return this.dbPromise;
  }

  private async requestPersistence(): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
        await navigator.storage.persist();
      }
    } catch {
      // Ignore if browser rejects persistence request.
    }
  }

  async loadAll(): Promise<LedgerData> {
    await this.requestPersistence();
    const db = await this.getDb();
    const initialized = await db.get('meta', META_INITIALIZED);

    if (!initialized) {
      const initial: LedgerData = {
        categories: DEFAULT_CATEGORIES,
        accounts: DEFAULT_ACCOUNTS,
        transactions: [],
        templates: [],
        recurringRules: [],
        projects: [],
        budget: DEFAULT_BUDGET,
        settings: DEFAULT_SETTINGS,
      };
      await this.replaceAll(initial);
      return initial;
    }

    const [categories, accounts, transactions, budgetRaw, settingsRaw, templatesRaw, recurringRaw, projectsRaw] =
      await Promise.all([
        db.getAll('categories'),
        db.getAll('accounts'),
        db.getAll('transactions'),
        db.get('meta', META_BUDGET),
        db.get('meta', META_SETTINGS),
        db.get('meta', META_TEMPLATES),
        db.get('meta', META_RECURRING),
        db.get('meta', META_PROJECTS),
      ]);

    return {
      categories: categories.length > 0 ? categories.sort((a, b) => a.sortOrder - b.sortOrder) : DEFAULT_CATEGORIES,
      accounts: accounts.length > 0 ? accounts.sort((a, b) => a.sortOrder - b.sortOrder) : DEFAULT_ACCOUNTS,
      transactions,
      templates: Array.isArray(templatesRaw) ? (templatesRaw as TransactionTemplate[]) : [],
      recurringRules: Array.isArray(recurringRaw) ? (recurringRaw as RecurringRule[]) : [],
      projects: Array.isArray(projectsRaw) ? (projectsRaw as ProjectBook[]) : [],
      budget: {
        ...DEFAULT_BUDGET,
        ...((budgetRaw as Partial<BudgetSettings> | undefined) ?? {}),
      },
      settings: {
        ...DEFAULT_SETTINGS,
        ...((settingsRaw as Partial<AppSettings> | undefined) ?? {}),
        cloudSync: {
          ...DEFAULT_SETTINGS.cloudSync,
          ...(((settingsRaw as Partial<AppSettings> | undefined)?.cloudSync) ?? {}),
        },
      },
    };
  }

  async saveTransaction(tx: Transaction): Promise<void> {
    const db = await this.getDb();
    await db.put('transactions', tx);
  }

  async saveTransactionsBulk(txs: Transaction[]): Promise<void> {
    if (txs.length === 0) return;
    const db = await this.getDb();
    const trx = db.transaction('transactions', 'readwrite');
    for (const item of txs) {
      trx.store.put(item);
    }
    await trx.done;
  }

  async deleteTransaction(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('transactions', id);
  }

  async saveCategory(category: Category): Promise<void> {
    const db = await this.getDb();
    await db.put('categories', category);
  }

  async deleteCategory(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('categories', id);
  }

  async saveAccount(account: Account): Promise<void> {
    const db = await this.getDb();
    await db.put('accounts', account);
  }

  async deleteAccount(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('accounts', id);
  }

  async saveTemplates(templates: TransactionTemplate[]): Promise<void> {
    const db = await this.getDb();
    await db.put('meta', templates, META_TEMPLATES);
  }

  async saveRecurringRules(rules: RecurringRule[]): Promise<void> {
    const db = await this.getDb();
    await db.put('meta', rules, META_RECURRING);
  }

  async saveProjects(projects: ProjectBook[]): Promise<void> {
    const db = await this.getDb();
    await db.put('meta', projects, META_PROJECTS);
  }

  async commitProjectPayments(projects: ProjectBook[], upserts: Transaction[], deletes: string[]) {
    const db = await this.getDb();
    const tx = db.transaction(['transactions', 'meta'], 'readwrite');
    const ledger = tx.objectStore('transactions');
    await Promise.all([
      tx.objectStore('meta').put(projects, META_PROJECTS),
      ...upserts.map(entry => ledger.put(entry)),
      ...deletes.map(id => ledger.delete(id)),
      tx.done,
    ]);
  }

  async saveBudget(budget: BudgetSettings): Promise<void> {
    const db = await this.getDb();
    await db.put('meta', budget, META_BUDGET);
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    const db = await this.getDb();
    await db.put('meta', settings, META_SETTINGS);
  }

  async replaceAll(data: LedgerData): Promise<void> {
    const db = await this.getDb();
    const trx = db.transaction(['categories', 'accounts', 'transactions', 'meta'], 'readwrite');
    await Promise.all([
      trx.objectStore('categories').clear(),
      trx.objectStore('accounts').clear(),
      trx.objectStore('transactions').clear(),
    ]);
    for (const cat of data.categories) trx.objectStore('categories').put(cat);
    for (const acc of data.accounts) trx.objectStore('accounts').put(acc);
    for (const tx of data.transactions) trx.objectStore('transactions').put(tx);
    trx.objectStore('meta').put(data.budget, META_BUDGET);
    trx.objectStore('meta').put(data.settings, META_SETTINGS);
    trx.objectStore('meta').put(data.templates ?? [], META_TEMPLATES);
    trx.objectStore('meta').put(data.recurringRules ?? [], META_RECURRING);
    trx.objectStore('meta').put(data.projects ?? [], META_PROJECTS);
    trx.objectStore('meta').put(true, META_INITIALIZED);
    await trx.done;
  }
}

export const guestStorageAdapter = new IndexedDBAdapter(DEFAULT_DB_NAME);

export function createStorageAdapter(dbName: string): IndexedDBAdapter {
  if (dbName === DEFAULT_DB_NAME) return guestStorageAdapter;
  return new IndexedDBAdapter(dbName);
}
