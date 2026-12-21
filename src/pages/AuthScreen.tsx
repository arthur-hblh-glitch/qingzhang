import { BookOpen, FolderKanban, Eye, EyeOff, Lock, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  enterGuestMode,
  getDbNameForSession,
  loadLocalUsers,
  loginLocalUser,
  registerLocalUser,
  type AuthSession,
  type LocalUser,
} from '../storage/auth';
import { createStorageAdapter, guestStorageAdapter } from '../storage/indexedDbAdapter';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [users] = useState<LocalUser[]>(() => loadLocalUsers());
  const [showForm, setShowForm] = useState(users.length > 0);
  const [mode, setMode] = useState<'login' | 'register'>(() => (loadLocalUsers().length > 0 ? 'login' : 'register'));
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [migrateGuest, setMigrateGuest] = useState(true);
  const [guestCount, setGuestCount] = useState<{ txs: number; projects: number }>({ txs: 0, projects: 0 });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    guestStorageAdapter
      .loadAll()
      .then((d) => {
        if (active) setGuestCount({ txs: d.transactions.length, projects: d.projects.length });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const hasGuestData = guestCount.txs > 0 || guestCount.projects > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const session = await loginLocalUser(username, password);
        onAuthenticated(session);
      } else {
        if (password !== confirmPassword) {
          throw new Error('两次输入的密码不一致');
        }
        const { session } = await registerLocalUser(username, password, displayName);
        if (migrateGuest && hasGuestData) {
          const guestData = await guestStorageAdapter.loadAll();
          const userAdapter = createStorageAdapter(getDbNameForSession(session));
          await userAdapter.replaceAll(guestData);
        }
        onAuthenticated(session);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = () => {
    const session = enterGuestMode();
    onAuthenticated(session);
  };

  return (
    <div className="min-h-dvh bg-[#F2F2F7] flex flex-col">
      {/* Top gradient banner */}
      <div className="hero-gradient pt-safe-hero px-6 pb-14 rounded-b-[36px] text-white text-center shadow-md shadow-teal-900/10">
        <div className="w-16 h-16 rounded-[20px] bg-white text-teal-700 text-3xl font-extrabold flex items-center justify-center mx-auto shadow-lg">
          ¥
        </div>
        <h1 className="text-2xl font-bold tracking-tight mt-3">轻账</h1>
        <p className="text-xs text-white/85 mt-1">日常收支，专项花费，分开记清楚</p>
      </div>

      {/* Form card */}
      <div className="px-5 -mt-8 flex-1 pb-safe">
        <div className="ios-card p-5 space-y-4">
          {!showForm ? (
            <>
              <div className="flex gap-3 items-center py-1">
                <BookOpen size={38} className="rounded-xl p-2 bg-teal-50 text-teal-700" />
                <div><h2 className="font-semibold text-sm">日常账本</h2>
                  <p className="text-xs text-gray-500 mt-1">记录收支，随时查看本月可用预算</p></div>
              </div>
              <div className="flex gap-3 items-center py-1">
                <FolderKanban size={38} className="rounded-xl p-2 bg-amber-50 text-amber-700" />
                <div><h2 className="font-semibold text-sm">专项账本</h2>
                  <p className="text-xs text-gray-500 mt-1">单独管理装修、旅行的预算和付款</p></div>
              </div>
              <button type="button" onClick={handleGuest}
                className="w-full py-3.5 rounded-2xl hero-gradient text-white font-semibold shadow-sm active:opacity-90 cursor-pointer">
                {hasGuestData ? '继续使用游客账本' : '直接开始记账'}
              </button>
              <button type="button" onClick={() => setShowForm(true)}
                className="w-full text-sm text-teal-700 py-2 font-medium cursor-pointer">
                登录或创建本机账号
              </button>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 bg-gray-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                    mode === 'login' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                  }`}
                >
                  账号登录
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                    mode === 'register' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                  }`}
                >
                  注册账号
                </button>
              </div>

              {/* Quick pick existing local users */}
              {mode === 'login' && users.length > 0 && (
                <div>
                  <div className="text-[11px] text-gray-400 mb-1.5">本机已有账号</div>
                  <div className="flex flex-wrap gap-1.5">
                    {users.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setUsername(u.username);
                          setError(null);
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                          username.toLowerCase() === u.username.toLowerCase()
                            ? 'bg-teal-700 text-white'
                            : 'bg-gray-100 text-gray-700 active:bg-gray-200'
                        }`}
                      >
                        {u.displayName}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="用户名（2–20 位中英文或数字）"
                    maxLength={20}
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-3.5 py-3 text-sm outline-none focus:border-teal-500 focus:bg-white"
                  />
                </div>

                {mode === 'register' && (
                  <div className="relative">
                    <UserPlus size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="显示昵称（可选，默认同用户名）"
                      maxLength={16}
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-3.5 py-3 text-sm outline-none focus:border-teal-500 focus:bg-white"
                    />
                  </div>
                )}

                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="密码（至少 4 位）"
                    maxLength={64}
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-10 py-3 text-sm outline-none focus:border-teal-500 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {mode === 'register' && (
                  <>
                    <div className="relative">
                      <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="再次输入密码"
                        maxLength={64}
                        className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-3.5 py-3 text-sm outline-none focus:border-teal-500 focus:bg-white"
                      />
                    </div>
                    {hasGuestData && (
                      <label className="flex items-start gap-2 rounded-xl bg-teal-50/70 p-2.5 text-xs text-teal-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={migrateGuest}
                          onChange={(e) => setMigrateGuest(e.target.checked)}
                          className="accent-teal-600 w-4 h-4 mt-0.5 shrink-0"
                        />
                        <span>
                          将本机已有游客账本数据（{guestCount.txs} 笔账单
                          {guestCount.projects > 0 ? `、${guestCount.projects} 个专项` : ''}
                          ）复制到新账号，之后两份账本独立
                        </span>
                      </label>
                    )}
                  </>
                )}

                {error && (
                  <div className="rounded-xl bg-rose-50 text-rose-600 px-3 py-2 text-xs font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl hero-gradient text-white text-sm font-semibold shadow-sm active:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? '处理中...' : mode === 'login' ? '登录进入' : '注册并进入'}
                </button>
              </form>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-gray-100" />
                <span className="px-3 text-[11px] text-gray-400">或</span>
                <div className="flex-1 border-t border-gray-100" />
              </div>

              <button
                type="button"
                onClick={handleGuest}
                className="w-full py-3 rounded-xl bg-gray-100 text-gray-800 text-sm font-semibold active:bg-gray-200 cursor-pointer"
              >
                游客模式直接使用
                {hasGuestData ? `（保留 ${guestCount.txs} 笔记录）` : ''}
              </button>
            </>
          )}
        </div>

        <div className="flex items-start gap-2 px-2 pt-4 pb-6 text-xs text-gray-600 leading-relaxed">
          <ShieldCheck size={14} className="shrink-0 mt-0.5 text-teal-600" />
          <span>数据只保存在本机，不会自动同步。换机或清理浏览器前，请先到「我的」导出 JSON 备份。</span>
        </div>
      </div>
    </div>
  );
}
