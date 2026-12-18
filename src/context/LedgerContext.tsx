import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createSampleTransactions,
  DEFAULT_ACCOUNTS,
  DEFAULT_BUDGET,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
} from '../data/defaults';
import { createStorageAdapter } from '../storage/indexedDbAdapter';
import type {
  Account,
  AppSettings,
  BudgetSettings,
  Category,
  LedgerData,
  ProjectBook,
  ProjectItem,
  RecurringRule,
  Transaction,
  TransactionTemplate,
} from '../types/ledger';
import { computeAccountBalances, type AccountWithBalance } from '../utils/calculations';
import {
  decodeCsvBuffer,
  importTransactionsFromCsv,
  parseSnapshotJson,
  type CsvSource,
} from '../utils/exportImport';
import { createId, getNowTimeString, getTodayString } from '../utils/format';
import {
  createSampleRenovationProject,
  formatQuantitySpec,
  getItemPaidCents,
  isSampleProject,
} from '../utils/projects';
import { processDueRecurringRules } from '../utils/recurring';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'default' | 'success' | 'error';
}

interface LedgerContextValue extends LedgerData {
  loading: boolean;
  accountsWithBalance: AccountWithBalance[];
  categoryMap: Map<string, Category>;
  accountMap: Map<string, AccountWithBalance>;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  saveTransaction: (
    input: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number },
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  saveCategory: (category: Omit<Category, 'id'> & { id?: string }) => Promise<void>;
  deleteCategory: (id: string) => Promise<boolean>;
  saveAccount: (account: Omit<Account, 'id'> & { id?: string }) => Promise<void>;
  deleteAccount: (id: string) => Promise<boolean>;
  saveTemplate: (tpl: Omit<TransactionTemplate, 'id'> & { id?: string }) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  saveRecurringRule: (rule: Omit<RecurringRule, 'id'> & { id?: string }) => Promise<void>;
  deleteRecurringRule: (id: string) => Promise<void>;
  toggleRecurringRule: (id: string) => Promise<void>;
  saveProject: (
    project: Omit<ProjectBook, 'id' | 'items' | 'createdAt' | 'updatedAt'> & { id?: string },
  ) => Promise<ProjectBook>;
  deleteProject: (id: string) => Promise<void>;
  saveProjectItem: (
    projectId: string,
    input: Omit<ProjectItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number },
    syncOptions?: { enabled: boolean; accountId: string; categoryId: string },
  ) => Promise<void>;
  deleteProjectItem: (projectId: string, itemId: string, removeLinkedTx?: boolean) => Promise<void>;
  loadSampleProject: () => Promise<ProjectBook>;
  updateBudget: (budget: BudgetSettings) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  toggleHideAmounts: () => Promise<void>;
  markBackedUp: () => Promise<void>;
  importJsonBackup: (raw: string) => Promise<{ count: number }>;
  importCsvData: (
    input: string | ArrayBuffer,
  ) => Promise<{ source: CsvSource; imported: number; skipped: number; duplicates: number }>;
  loadSampleData: () => Promise<void>;
  clearSampleData: () => Promise<void>;
  sampleTxCount: number;
  sampleProjectCount: number;
  resetAllData: () => Promise<void>;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({
  dbName = 'qingzhang-ledger-db',
  children,
}: {
  dbName?: string;
  children: ReactNode;
}) {
  const adapter = useMemo(() => createStorageAdapter(dbName), [dbName]);
  const [data, setData] = useState<LedgerData>({
    categories: DEFAULT_CATEGORIES,
    accounts: DEFAULT_ACCOUNTS,
    transactions: [],
    templates: [],
    recurringRules: [],
    projects: [],
    budget: DEFAULT_BUDGET,
    settings: DEFAULT_SETTINGS,
  });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    const id = Date.now() + Math.random();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 2600);
  }, []);

  useEffect(() => {
    let active = true;
    adapter
      .loadAll()
      .then(async (loaded) => {
        if (!active) return;
        // Automatically process any due recurring transactions on startup
        if (loaded.recurringRules.length > 0) {
          const res = processDueRecurringRules(loaded.recurringRules, getTodayString());
          if (res.changed) {
            await adapter.saveTransactionsBulk(res.generated);
            await adapter.saveRecurringRules(res.updatedRules);
            if (!active) return;
            setData({
              ...loaded,
              transactions: [...res.generated, ...loaded.transactions],
              recurringRules: res.updatedRules,
            });
            showToast(`已自动入账 ${res.generated.length} 笔周期账单`, 'success');
            return;
          }
        }
        setData(loaded);
      })
      .catch(() => {
        if (active) showToast('读取本地数据失败，请刷新重试', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [adapter, showToast]);

  const accountsWithBalance = useMemo(
    () => computeAccountBalances(data.accounts, data.transactions),
    [data.accounts, data.transactions],
  );

  const categoryMap = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );

  const accountMap = useMemo(
    () => new Map(accountsWithBalance.map((a) => [a.id, a])),
    [accountsWithBalance],
  );

  const saveTransaction = useCallback(
    async (
      input: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number },
    ) => {
      const now = Date.now();
      const tx: Transaction = {
        ...input,
        id: input.id ?? createId('tx'),
        createdAt: input.createdAt ?? now,
        updatedAt: now,
      };
      await adapter.saveTransaction(tx);
      setData((prev) => {
        const exists = prev.transactions.some((item) => item.id === tx.id);
        return {
          ...prev,
          transactions: exists
            ? prev.transactions.map((item) => (item.id === tx.id ? tx : item))
            : [tx, ...prev.transactions],
        };
      });
    },
    [],
  );

  const deleteTransaction = useCallback(async (id: string) => {
    await adapter.deleteTransaction(id);
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((item) => item.id !== id),
    }));
  }, []);

  const saveCategory = useCallback(async (input: Omit<Category, 'id'> & { id?: string }) => {
    const cat: Category = {
      ...input,
      id: input.id ?? createId('cat'),
    };
    await adapter.saveCategory(cat);
    setData((prev) => {
      const exists = prev.categories.some((c) => c.id === cat.id);
      const next = exists
        ? prev.categories.map((c) => (c.id === cat.id ? cat : c))
        : [...prev.categories, cat];
      return { ...prev, categories: next.sort((a, b) => a.sortOrder - b.sortOrder) };
    });
  }, []);

  const deleteCategory = useCallback(
    async (id: string): Promise<boolean> => {
      const target = data.categories.find((c) => c.id === id);
      if (!target) return false;
      const sameTypeCount = data.categories.filter((c) => c.type === target.type).length;
      if (sameTypeCount <= 1) {
        showToast('至少需要保留一个分类', 'error');
        return false;
      }
      await adapter.deleteCategory(id);
      setData((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      return true;
    },
    [data.categories, showToast],
  );

  const saveAccount = useCallback(async (input: Omit<Account, 'id'> & { id?: string }) => {
    const acc: Account = {
      ...input,
      id: input.id ?? createId('acc'),
    };
    await adapter.saveAccount(acc);
    setData((prev) => {
      const exists = prev.accounts.some((a) => a.id === acc.id);
      const next = exists
        ? prev.accounts.map((a) => (a.id === acc.id ? acc : a))
        : [...prev.accounts, acc];
      return { ...prev, accounts: next.sort((a, b) => a.sortOrder - b.sortOrder) };
    });
  }, []);

  const deleteAccount = useCallback(
    async (id: string): Promise<boolean> => {
      if (data.accounts.length <= 1) {
        showToast('至少需要保留一个账户', 'error');
        return false;
      }
      const inUse = data.transactions.some((tx) => tx.accountId === id || tx.toAccountId === id);
      if (inUse) {
        showToast('该账户已有账单记录，无法直接删除', 'error');
        return false;
      }
      await adapter.deleteAccount(id);
      setData((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
      }));
      return true;
    },
    [data.accounts.length, data.transactions, showToast],
  );

  const saveTemplate = useCallback(async (input: Omit<TransactionTemplate, 'id'> & { id?: string }) => {
    const tpl: TransactionTemplate = { ...input, id: input.id ?? createId('tpl') };
    let nextList: TransactionTemplate[] = [];
    setData((prev) => {
      const exists = prev.templates.some((t) => t.id === tpl.id);
      nextList = exists
        ? prev.templates.map((t) => (t.id === tpl.id ? tpl : t))
        : [tpl, ...prev.templates].slice(0, 20);
      return { ...prev, templates: nextList };
    });
    await adapter.saveTemplates(nextList);
  }, []);

  const deleteTemplate = useCallback(async (id: string) => {
    let nextList: TransactionTemplate[] = [];
    setData((prev) => {
      nextList = prev.templates.filter((t) => t.id !== id);
      return { ...prev, templates: nextList };
    });
    await adapter.saveTemplates(nextList);
  }, []);

  const saveRecurringRule = useCallback(async (input: Omit<RecurringRule, 'id'> & { id?: string }) => {
    const rule: RecurringRule = { ...input, id: input.id ?? createId('rec') };
    let nextList: RecurringRule[] = [];
    setData((prev) => {
      const exists = prev.recurringRules.some((r) => r.id === rule.id);
      nextList = exists
        ? prev.recurringRules.map((r) => (r.id === rule.id ? rule : r))
        : [...prev.recurringRules, rule];
      return { ...prev, recurringRules: nextList };
    });
    await adapter.saveRecurringRules(nextList);
  }, []);

  const deleteRecurringRule = useCallback(async (id: string) => {
    let nextList: RecurringRule[] = [];
    setData((prev) => {
      nextList = prev.recurringRules.filter((r) => r.id !== id);
      return { ...prev, recurringRules: nextList };
    });
    await adapter.saveRecurringRules(nextList);
  }, []);

  const toggleRecurringRule = useCallback(async (id: string) => {
    let nextList: RecurringRule[] = [];
    setData((prev) => {
      nextList = prev.recurringRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
      return { ...prev, recurringRules: nextList };
    });
    await adapter.saveRecurringRules(nextList);
  }, []);

  const saveProject = useCallback(
    async (
      input: Omit<ProjectBook, 'id' | 'items' | 'createdAt' | 'updatedAt'> & { id?: string },
    ): Promise<ProjectBook> => {
      const now = Date.now();
      const existing = input.id ? data.projects.find((p) => p.id === input.id) : undefined;
      const saved: ProjectBook = existing
        ? { ...existing, ...input, updatedAt: now }
        : {
            ...input,
            id: createId('proj'),
            items: [],
            createdAt: now,
            updatedAt: now,
          };
      const nextList = existing
        ? data.projects.map((p) => (p.id === saved.id ? saved : p))
        : [saved, ...data.projects];
      await adapter.saveProjects(nextList);
      setData((prev) => ({ ...prev, projects: nextList }));
      return saved;
    },
    [data.projects],
  );

  const deleteProject = useCallback(
    async (id: string) => {
      const nextList = data.projects.filter((p) => p.id !== id);
      await adapter.saveProjects(nextList);
      setData((prev) => ({ ...prev, projects: nextList }));
    },
    [data.projects],
  );

  const saveProjectItem = useCallback(
    async (
      projectId: string,
      input: Omit<ProjectItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number },
      syncOptions?: { enabled: boolean; accountId: string; categoryId: string },
    ) => {
      const now = Date.now();
      const project = data.projects.find((p) => p.id === projectId);
      if (!project) return;

      const existingItem = input.id ? project.items.find((i) => i.id === input.id) : undefined;
      let linkedTransactionId = input.linkedTransactionId ?? existingItem?.linkedTransactionId;
      const syncPaidCents = getItemPaidCents(input as ProjectItem);

      if (syncOptions) {
        if (syncOptions.enabled && syncPaidCents > 0 && syncOptions.accountId) {
          const spec = formatQuantitySpec(input as ProjectItem, data.settings.currencySymbol);
          const noteParts = [`[${project.name}] ${input.name}`, spec, input.vendor, input.note].filter(Boolean);
          const txId = linkedTransactionId ?? createId('tx');
          const tx: Transaction = {
            id: txId,
            type: 'expense',
            amountCents: syncPaidCents,
            categoryId: syncOptions.categoryId || 'cat-home',
            accountId: syncOptions.accountId,
            date: input.date,
            time: getNowTimeString(),
            note: noteParts.join(' · ').slice(0, 80),
            createdAt: now,
            updatedAt: now,
          };
          await adapter.saveTransaction(tx);
          linkedTransactionId = txId;
          setData((prev) => {
            const exists = prev.transactions.some((t) => t.id === txId);
            return {
              ...prev,
              transactions: exists
                ? prev.transactions.map((t) => (t.id === txId ? { ...tx, createdAt: t.createdAt, time: t.time } : t))
                : [tx, ...prev.transactions],
            };
          });
        } else if (!syncOptions.enabled && linkedTransactionId) {
          const toRemove = linkedTransactionId;
          linkedTransactionId = undefined;
          await adapter.deleteTransaction(toRemove);
          setData((prev) => ({
            ...prev,
            transactions: prev.transactions.filter((t) => t.id !== toRemove),
          }));
        }
      }

      const item: ProjectItem = {
        ...input,
        id: input.id ?? createId('pi'),
        linkedTransactionId,
        createdAt: input.createdAt ?? existingItem?.createdAt ?? now,
        updatedAt: now,
      };

      const nextStages = project.stages.includes(item.stage)
        ? project.stages
        : [...project.stages, item.stage];

      const nextList = data.projects.map((p) => {
        if (p.id !== projectId) return p;
        const exists = p.items.some((i) => i.id === item.id);
        return {
          ...p,
          stages: nextStages,
          items: exists ? p.items.map((i) => (i.id === item.id ? item : i)) : [item, ...p.items],
          updatedAt: now,
        };
      });

      await adapter.saveProjects(nextList);
      setData((prev) => ({ ...prev, projects: nextList }));
    },
    [data.projects, data.settings.currencySymbol],
  );

  const deleteProjectItem = useCallback(
    async (projectId: string, itemId: string, removeLinkedTx = false) => {
      const project = data.projects.find((p) => p.id === projectId);
      const target = project?.items.find((i) => i.id === itemId);
      if (removeLinkedTx && target?.linkedTransactionId) {
        await adapter.deleteTransaction(target.linkedTransactionId);
      }
      const nextList = data.projects.map((p) =>
        p.id === projectId
          ? { ...p, items: p.items.filter((i) => i.id !== itemId), updatedAt: Date.now() }
          : p,
      );
      await adapter.saveProjects(nextList);
      setData((prev) => ({
        ...prev,
        projects: nextList,
        transactions:
          removeLinkedTx && target?.linkedTransactionId
            ? prev.transactions.filter((t) => t.id !== target.linkedTransactionId)
            : prev.transactions,
      }));
    },
    [data.projects],
  );

  const loadSampleProject = useCallback(async (): Promise<ProjectBook> => {
    const sample = createSampleRenovationProject();
    const nextList = [sample, ...data.projects];
    await adapter.saveProjects(nextList);
    setData((prev) => ({ ...prev, projects: nextList }));
    showToast('已创建装修花费示例账本', 'success');
    return sample;
  }, [data.projects, showToast]);

  const updateBudget = useCallback(async (budget: BudgetSettings) => {
    await adapter.saveBudget(budget);
    setData((prev) => ({ ...prev, budget }));
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    let updated: AppSettings | null = null;
    setData((prev) => {
      updated = {
        ...prev.settings,
        ...patch,
        cloudSync: {
          ...prev.settings.cloudSync,
          ...(patch.cloudSync ?? {}),
        },
      };
      return { ...prev, settings: updated };
    });
    if (updated) {
      await adapter.saveSettings(updated);
    }
  }, []);

  const toggleHideAmounts = useCallback(async () => {
    await updateSettings({ hideAmounts: !data.settings.hideAmounts });
  }, [data.settings.hideAmounts, updateSettings]);

  const markBackedUp = useCallback(async () => {
    await updateSettings({ lastBackupAt: Date.now() });
  }, [updateSettings]);

  const importJsonBackup = useCallback(async (raw: string) => {
    const snapshot = parseSnapshotJson(raw);
    const next: LedgerData = {
      categories: snapshot.categories,
      accounts: snapshot.accounts,
      transactions: snapshot.transactions,
      templates: snapshot.templates,
      recurringRules: snapshot.recurringRules,
      projects: snapshot.projects,
      budget: snapshot.budget,
      settings: snapshot.settings,
    };
    await adapter.replaceAll(next);
    setData(next);
    return { count: next.transactions.length };
  }, []);

  const importCsvData = useCallback(
    async (input: string | ArrayBuffer) => {
      const csvText = typeof input === 'string' ? input : decodeCsvBuffer(input);
      const result = importTransactionsFromCsv(
        csvText,
        data.categories,
        data.accounts,
        data.transactions,
      );
      for (const cat of result.newCategories) {
        await adapter.saveCategory(cat);
      }
      for (const acc of result.newAccounts) {
        await adapter.saveAccount(acc);
      }
      await adapter.saveTransactionsBulk(result.transactions);
      setData((prev) => ({
        ...prev,
        categories: [...prev.categories, ...result.newCategories].sort(
          (a, b) => a.sortOrder - b.sortOrder,
        ),
        accounts: [...prev.accounts, ...result.newAccounts].sort(
          (a, b) => a.sortOrder - b.sortOrder,
        ),
        transactions: [...result.transactions, ...prev.transactions],
      }));
      return {
        source: result.source,
        imported: result.transactions.length,
        skipped: result.skipped,
        duplicates: result.duplicates,
      };
    },
    [data.accounts, data.categories, data.transactions],
  );

  const sampleTxCount = useMemo(
    () => data.transactions.filter((tx) => tx.id.startsWith('sample-')).length,
    [data.transactions],
  );

  const sampleProjectCount = useMemo(
    () => data.projects.filter(isSampleProject).length,
    [data.projects],
  );

  const loadSampleData = useCallback(async () => {
    const samples = createSampleTransactions(new Date());
    await adapter.saveTransactionsBulk(samples);
    setData((prev) => ({
      ...prev,
      transactions: [...samples, ...prev.transactions],
    }));
    showToast(`已载入 ${samples.length} 笔示例账单`, 'success');
  }, [adapter, showToast]);

  const clearSampleData = useCallback(async () => {
    const sampleTxIds = data.transactions
      .filter((tx) => tx.id.startsWith('sample-'))
      .map((tx) => tx.id);
    const removedProjects = data.projects.filter(isSampleProject).length;
    if (sampleTxIds.length === 0 && removedProjects === 0) {
      showToast('当前没有示例账单需要清除');
      return;
    }
    if (
      !window.confirm(
        `确定清除 ${sampleTxIds.length} 笔示例账单${removedProjects > 0 ? `和 ${removedProjects} 个示例专项` : ''}吗？你的真实记录将完整保留。`,
      )
    ) {
      return;
    }
    for (const id of sampleTxIds) {
      await adapter.deleteTransaction(id);
    }
    const nextProjects = data.projects.filter((p) => !isSampleProject(p));
    if (removedProjects > 0) {
      await adapter.saveProjects(nextProjects);
    }
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => !tx.id.startsWith('sample-')),
      projects: nextProjects,
    }));
    const parts = [
      sampleTxIds.length > 0 ? `${sampleTxIds.length} 笔示例账单` : '',
      removedProjects > 0 ? `${removedProjects} 个示例专项` : '',
    ].filter(Boolean);
    showToast(`已清除 ${parts.join('和')}`, 'success');
  }, [adapter, data.projects, data.transactions, showToast]);

  const resetAllData = useCallback(async () => {
    const fresh: LedgerData = {
      categories: DEFAULT_CATEGORIES,
      accounts: DEFAULT_ACCOUNTS,
      transactions: [],
      templates: [],
      recurringRules: [],
      projects: [],
      budget: DEFAULT_BUDGET,
      settings: DEFAULT_SETTINGS,
    };
    await adapter.replaceAll(fresh);
    setData(fresh);
    showToast('已清空并恢复默认设置', 'success');
  }, [showToast]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      ...data,
      loading,
      accountsWithBalance,
      categoryMap,
      accountMap,
      toast,
      showToast,
      saveTransaction,
      deleteTransaction,
      saveCategory,
      deleteCategory,
      saveAccount,
      deleteAccount,
      saveTemplate,
      deleteTemplate,
      saveRecurringRule,
      deleteRecurringRule,
      toggleRecurringRule,
      saveProject,
      deleteProject,
      saveProjectItem,
      deleteProjectItem,
      loadSampleProject,
      updateBudget,
      updateSettings,
      toggleHideAmounts,
      markBackedUp,
      importJsonBackup,
      importCsvData,
      loadSampleData,
      clearSampleData,
      sampleTxCount,
      sampleProjectCount,
      resetAllData,
    }),
    [
      data,
      loading,
      accountsWithBalance,
      categoryMap,
      accountMap,
      toast,
      showToast,
      saveTransaction,
      deleteTransaction,
      saveCategory,
      deleteCategory,
      saveAccount,
      deleteAccount,
      saveTemplate,
      deleteTemplate,
      saveRecurringRule,
      deleteRecurringRule,
      toggleRecurringRule,
      saveProject,
      deleteProject,
      saveProjectItem,
      deleteProjectItem,
      loadSampleProject,
      updateBudget,
      updateSettings,
      toggleHideAmounts,
      markBackedUp,
      importJsonBackup,
      importCsvData,
      loadSampleData,
      clearSampleData,
      sampleTxCount,
      sampleProjectCount,
      resetAllData,
    ],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) throw new Error('useLedger must be used inside LedgerProvider');
  return ctx;
}
