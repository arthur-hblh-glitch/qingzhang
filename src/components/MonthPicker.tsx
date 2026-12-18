import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, shiftMonth } from '../utils/format';

interface MonthPickerProps {
  month: string;
  onChange: (next: string) => void;
  variant?: 'light' | 'dark';
}

export function MonthPicker({ month, onChange, variant = 'dark' }: MonthPickerProps) {
  const isLight = variant === 'light';
  return (
    <div
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-1 ${
        isLight ? 'bg-white/18 text-white' : 'bg-white text-gray-900 shadow-xs border border-black/5'
      }`}
    >
      <button
        type="button"
        onClick={() => onChange(shiftMonth(month, -1))}
        aria-label="上个月"
        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
          isLight ? 'active:bg-white/20' : 'active:bg-gray-100'
        }`}
      >
        <ChevronLeft size={17} />
      </button>
      <span className="text-sm font-semibold px-1.5 tabular-nums min-w-[82px] text-center">
        {formatMonthLabel(month)}
      </span>
      <button
        type="button"
        onClick={() => onChange(shiftMonth(month, 1))}
        aria-label="下个月"
        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
          isLight ? 'active:bg-white/20' : 'active:bg-gray-100'
        }`}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  );
}
