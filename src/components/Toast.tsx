import { CheckCircle2, AlertCircle } from 'lucide-react';
import type { ToastMessage } from '../context/LedgerContext';

export function Toast({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null;

  return (
    <div
      role="status"
      className="fixed top-4 left-1/2 z-[100] animate-toast-pop pt-safe pointer-events-none"
    >
      <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-gray-900/92 text-white text-sm font-medium shadow-xl backdrop-blur-md whitespace-nowrap">
        {toast.tone === 'success' && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
        {toast.tone === 'error' && <AlertCircle size={16} className="text-rose-400 shrink-0" />}
        <span>{toast.text}</span>
      </div>
    </div>
  );
}
