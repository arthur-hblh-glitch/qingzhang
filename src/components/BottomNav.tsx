import { PieChart, Plus, ReceiptText, Settings, Wallet } from 'lucide-react';
import type { TabKey } from '../types/ledger';

interface BottomNavProps {
  activeTab: TabKey;
  onSelect: (tab: TabKey) => void;
  onAdd: () => void;
}

const LEFT_TABS: Array<{ key: TabKey; label: string; icon: typeof ReceiptText }> = [
  { key: 'ledger', label: '明细', icon: ReceiptText },
  { key: 'stats', label: '统计', icon: PieChart },
];

const RIGHT_TABS: Array<{ key: TabKey; label: string; icon: typeof Wallet }> = [
  { key: 'assets', label: '资产', icon: Wallet },
  { key: 'settings', label: '我的', icon: Settings },
];

export function BottomNav({ activeTab, onSelect, onAdd }: BottomNavProps) {
  const renderTab = (tab: { key: TabKey; label: string; icon: typeof ReceiptText }) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.key || (tab.key === 'ledger' && activeTab === 'projects');
    return (
      <button
        key={tab.key}
        type="button"
        onClick={() => onSelect(tab.key)}
        aria-label={tab.label}
        aria-current={isActive ? 'page' : undefined}
        className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2 transition-colors cursor-pointer ${
          isActive ? 'text-teal-700' : 'text-gray-400 active:text-gray-600'
        }`}
      >
        <Icon size={22} strokeWidth={isActive ? 2.3 : 1.8} />
        <span className={`text-[11px] leading-tight ${isActive ? 'font-semibold' : 'font-medium'}`}>
          {tab.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="主导航"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 ios-glass border-t border-black/6 pb-safe"
    >
      <div className="flex items-center justify-between h-15 px-2">
        {LEFT_TABS.map(renderTab)}

        <div className="flex items-center justify-center w-16 -mt-5">
          <button
            type="button"
            onClick={onAdd}
            aria-label={activeTab === 'projects' ? '新建专项或添加花费' : '记一笔'}
            className="w-13 h-13 rounded-full hero-gradient text-white shadow-lg shadow-teal-700/30 flex items-center justify-center active:scale-92 transition-transform cursor-pointer ring-4 ring-white"
          >
            <Plus size={28} strokeWidth={2.5} />
          </button>
        </div>

        {RIGHT_TABS.map(renderTab)}
      </div>
    </nav>
  );
}
