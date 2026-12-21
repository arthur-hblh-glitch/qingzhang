import { useEffect, useRef, useState } from 'react';
import { ProjectItemModal } from './components/ProjectItemModal';
import { findLinkedItem } from './utils/payments';
import { BottomNav } from './components/BottomNav';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { RecordSheet } from './components/RecordSheet';
import { RecurringModal } from './components/RecurringModal';
import { ShareModal } from './components/ShareModal';
import { Toast } from './components/Toast';
import { LedgerProvider, useLedger } from './context/LedgerContext';
import { AssetsPage } from './pages/AssetsPage';
import { AuthScreen } from './pages/AuthScreen';
import { LedgerPage } from './pages/LedgerPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharedLedgerView } from './pages/SharedLedgerView';
import { SharedProjectView } from './pages/SharedProjectView';
import { StatsPage } from './pages/StatsPage';
import { getDbNameForSession, loadSession, logoutSession, type AuthSession } from './storage/auth';
import type { QuickAddPrefill, SharedPayload, TabKey, Transaction, TransactionType } from './types/ledger';
import { getCurrentMonth } from './utils/format';
import { extractSharedProjectFromHash, type SharedProjectPayload } from './utils/projectShare';
import { extractQuickAddFromHash, extractShareFromHash } from './utils/share';

interface AuthenticatedAppProps {
  session: AuthSession;
  onLogout: () => void;
  initialQuickAdd: QuickAddPrefill | null;
  onConsumeQuickAdd: () => void;
  onPreviewSharedLedger: (payload: SharedPayload) => void;
  onPreviewSharedProject: (payload: SharedProjectPayload) => void;
}

