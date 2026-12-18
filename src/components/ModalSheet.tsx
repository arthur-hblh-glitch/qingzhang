import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  headerRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  maxHeightClass?: string;
  noPadding?: boolean;
}

export function ModalSheet({
  open,
  onClose,
  title,
  headerRight,
  footer,
  children,
  maxHeightClass = 'max-h-[90dvh]',
  noPadding = false,
}: ModalSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative w-full max-w-[480px] bg-white rounded-t-[26px] shadow-2xl flex flex-col ${maxHeightClass} animate-sheet-up pb-safe overflow-hidden`}
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-gray-300" />
        </div>
        {(title || headerRight) && (
          <div className="flex items-center justify-between px-5 py-2.5 border-b border-gray-100 shrink-0">
            <h2 className="text-[17px] font-semibold text-gray-900">{title}</h2>
            <div className="flex items-center gap-2">
              {headerRight}
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center active:bg-gray-200 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>
        )}
        <div className={`overflow-y-auto flex-1 min-h-0 ${noPadding ? '' : 'px-5 py-4'}`}>{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-gray-100 bg-white px-5 py-3">{footer}</div>
        )}
      </div>
    </div>
  );
}
