import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Download,
  FolderKanban,
  Link2,
  Plus,
  Search,
  Settings2,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState, useImperativeHandle, type Ref } from 'react';
import { ProjectFormModal } from '../components/ProjectFormModal';
import { ProjectItemModal } from '../components/ProjectItemModal';
import { ProjectShareModal } from '../components/ProjectShareModal';
import { useLedger } from '../context/LedgerContext';
import type { ProjectBook, ProjectItem, ProjectItemStatus, ProjectTemplateKey } from '../types/ledger';
import { linkedIds } from '../utils/payments';
import { triggerFileDownload } from '../utils/exportImport';
import { formatMoney, getTodayString } from '../utils/format';
import { IconBadge } from '../utils/icons';
import {
  computeProjectSummary,
  exportProjectToCsv,
  formatQuantitySpec,
  getItemPendingCents,
  STATUS_LABELS,
} from '../utils/projects';
import type { SharedProjectPayload } from '../utils/projectShare';

interface ProjectsPageProps {
  actions: Ref<{ add: () => void }>;
  onSwitchToLedger: () => void;
  onPreviewSharedProject?: (payload: SharedProjectPayload) => void;
}

const STATUS_BADGE_CLASS: Record<ProjectItemStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700',
  deposit: 'bg-amber-50 text-amber-700',
  pending: 'bg-rose-50 text-rose-600',
};

