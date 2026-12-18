import { useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { RecordSheet } from './components/RecordSheet';
import { RecurringModal } from './components/RecurringModal';
import { ShareModal } from './components/ShareModal';
import { Toast } from './components/Toast';
import { LedgerProvider, useLedger } from './context/LedgerContext';
import { AssetsPage } from './pages/AssetsPage';
import { LedgerPage } from './pages/LedgerPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharedLedgerView } from './pages/SharedLedgerView';
import { StatsPage } from './pages/StatsPage';
import type { QuickAddPrefill, SharedPayload, TabKey, Transaction, TransactionType } from './types/ledger';
import { getCurrentMonth } from './utils/format';
import { extractQuickAddFromHash, extractShareFromHash } from './utils/share';

function AppContent() {
  const { loading, toast } = useLedger();
  const [activeTab, setActiveTab] = useState<TabKey>('ledger');
  const [month, setMonth] = useState<string>(getCurrentMonth());

  // Modals
  const [recordOpen, setRecordOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [recordInitialType, setRecordInitialType] = useState<TransactionType>('expense');
  const [recordInitialAccount, setRecordInitialAccount] = useState<string | undefined>(undefined);
  const [recordPrefill, setRecordPrefill] = useState<QuickAddPrefill | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);

  // Read-only shared view via URL hash (#share=...) or local preview
  const [sharedPayload, setSharedPayload] = useState<SharedPayload | null>(() =>
    typeof window !== 'undefined' ? extractShareFromHash(window.location.hash) : null,
  );

  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash;
      const parsed = extractShareFromHash(hash);
      if (parsed) {
        setSharedPayload(parsed);
        return;
      }
      setSharedPayload(null);
      const quickAdd = extractQuickAddFromHash(hash);
      if (quickAdd) {
        setEditingTx(null);
        setRecordPrefill(quickAdd);
        setRecordOpen(true);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  const exitSharedView = () => {
    setSharedPayload(null);
    if (window.location.hash.startsWith('#share=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const openNewRecord = (type: TransactionType = 'expense', accountId?: string) => {
    setEditingTx(null);
    setRecordPrefill(null);
    setRecordInitialType(type);
    setRecordInitialAccount(accountId);
    setRecordOpen(true);
  };

  const openEditRecord = (tx: Transaction) => {
    setEditingTx(tx);
    setRecordOpen(true);
  };

  return (
    <div className="min-h-dvh flex justify-center">
      <main className="app-shell w-full max-w-[480px] relative shadow-2xl shadow-black/10">
        {sharedPayload ? (
          <SharedLedgerView payload={sharedPayload} onExit={exitSharedView} />
        ) : loading ? (
          <div className="min-h-dvh flex flex-col items-center justify-center gap-3 text-gray-400">
            <div className="w-12 h-12 rounded-2xl hero-gradient flex items-center justify-center text-white text-xl font-bold shadow-md animate-pulse">
              ¥
            </div>
            <span className="text-xs">正在加载本地账本...</span>
          </div>
        ) : (
          <>
            {activeTab === 'ledger' && (
              <LedgerPage
                month={month}
                onMonthChange={setMonth}
                onAdd={() => openNewRecord('expense')}
                onEdit={openEditRecord}
                onShare={() => setShareOpen(true)}
                onOpenBudget={() => {
                  setActiveTab('assets');
                  setBudgetModalOpen(true);
                }}
                onOpenProjects={() => setActiveTab('projects')}
              />
            )}
            {activeTab === 'projects' && (
              <ProjectsPage onSwitchToLedger={() => setActiveTab('ledger')} />
            )}
            {activeTab === 'stats' && (
              <StatsPage
                month={month}
                onMonthChange={setMonth}
                onEdit={openEditRecord}
                onShare={() => setShareOpen(true)}
              />
            )}
            {activeTab === 'assets' && (
              <AssetsPage
                month={month}
                onQuickTransfer={(fromId) => openNewRecord('transfer', fromId)}
                budgetModalOpen={budgetModalOpen}
                onBudgetModalChange={setBudgetModalOpen}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsPage
                onOpenCategories={() => setCategoryModalOpen(true)}
                onOpenRecurring={() => setRecurringModalOpen(true)}
                onOpenProjects={() => setActiveTab('projects')}
                onOpenShare={() => setShareOpen(true)}
              />
            )}

            <BottomNav
              activeTab={activeTab}
              onSelect={setActiveTab}
              onAdd={() => openNewRecord('expense')}
            />

            <RecordSheet
              open={recordOpen}
              onClose={() => {
                setRecordOpen(false);
                setRecordPrefill(null);
              }}
              editingTx={editingTx}
              initialType={recordInitialType}
              initialAccountId={recordInitialAccount}
              prefill={recordPrefill}
              onManageCategories={() => setCategoryModalOpen(true)}
            />

            <ShareModal
              open={shareOpen}
              onClose={() => setShareOpen(false)}
              month={month}
              onPreviewShared={(payload) => setSharedPayload(payload)}
            />

            <CategoryManagerModal
              open={categoryModalOpen}
              onClose={() => setCategoryModalOpen(false)}
            />

            <RecurringModal
              open={recurringModalOpen}
              onClose={() => setRecurringModalOpen(false)}
            />
          </>
        )}

        <Toast toast={toast} />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LedgerProvider>
      <AppContent />
    </LedgerProvider>
  );
}
