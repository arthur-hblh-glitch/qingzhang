import {
  ChevronRight,
  Copy,
  Database,
  Download,
  Eraser,
  FileSpreadsheet,
  FolderKanban,
  Info,
  KeyRound,
  LogOut,
  Repeat,
  Share,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tags,
  Trash2,
  Upload,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ModalSheet } from '../components/ModalSheet';
import { useLedger } from '../context/LedgerContext';
import { APP_VERSION, CHANGELOG } from '../data/changelog';
import { changeLocalPassword, type AuthSession } from '../storage/auth';
import {
  exportTransactionsToCsv,
  serializeSnapshot,
  triggerFileDownload,
} from '../utils/exportImport';
import { formatDateTime, getTodayString } from '../utils/format';

interface SettingsPageProps {
  session: AuthSession;
  onLogout: () => void;
  onOpenCategories: () => void;
  onOpenRecurring: () => void;
  onOpenProjects: () => void;
  onOpenShare: () => void;
}

export function SettingsPage({
  session,
  onLogout,
  onOpenCategories,
  onOpenRecurring,
  onOpenProjects,
  onOpenShare,
}: SettingsPageProps) {
  const {
    categories,
    accounts,
    transactions,
    templates,
    recurringRules,
    projects,
    budget,
    settings,
    sampleTxCount,
    sampleProjectCount,
    markBackedUp,
    importJsonBackup,
    importCsvData,
    loadSampleData,
    clearSampleData,
    resetAllData,
    showToast,
  } = useLedger();

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [shortcutModalOpen, setShortcutModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');

  const isStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  }, []);

  const handleExportJson = async () => {
    const json = serializeSnapshot({
      categories,
      accounts,
      transactions,
      templates,
      recurringRules,
      projects,
      budget,
      settings,
    });
    triggerFileDownload(json, `轻账备份-${getTodayString()}.json`, 'application/json;charset=utf-8');
    await markBackedUp();
    showToast('已导出 JSON 完整备份', 'success');
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(transactions, categories, accounts);
    triggerFileDownload(csv, `轻账明细-${getTodayString()}.csv`, 'text/csv;charset=utf-8');
    showToast('已导出 CSV 表格（支持 Excel / Numbers）', 'success');
  };

  const handleJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm('导入 JSON 备份将覆盖当前本机全部账单、分类、账户和预算，确定继续吗？')) {
      return;
    }
    try {
      const text = await file.text();
      const { count } = await importJsonBackup(text);
      showToast(`已恢复备份，共 ${count} 笔账单`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入 JSON 失败', 'error');
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const { source, imported, skipped, duplicates } = await importCsvData(buffer);
      const sourceLabel =
        source === 'wechat' ? '微信账单' : source === 'alipay' ? '支付宝账单' : 'CSV 账单';
      const extras = [
        duplicates > 0 ? `去重 ${duplicates} 笔` : '',
        skipped > 0 ? `跳过 ${skipped} 行` : '',
      ]
        .filter(Boolean)
        .join('，');
      showToast(
        extras ? `${sourceLabel}导入 ${imported} 笔（${extras}）` : `${sourceLabel}已导入 ${imported} 笔`,
        imported > 0 ? 'success' : 'error',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入 CSV 失败', 'error');
    }
  };

  const handleReset = async () => {
    if (!window.confirm('确定清空当前账号所有账单、专项并恢复默认分类与账户吗？此操作无法撤销。')) return;
    await resetAllData();
  };

  const handleShareApp = async () => {
    const appUrl = window.location.href.split('#')[0];
    if (navigator.share) {
      try {
        await navigator.share({
          title: '轻账 - 个人与专项记账本',
          text: '推荐你用「轻账」，打开即可选游客或注册账号独立记账（离线免费，支持添加到 iPhone 桌面）：',
          url: appUrl,
        });
        return;
      } catch {
        // Cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(appUrl);
      showToast('已复制应用链接，发给好友即可独立使用', 'success');
    } catch {
      showToast('复制失败，请手动分享网址', 'error');
    }
  };

  const handleChangePassword = async () => {
    if (!session.userId) return;
    if (newPwd !== confirmPwd) {
      showToast('两次输入的新密码不一致', 'error');
      return;
    }
    try {
      await changeLocalPassword(session.userId, oldPwd, newPwd);
      showToast('密码已更新', 'success');
      setPwdModalOpen(false);
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '修改密码失败', 'error');
    }
  };

  const totalSampleCount = sampleTxCount + sampleProjectCount;

  return (
    <div className="pb-24 pt-safe">
      <div className="px-4 pt-1 pb-2">
        <h1 className="text-xl font-bold text-gray-900">我的</h1>
      </div>

      <div className="px-4 pt-2 space-y-4">
        {/* Account & local storage status card */}
        <div className="ios-card p-4 space-y-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl hero-gradient text-white flex items-center justify-center shrink-0 text-lg font-bold">
              {session.mode === 'user' ? session.displayName.slice(0, 1).toUpperCase() : <ShieldCheck size={24} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-bold text-gray-900 truncate">
                  {session.mode === 'user' ? session.displayName : '游客模式'}
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                  {session.mode === 'user'
                    ? `@${session.username}`
                    : isStandalone
                      ? '已安装到桌面'
                      : '本地离线'}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {transactions.length} 笔账单 · {projects.length} 个专项 · {accounts.length} 个账户
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                独立本机存储 · 上次备份：{formatDateTime(settings.lastBackupAt)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-gray-100 text-gray-800 text-xs font-semibold active:bg-gray-200 cursor-pointer"
            >
              <LogOut size={14} />
              <span>{session.mode === 'user' ? '切换账号 / 退出' : '登录 / 注册账号'}</span>
            </button>
            {session.mode === 'user' && (
              <button
                type="button"
                onClick={() => setPwdModalOpen(true)}
                className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold active:bg-gray-200 cursor-pointer"
              >
                <KeyRound size={14} />
                <span>改密码</span>
              </button>
            )}
          </div>
        </div>

        {/* iOS install guide banner */}
        {!isStandalone && (
          <button
            type="button"
            onClick={() => setInstallGuideOpen(true)}
            className="w-full ios-card p-3.5 flex items-center gap-3 text-left border border-teal-200/70 bg-teal-50/50 active:bg-teal-50 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Smartphone size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-teal-900">添加到 iPhone 主屏幕</div>
              <div className="text-xs text-teal-700/80">获得独立桌面图标、全屏体验与更稳的本地存储</div>
            </div>
            <ChevronRight size={16} className="text-teal-600 shrink-0" />
          </button>
        )}

        {/* Group 1: Ledger tools */}
        <div className="ios-card divide-y divide-gray-100 overflow-hidden">
          <MenuItem
            icon={<FolderKanban size={18} className="text-amber-600" />}
            bg="bg-amber-50"
            title="专项账本"
            subtitle={projects.length > 0 ? `${projects.length} 个` : '装修、旅行等清单'}
            onClick={onOpenProjects}
          />
          <MenuItem
            icon={<Tags size={18} className="text-orange-500" />}
            bg="bg-orange-50"
            title="收支分类"
            subtitle={`${categories.length} 个分类`}
            onClick={onOpenCategories}
          />
          <MenuItem
            icon={<Repeat size={18} className="text-violet-600" />}
            bg="bg-violet-50"
            title="周期账单与模板"
            subtitle={`${recurringRules.length} 条定期 · ${templates.length} 个模板`}
            onClick={onOpenRecurring}
          />
          <MenuItem
            icon={<Share2 size={18} className="text-teal-600" />}
            bg="bg-teal-50"
            title="分享月度账单"
            subtitle="只读链接 / 长图 / 文字"
            onClick={onOpenShare}
          />
          <MenuItem
            icon={<UserPlus size={18} className="text-cyan-600" />}
            bg="bg-cyan-50"
            title="分享应用给好友"
            subtitle="各自独立记账，互不干扰"
            onClick={() => void handleShareApp()}
          />
        </div>

        {/* Group 2: Backup & Import/Export */}
        <div>
          <div className="text-xs font-medium text-gray-400 px-2 mb-1.5">数据与备份</div>
          <div className="ios-card divide-y divide-gray-100 overflow-hidden">
            <MenuItem
              icon={<Download size={18} className="text-blue-600" />}
              bg="bg-blue-50"
              title="导出备份（JSON）"
              subtitle="完整数据，换机恢复用"
              onClick={() => void handleExportJson()}
            />
            <MenuItem
              icon={<Upload size={18} className="text-indigo-600" />}
              bg="bg-indigo-50"
              title="恢复备份（JSON）"
              subtitle="覆盖当前账号数据"
              onClick={() => jsonInputRef.current?.click()}
            />
            <MenuItem
              icon={<FileSpreadsheet size={18} className="text-emerald-600" />}
              bg="bg-emerald-50"
              title="导出表格（CSV）"
              subtitle="Excel / Numbers 可直接打开"
              onClick={handleExportCsv}
            />
            <MenuItem
              icon={<Database size={18} className="text-purple-600" />}
              bg="bg-purple-50"
              title="导入微信 / 支付宝 / CSV"
              subtitle="自动识别格式、智能分类与去重"
              onClick={() => csvInputRef.current?.click()}
            />
          </div>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleJsonFile(e)}
          />
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => void handleCsvFile(e)}
          />
        </div>

        {/* Group 3: Advanced & Demo */}
        <div>
          <div className="text-xs font-medium text-gray-400 px-2 mb-1.5">更多</div>
          <div className="ios-card divide-y divide-gray-100 overflow-hidden">
            <MenuItem
              icon={<Zap size={18} className="text-amber-500" />}
              bg="bg-amber-50"
              title="iOS 快捷指令记账"
              subtitle="轻点背面一键拉起"
              onClick={() => setShortcutModalOpen(true)}
            />
            <MenuItem
              icon={<Sparkles size={18} className="text-amber-500" />}
              bg="bg-amber-50"
              title="载入示例账单"
              subtitle="体验统计图表"
              onClick={() => void loadSampleData()}
            />
            <MenuItem
              icon={<Eraser size={18} className={totalSampleCount > 0 ? 'text-orange-600' : 'text-gray-400'} />}
              bg={totalSampleCount > 0 ? 'bg-orange-50' : 'bg-gray-100'}
              title="清除示例账单"
              subtitle={totalSampleCount > 0 ? `共 ${totalSampleCount} 条示例（保留真实记录）` : '暂无示例数据'}
              onClick={() => void clearSampleData()}
            />
            <MenuItem
              icon={<Trash2 size={18} className="text-rose-500" />}
              bg="bg-rose-50"
              title="清空全部数据"
              subtitle="重置当前账号"
              danger
              onClick={() => void handleReset()}
            />
          </div>
        </div>

        {/* Group 4: About */}
        <div className="ios-card overflow-hidden">
          <MenuItem
            icon={<Info size={18} className="text-teal-600" />}
            bg="bg-teal-50"
            title="关于轻账"
            subtitle={`当前版本 v${APP_VERSION} · 查看全部版本更新记录`}
            onClick={() => setAboutModalOpen(true)}
          />
        </div>

        <p className="text-center text-[11px] text-gray-400 px-4">
          轻账 v{APP_VERSION} · 建议定期导出 JSON 备份存到 iCloud 云盘，以防换机或清理浏览器数据。
        </p>
      </div>

      {/* iOS Install Guide Modal */}
      <ModalSheet
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        title="如何安装到 iPhone 主屏幕"
      >
        <div className="space-y-4 text-sm text-gray-700">
          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <p>
              使用 iPhone 自带的 <strong>Safari 浏览器</strong> 打开部署后的 HTTPS 网址（不要在微信内置浏览器中操作）。
            </p>
          </div>
          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <p className="flex items-center flex-wrap gap-1">
              <span>点击底部工具栏中间的</span>
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gray-100 text-blue-600 font-medium text-xs">
                <Share size={12} /> 分享
              </span>
              <span>按钮。</span>
            </p>
          </div>
          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <p>
              向上滑动菜单，选择 <strong>「添加到主屏幕」</strong>，再点右上角 <strong>「添加」</strong> 即可。
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-500">
            提示：添加后请始终从桌面图标打开记账。iOS 为主屏幕应用与 Safari 标签页分别维护独立的本地存储空间，若需迁移数据可使用「导出 JSON / 导入 JSON」。
          </div>
        </div>
      </ModalSheet>

      {/* iOS Shortcuts Quick-Add Modal */}
      <ModalSheet
        open={shortcutModalOpen}
        onClose={() => setShortcutModalOpen(false)}
        title="iOS 快捷指令极速记账"
      >
        <div className="space-y-3 text-xs text-gray-600 leading-relaxed">
          <p>
            轻账支持通过 URL Hash 参数自动打开并预填记账面板，可在 iPhone「快捷指令」中配置「轻点背面两下 → 打开 URL」实现 1 秒记账：
          </p>
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 font-mono text-[11px] text-gray-700 break-all">
            {`${typeof window !== 'undefined' ? window.location.href.split('#')[0] : 'https://你的域名/'}#add?type=expense&amount=18&cat=饮品零食&note=美式咖啡`}
          </div>
          <p className="text-gray-500">
            支持参数（均可选）：<code>type</code>（expense/income/transfer）、<code>amount</code>、<code>cat</code>（分类名）、<code>account</code>（账户名）、<code>note</code>。
          </p>
          <button
            type="button"
            onClick={async () => {
              const base = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';
              const url = `${base}#add?type=expense&amount=18&cat=饮品零食&note=美式咖啡`;
              try {
                await navigator.clipboard.writeText(url);
                showToast('已复制示例链接', 'success');
              } catch {
                showToast('请手动长按复制上方链接', 'error');
              }
            }}
            className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl hero-gradient text-white text-sm font-semibold cursor-pointer"
          >
            <Copy size={15} />
            <span>复制示例链接</span>
          </button>
        </div>
      </ModalSheet>

      {/* About & Changelog Modal */}
      <ModalSheet
        open={aboutModalOpen}
        onClose={() => setAboutModalOpen(false)}
        title="关于轻账"
        maxHeightClass="max-h-[88dvh]"
        footer={
          <button
            type="button"
            onClick={() => setAboutModalOpen(false)}
            className="w-full py-3 rounded-xl bg-gray-900 text-white text-sm font-semibold active:opacity-90 cursor-pointer"
          >
            知道了
          </button>
        }
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-gray-50 p-4 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl hero-gradient text-white text-2xl font-extrabold flex items-center justify-center shrink-0 shadow-sm">
              ¥
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-gray-900">轻账</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 tabular-nums">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                本地离线优先 · iPhone 个人与专项记账 PWA
              </p>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-gray-500 mb-2.5 px-0.5">
              版本更新记录（共 {CHANGELOG.length} 个版本）
            </div>
            <div className="space-y-2.5">
              {CHANGELOG.map((rel, idx) => (
                <div
                  key={rel.version}
                  className={`rounded-2xl border p-3.5 ${
                    idx === 0
                      ? 'border-teal-200 bg-teal-50/40'
                      : 'border-gray-100 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-bold text-gray-900 tabular-nums">
                        v{rel.version}
                      </span>
                      {idx === 0 && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-teal-600 text-white">
                          当前
                        </span>
                      )}
                      <span className="text-xs font-medium text-gray-600 truncate">
                        {rel.summary}
                      </span>
                    </div>
                    <span className="text-[11px] text-gray-400 tabular-nums shrink-0">
                      {rel.date}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-gray-600 leading-relaxed list-disc pl-4">
                    {rel.changes.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </ModalSheet>

      {/* Change Password Modal */}
      <ModalSheet
        open={pwdModalOpen}
        onClose={() => {
          setPwdModalOpen(false);
          setOldPwd('');
          setNewPwd('');
          setConfirmPwd('');
        }}
        title="修改密码"
      >
        <div className="space-y-3">
          <input
            type="password"
            value={oldPwd}
            onChange={(e) => setOldPwd(e.target.value)}
            placeholder="当前密码"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:bg-white"
          />
          <input
            type="password"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            placeholder="新密码（至少 4 位）"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:bg-white"
          />
          <input
            type="password"
            value={confirmPwd}
            onChange={(e) => setConfirmPwd(e.target.value)}
            placeholder="再次输入新密码"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:bg-white"
          />
          <button
            type="button"
            onClick={() => void handleChangePassword()}
            className="w-full py-3 rounded-xl hero-gradient text-white text-sm font-semibold cursor-pointer"
          >
            确认修改
          </button>
        </div>
      </ModalSheet>

    </div>
  );
}

interface MenuItemProps {
  icon: React.ReactNode;
  bg: string;
  title: string;
  subtitle?: string;
  danger?: boolean;
  onClick: () => void;
}

function MenuItem({ icon, bg, title, subtitle, danger, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left active:bg-gray-50 transition-colors cursor-pointer"
    >
      <div className={`w-9 h-9 rounded-xl ${bg} flex items-center justify-center shrink-0`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className={`text-[15px] font-medium ${danger ? 'text-rose-600' : 'text-gray-900'}`}>
          {title}
        </div>
        {subtitle && <div className="text-xs text-gray-400 truncate mt-0.5">{subtitle}</div>}
      </div>
      <ChevronRight size={16} className="text-gray-300 shrink-0" />
    </button>
  );
}