function AuthenticatedApp({
  session,
  onLogout,
  initialQuickAdd,
  onConsumeQuickAdd,
  onPreviewSharedLedger,
  onPreviewSharedProject,
}: AuthenticatedAppProps) {
  const { loading, toast, projects, settings } = useLedger();
  const [activeTab, setActiveTab] = useState<TabKey>('ledger');
  const [month, setMonth] = useState<string>(getCurrentMonth());

  const [recordOpen, setRecordOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [recordInitialType, setRecordInitialType] = useState<TransactionType>('expense');
  const [recordInitialAccount, setRecordInitialAccount] = useState<string | undefined>(undefined);
  const [recordPrefill, setRecordPrefill] = useState<QuickAddPrefill | null>(null);
  const [shareScope, setShareScope] = useState<Transaction[] | null>();
  const [linkedTx, setLinkedTx] = useState<string | null>(null);
  const linked = linkedTx ? findLinkedItem(projects, linkedTx) : undefined;
  const projectActions = useRef<{ add: () => void }>(null);
  const [initialDate, setInitialDate] = useState<string>();
  const share = (scope: Transaction[] | null = null) => {
    if (settings.hideAmounts && !window.confirm('分享内容会显示真实金额，继续预览吗？')) return;
    setShareScope(scope);
  };
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);

  useEffect(() => {
    if (!loading && initialQuickAdd) {
      setEditingTx(null);
      setRecordPrefill(initialQuickAdd);
      setRecordOpen(true);
      onConsumeQuickAdd();
    }
  }, [loading, initialQuickAdd, onConsumeQuickAdd]);

  const openNewRecord = (type: TransactionType = 'expense', accountId?: string, date?: string) => {
    setInitialDate(date ?? (activeTab === 'ledger' && month !== getCurrentMonth() ? month + '-01' : undefined));
    setEditingTx(null);
    setRecordPrefill(null);
    setRecordInitialType(type);
    setRecordInitialAccount(accountId);
    setRecordOpen(true);
  };

  const openEditRecord = (tx: Transaction) => {
    if (findLinkedItem(projects, tx.id)) {
      setLinkedTx(tx.id);
      return;
    }
    setEditingTx(tx);
    setRecordOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 text-gray-400">
        <div className="w-12 h-12 rounded-2xl hero-gradient flex items-center justify-center text-white text-xl font-bold shadow-md animate-pulse">
          ¥
        </div>
        <span className="text-xs">正在加载本地账本...</span>
      </div>
    );
  }

  return (
    <>
      {activeTab === 'ledger' && (
        <LedgerPage
          month={month}
          onMonthChange={setMonth}
          onAdd={date => openNewRecord('expense', undefined, date)}
          onEdit={openEditRecord}
          onShare={share}
          onOpenBudget={() => {
            setActiveTab('assets');
            setBudgetModalOpen(true);
          }}
          onOpenProjects={() => setActiveTab('projects')}
        />
      )}
      {activeTab === 'projects' && (
        <ProjectsPage
          actions={projectActions}
          onSwitchToLedger={() => setActiveTab('ledger')}
          onPreviewSharedProject={onPreviewSharedProject}
        />
      )}
      {activeTab === 'stats' && (
        <StatsPage
          month={month}
          onMonthChange={setMonth}
          onEdit={openEditRecord}
          onShare={() => share()}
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
          session={session}
          onLogout={onLogout}
          onOpenCategories={() => setCategoryModalOpen(true)}
          onOpenRecurring={() => setRecurringModalOpen(true)}
          onOpenProjects={() => setActiveTab('projects')}
          onOpenShare={() => share()}
        />
      )}

      <BottomNav
        activeTab={activeTab}
        onSelect={setActiveTab}
        onAdd={() => activeTab === 'projects' ? projectActions.current?.add() : openNewRecord('expense')}
      />

      {linked && (
        <ProjectItemModal open project={linked.project} editing={linked.item}
          focusTx={linkedTx ?? undefined} onClose={() => setLinkedTx(null)} />
      )}
      <RecordSheet
        open={recordOpen}
        onClose={() => {
          setRecordOpen(false);
          setRecordPrefill(null);
        }}
        editingTx={editingTx}
        initialDate={recordPrefill ? undefined : initialDate}
        initialType={recordInitialType}
        initialAccountId={recordInitialAccount}
        prefill={recordPrefill}
        onManageCategories={() => setCategoryModalOpen(true)}
      />

      {shareScope !== undefined && (
        <ShareModal
          open
          filtered={shareScope}
          onClose={() => setShareScope(undefined)}
          month={month}
          onPreviewShared={onPreviewSharedLedger}
        />
      )}

      <CategoryManagerModal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
      />

      <RecurringModal
        open={recurringModalOpen}
        onClose={() => setRecurringModalOpen(false)}
      />

      <Toast toast={toast} />
    </>
  );
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => loadSession());
  const [sharedProject, setSharedProject] = useState<SharedProjectPayload | null>(() =>
    typeof window !== 'undefined' ? extractSharedProjectFromHash(window.location.hash) : null,
  );
  const [sharedLedger, setSharedLedger] = useState<SharedPayload | null>(() =>
    typeof window !== 'undefined' ? extractShareFromHash(window.location.hash) : null,
  );
  const [pendingQuickAdd, setPendingQuickAdd] = useState<QuickAddPrefill | null>(() =>
    typeof window !== 'undefined' ? extractQuickAddFromHash(window.location.hash) : null,
  );

  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash;
      const proj = extractSharedProjectFromHash(hash);
      if (proj) {
        setSharedProject(proj);
        setSharedLedger(null);
        return;
      }
      const ledger = extractShareFromHash(hash);
      if (ledger) {
        setSharedLedger(ledger);
        setSharedProject(null);
        return;
      }
      setSharedProject(null);
      setSharedLedger(null);
      const quickAdd = extractQuickAddFromHash(hash);
      if (quickAdd) {
        setPendingQuickAdd(quickAdd);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    window.addEventListener('hashchange', applyHash);
    if (window.location.hash.startsWith('#add')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  const exitSharedView = () => {
    setSharedProject(null);
    setSharedLedger(null);
    if (
      window.location.hash.startsWith('#share=') ||
      window.location.hash.startsWith('#share-project=')
    ) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const handleLogout = () => {
    logoutSession();
    setSession(null);
  };

  const dbName = session ? getDbNameForSession(session) : 'qingzhang-ledger-db';

  return (
    <div className="min-h-dvh flex justify-center">
      <main className="app-shell w-full max-w-[480px] relative shadow-2xl shadow-black/10">
        {sharedProject ? (
          <SharedProjectView payload={sharedProject} onExit={exitSharedView} />
        ) : sharedLedger ? (
          <SharedLedgerView payload={sharedLedger} onExit={exitSharedView} />
        ) : !session ? (
          <AuthScreen onAuthenticated={setSession} />
        ) : (
          <LedgerProvider key={dbName} dbName={dbName}>
            <AuthenticatedApp
              session={session}
              onLogout={handleLogout}
              initialQuickAdd={pendingQuickAdd}
              onConsumeQuickAdd={() => setPendingQuickAdd(null)}
              onPreviewSharedLedger={setSharedLedger}
              onPreviewSharedProject={setSharedProject}
            />
          </LedgerProvider>
        )}
      </main>
    </div>
  );
}