export function ProjectsPage({ actions, onSwitchToLedger, onPreviewSharedProject }: ProjectsPageProps) {
  const { projects, settings, loadSampleProject, showToast } = useLedger();

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectBook | null>(null);
  const [initialTemplate, setInitialTemplate] = useState<ProjectTemplateKey>('renovation');
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProjectItem | null>(null);

  const [stageFilter, setStageFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectItemStatus>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const c = settings.currencySymbol;
  const hidden = settings.hideAmounts;

  const activeProject = useMemo(
    () => (activeProjectId ? projects.find((p) => p.id === activeProjectId) ?? null : null),
    [projects, activeProjectId],
  );

  const activeSummary = useMemo(
    () => (activeProject ? computeProjectSummary(activeProject) : null),
    [activeProject],
  );

  const filteredItems = useMemo(() => {
    if (!activeProject) return [];
    const q = query.trim().toLowerCase();
    return [...activeProject.items]
      .filter((item) => {
        if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
        if (statusFilter === 'pending' ? !getItemPendingCents(item) :
          statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (q) {
          return (
            item.name.toLowerCase().includes(q) ||
            item.stage.toLowerCase().includes(q) ||
            (item.vendor ?? '').toLowerCase().includes(q) ||
            item.note.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [activeProject, stageFilter, statusFilter, query]);

  const openCreateProject = (tpl: ProjectTemplateKey = 'renovation') => {
    setEditingProject(null);
    setInitialTemplate(tpl);
    setProjectFormOpen(true);
  };

  const openEditProject = (proj: ProjectBook) => {
    setEditingProject(proj);
    setProjectFormOpen(true);
  };

  const handleExportCsv = (proj: ProjectBook) => {
    const csv = exportProjectToCsv(proj);
    triggerFileDownload(csv, `${proj.name}-花费清单-${getTodayString()}.csv`, 'text/csv;charset=utf-8');
    showToast('已导出 CSV 表格', 'success');
  };

  const add = () => {
    if (!activeProject) return openCreateProject();
    setEditingItem(null);
    setItemModalOpen(true);
  };
  useImperativeHandle(actions, () => ({ add }));

  // Detail view for a selected project
  if (activeProject && activeSummary) {
    const scoped = stageFilter !== 'all' || statusFilter !== 'all' || query.trim() !== '';
    const isOver = activeProject.budgetCents > 0 && activeSummary.budgetRatio > 1;
    const isWarn = activeProject.budgetCents > 0 && !isOver && activeSummary.budgetRatio >= 0.8;

    return (
      <div className="pb-28">
        {/* Hero */}
        <div
          className="pt-safe-hero px-4 pb-6 rounded-b-[28px] text-white shadow-md"
          style={{
            background: `linear-gradient(135deg, ${activeProject.color} 0%, ${activeProject.color}DD 100%)`,
          }}
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setActiveProjectId(null);
                setStageFilter('all');
                setStatusFilter('all');
                setQuery('');
                setSearchOpen(false);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-white/95 bg-black/15 px-3 py-1.5 rounded-full active:bg-black/25 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>专项</span>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="搜索"
                className={`w-8.5 h-8.5 rounded-full flex items-center justify-center cursor-pointer ${
                  searchOpen || query ? 'bg-white text-gray-900' : 'bg-black/15 text-white'
                }`}
              >
                <Search size={15} />
              </button>
              <button
                type="button"
                onClick={() => handleExportCsv(activeProject)}
                aria-label="导出 CSV"
                className="w-8.5 h-8.5 rounded-full bg-black/15 flex items-center justify-center active:bg-black/25 cursor-pointer"
              >
                <Download size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (filteredItems.length === 0) return showToast('当前没有可分享的花费');
                  if (!hidden || window.confirm('分享内容会显示真实金额，继续预览吗？')) setShareModalOpen(true);
                }}
                aria-label="分享清单"
                className="w-8.5 h-8.5 rounded-full bg-black/15 flex items-center justify-center active:bg-black/25 cursor-pointer"
              >
                <Share2 size={15} />
              </button>
              <button
                type="button"
                onClick={() => openEditProject(activeProject)}
                aria-label="编辑专项"
                className="w-8.5 h-8.5 rounded-full bg-black/15 flex items-center justify-center active:bg-black/25 cursor-pointer"
              >
                <Settings2 size={15} />
              </button>
            </div>
          </div>

          <div className="mt-4">
            <h1 className="text-lg font-bold">{activeProject.name}</h1>
            <div className="text-[32px] leading-tight font-bold tabular-nums mt-1">
              {formatMoney(activeSummary.totalCents, c, false, hidden)}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3 border-t border-white/20 text-xs">
              <div>
                <span className="text-white/75">已付</span>
                <div className="font-semibold tabular-nums mt-0.5">
                  {formatMoney(activeSummary.paidCents, c, false, hidden)}
                </div>
              </div>
              <div>
                <span className="text-white/75">待付</span>
                <div className="font-semibold tabular-nums mt-0.5">
                  {formatMoney(activeSummary.pendingCents, c, false, hidden)}
                </div>
              </div>
              <div>
                <span className="text-white/75">{isOver ? '超支' : '预算剩'}</span>
                <div className="font-semibold tabular-nums mt-0.5">
                  {activeProject.budgetCents > 0
                    ? formatMoney(Math.abs(activeSummary.remainingBudgetCents), c, false, hidden)
                    : '不限'}
                </div>
              </div>
            </div>

            {activeProject.budgetCents > 0 && (
              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px] text-white/85 mb-1">
                  <span className="inline-flex items-center gap-1">
                    {(isOver || isWarn) && <AlertTriangle size={12} />}
                    <span>预算 {formatMoney(activeProject.budgetCents, c, false, hidden)}</span>
                  </span>
                  <span className="tabular-nums font-semibold">
                    {Math.round(activeSummary.budgetRatio * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${isOver ? 'bg-rose-300' : 'bg-white'}`}
                    style={{ width: `${Math.min(100, activeSummary.budgetRatio * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible search */}
        {searchOpen && (
          <div className="px-4 pt-3">
            <div className="flex items-center gap-2 bg-white rounded-2xl px-3.5 py-2.5 border border-black/5 shadow-xs">
              <Search size={15} className="text-gray-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜材料、阶段、商家..."
                autoFocus
                className="flex-1 min-w-0 text-sm outline-none bg-transparent"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="text-gray-400 cursor-pointer">
                  <X size={15} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Clean 4-segment status bar */}
        <div className="px-4 pt-3.5">
          <div className="grid grid-cols-4 bg-white p-1 rounded-2xl border border-black/5 shadow-xs">
            {[
              { key: 'all' as const, label: '全部' },
              { key: 'paid' as const, label: '已付' },
              { key: 'deposit' as const, label: '定金' },
              { key: 'pending' as const, label: '未付清' },
            ].map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatusFilter(s.key)}
                className={`py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  statusFilter === s.key ? 'bg-gray-900 text-white shadow-xs' : 'text-gray-500'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Stage filter pills */}
        <div className="px-4 pt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              stageFilter === 'all' ? 'bg-teal-700 text-white' : 'bg-white text-gray-600 border border-black/5'
            }`}
          >
            全阶段 ({activeSummary.itemCount})
          </button>
          {activeSummary.byStage.map((st) => (
            <button
              key={st.stage}
              type="button"
              onClick={() => setStageFilter(stageFilter === st.stage ? 'all' : st.stage)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium tabular-nums cursor-pointer ${
                stageFilter === st.stage
                  ? 'bg-teal-700 text-white'
                  : 'bg-white text-gray-600 border border-black/5'
              }`}
            >
              {st.stage}
              {st.count > 0 && ` · ${hidden ? '**' : `¥${Math.round(st.totalCents / 100)}`}`}
            </button>
          ))}
        </div>

        {/* Items list */}
        <div className="px-4 pt-3.5">
          {filteredItems.length === 0 ? (
            <div className="ios-card px-6 py-12 text-center">
              <p className="text-sm font-medium text-gray-700">
                {activeProject.items.length === 0 ? '还没有花费记录' : '没有符合条件的记录'}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {activeProject.items.length === 0 ? '点击下方按钮记下第一笔花费' : '试试切换阶段或状态'}
              </p>
            </div>
          ) : (
            <div className="ios-card divide-y divide-gray-100 overflow-hidden">
              {filteredItems.map((item) => {
                const spec = hidden ? null : formatQuantitySpec(item, c);
                const pending = getItemPendingCents(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setEditingItem(item);
                      setItemModalOpen(true);
                    }}
                    className="w-full px-4 py-3.5 text-left active:bg-gray-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[15px] font-medium text-gray-900">{item.name}</span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${STATUS_BADGE_CLASS[item.status]}`}>
                            {STATUS_LABELS[item.status]}
                          </span>
                          {linkedIds(item).length > 0 && (
                            <Link2 size={12} className="text-teal-600 shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-gray-400 mt-1">
                          <span className="text-gray-500">{item.stage}</span>
                          {spec && <span className="tabular-nums">· {spec}</span>}
                          {item.vendor && <span>· {item.vendor}</span>}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[16px] font-semibold text-gray-900 tabular-nums">
                          {formatMoney(item.amountCents, c, false, hidden)}
                        </div>
                        {item.status === 'deposit' && pending > 0 && (
                          <div className="text-[11px] text-amber-600 tabular-nums mt-0.5">
                            待付 {formatMoney(pending, c, false, hidden)}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky add button */}
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 w-full max-w-[480px] px-4 pointer-events-none z-20 pb-safe">
          <button
            type="button"
            onClick={add}
            className="pointer-events-auto w-full flex items-center justify-center gap-1.5 py-3.5 rounded-2xl hero-gradient text-white text-sm font-semibold shadow-lg shadow-teal-900/20 active:scale-[0.99] transition-transform cursor-pointer"
          >
            <Plus size={18} />
            <span>添加花费</span>
          </button>
        </div>

        <ProjectItemModal
          open={itemModalOpen}
          onClose={() => setItemModalOpen(false)}
          project={activeProject}
          editing={editingItem}
          defaultStage={stageFilter !== 'all' ? stageFilter : undefined}
        />

        <ProjectFormModal
          open={projectFormOpen}
          onClose={() => setProjectFormOpen(false)}
          editing={editingProject}
          initialTemplate={initialTemplate}
          onDeleted={() => setActiveProjectId(null)}
        />

        {shareModalOpen && <ProjectShareModal
          open
          onClose={() => setShareModalOpen(false)}
          project={scoped ? {
            ...activeProject, items: filteredItems, budgetCents: 0, note: '',
            name: activeProject.name + '（当前筛选）',
          } : activeProject}
          onPreviewShared={onPreviewSharedProject}
        />}
      </div>
    );
  }

  // Overview: list of project books
  return (
    <div className="pb-24">
      <div className="hero-gradient pt-safe-hero px-4 pb-5 rounded-b-[28px] text-white shadow-md shadow-teal-900/10">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex bg-black/18 p-0.5 rounded-full">
            <button
              type="button"
              onClick={onSwitchToLedger}
              className="px-3.5 py-1 rounded-full text-xs font-semibold text-white/85 active:text-white cursor-pointer"
            >
              日常
            </button>
            <button
              type="button"
              className="px-3.5 py-1 rounded-full text-xs font-semibold bg-white text-teal-800 shadow-xs cursor-pointer"
            >
              专项
            </button>
          </div>
          <button
            type="button"
            onClick={() => openCreateProject('renovation')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/18 text-white text-xs font-semibold active:bg-white/25 cursor-pointer"
          >
            <Plus size={15} />
            <span>新建</span>
          </button>
        </div>

        <div className="mt-4">
          <h1 className="text-xl font-bold">专项账本</h1>
          <p className="text-xs text-white/80 mt-0.5">默认独立记账，开启同步后已付款计入日常支出</p>
        </div>
      </div>

      <div className="px-4 pt-4 space-y-3">
        {projects.length === 0 ? (
          <div className="ios-card px-6 py-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <FolderKanban size={24} />
            </div>
            <h2 className="text-base font-semibold text-gray-900 mt-3">还没有专项账本</h2>
            <p className="text-xs text-gray-400 mt-1">支持单价 × 数量自动算总价与分阶段统计</p>
            <div className="flex flex-col gap-2.5 mt-5 max-w-[240px] mx-auto">
              <button
                type="button"
                onClick={() => openCreateProject('renovation')}
                className="w-full py-3 rounded-full hero-gradient text-white text-sm font-semibold shadow-sm active:opacity-90 cursor-pointer"
              >
                新建专项账本
              </button>
              <button
                type="button"
                onClick={async () => {
                  const sample = await loadSampleProject();
                  setActiveProjectId(sample.id);
                }}
                className="w-full inline-flex items-center justify-center gap-1 py-2.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium active:bg-gray-200 cursor-pointer"
              >
                <Sparkles size={13} />
                <span>载入装修示例</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {projects.map((proj) => {
              const s = computeProjectSummary(proj);
              const isOver = proj.budgetCents > 0 && s.budgetRatio > 1;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setActiveProjectId(proj.id)}
                  className="w-full ios-card p-4 text-left active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <IconBadge icon={proj.icon} color={proj.color} size="lg" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-base font-semibold text-gray-900 truncate">
                          {proj.name}
                        </span>
                        <span className="text-xs text-gray-400">{s.itemCount}项</span>
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5 tabular-nums">
                        已付 {formatMoney(s.paidCents, c, false, hidden)}
                        {s.pendingCents > 0 && (
                          <span className="text-amber-600 ml-1.5">
                            待付 {formatMoney(s.pendingCents, c, false, hidden)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-bold text-gray-900 tabular-nums">
                        {formatMoney(s.totalCents, c, false, hidden)}
                      </div>
                      {proj.budgetCents > 0 && (
                        <div className={`text-[11px] tabular-nums ${isOver ? 'text-rose-600 font-semibold' : 'text-gray-400'}`}>
                          {Math.round(s.budgetRatio * 100)}%
                        </div>
                      )}
                    </div>
                    <ChevronRight size={16} className="text-gray-300 shrink-0" />
                  </div>
                  {proj.budgetCents > 0 && (
                    <div className="h-1.5 rounded-full bg-gray-100 mt-3 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, s.budgetRatio * 100)}%`,
                          backgroundColor: isOver ? '#EF4444' : proj.color,
                        }}
                      />
                    </div>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => openCreateProject('custom')}
              className="w-full py-3.5 rounded-2xl border border-dashed border-gray-300 text-xs font-medium text-gray-500 active:bg-white cursor-pointer"
            >
              + 新建其他专项账本
            </button>
          </>
        )}
      </div>

      <ProjectFormModal
        open={projectFormOpen}
        onClose={() => setProjectFormOpen(false)}
        editing={editingProject}
        initialTemplate={initialTemplate}
        onSaved={(saved) => setActiveProjectId(saved.id)}
      />
    </div>
  );
}
