import {
  AlertTriangle,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Share2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLedger } from '../context/LedgerContext';
import type { SharedPayload } from '../types/ledger';
import { filterTransactionsByMonth, getEffectiveMonthlyBudget } from '../utils/calculations';
import { triggerFileDownload } from '../utils/exportImport';
import { formatMonthLabel } from '../utils/format';
import {
  buildSharedPayload,
  buildShareTextSummary,
  buildShareUrl,
  MAX_RECOMMENDED_URL_LENGTH,
  renderShareCardPng,
} from '../utils/share';
import { ModalSheet } from './ModalSheet';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  month: string;
  onPreviewShared?: (payload: SharedPayload) => void;
}

type ShareMode = 'link' | 'image' | 'text';

export function ShareModal({ open, onClose, month, onPreviewShared }: ShareModalProps) {
  const { transactions, categories, accounts, budget, settings, showToast } = useLedger();
  const [mode, setMode] = useState<ShareMode>('link');
  const [title, setTitle] = useState('');
  const [includeDetails, setIncludeDetails] = useState(true);
  const [hideAccountNames, setHideAccountNames] = useState(true);
  const [hideNotes, setHideNotes] = useState(false);
  const [includeTransfers, setIncludeTransfers] = useState(false);
  const [imageState, setImageState] = useState<{ dataUrl: string; blob: Blob } | null>(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(`${formatMonthLabel(month)}账单`);
      setImageState(null);
    }
  }, [open, month]);

  const monthTxs = useMemo(() => filterTransactionsByMonth(transactions, month), [transactions, month]);

  const payload = useMemo(
    () =>
      buildSharedPayload(monthTxs, categories, accounts, {
        title,
        month,
        currency: settings.currencySymbol,
        budgetCents: getEffectiveMonthlyBudget(budget, month),
        includeDetails,
        hideAccountNames,
        hideNotes,
        includeTransfers,
      }),
    [
      monthTxs,
      categories,
      accounts,
      title,
      month,
      settings.currencySymbol,
      budget,
      includeDetails,
      hideAccountNames,
      hideNotes,
      includeTransfers,
    ],
  );

  const shareUrl = useMemo(() => buildShareUrl(payload), [payload]);
  const shareText = useMemo(() => buildShareTextSummary(payload), [payload]);
  const isUrlTooLong = shareUrl.length > MAX_RECOMMENDED_URL_LENGTH;

  useEffect(() => {
    if (!open || mode !== 'image') return;
    let cancelled = false;
    setRendering(true);
    renderShareCardPng(payload)
      .then((res) => {
        if (!cancelled) setImageState(res);
      })
      .catch(() => {
        if (!cancelled) showToast('生成账单图片失败', 'error');
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, mode, payload, showToast]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已复制${label}`, 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(`已复制${label}`, 'success');
    }
  };

  const handleNativeShareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: payload.title, text: `查看我的${payload.title}`, url: shareUrl });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await copyText(shareUrl, '只读分享链接');
  };

  const handleNativeShareImage = async () => {
    if (!imageState) return;
    const file = new File([imageState.blob], `轻账-${month}.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: payload.title, files: [file] });
        return;
      } catch {
        // Cancelled
      }
    }
    triggerFileDownload(imageState.blob, `轻账-${month}.png`, 'image/png');
    showToast('已开始下载账单图片', 'success');
  };

  return (
    <ModalSheet open={open} onClose={onClose} title="分享账单">
      <div className="space-y-4">
        {/* Mode switcher */}
        <div className="grid grid-cols-3 bg-gray-100 p-1 rounded-xl">
          {[
            { key: 'link' as const, label: '只读链接', icon: Link2 },
            { key: 'image' as const, label: '账单长图', icon: ImageIcon },
            { key: 'text' as const, label: '文字摘要', icon: FileText },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMode(m.key)}
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  mode === m.key ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                }`}
              >
                <Icon size={14} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Title & Privacy options */}
        <div className="rounded-2xl bg-gray-50 p-3.5 space-y-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">账单标题</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={32}
              className="w-full rounded-xl bg-white border border-gray-200 px-3 py-2 text-sm text-gray-900 outline-none focus:border-teal-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDetails}
                onChange={(e) => setIncludeDetails(e.target.checked)}
                className="accent-teal-600 w-4 h-4 rounded"
              />
              <span>包含逐笔明细</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hideAccountNames}
                onChange={(e) => setHideAccountNames(e.target.checked)}
                className="accent-teal-600 w-4 h-4 rounded"
              />
              <span>隐藏账户名称</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hideNotes}
                onChange={(e) => setHideNotes(e.target.checked)}
                className="accent-teal-600 w-4 h-4 rounded"
              />
              <span>隐藏备注内容</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTransfers}
                onChange={(e) => setIncludeTransfers(e.target.checked)}
                className="accent-teal-600 w-4 h-4 rounded"
              />
              <span>包含转账记录</span>
            </label>
          </div>
        </div>

        {/* Content by mode */}
        {mode === 'link' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-gray-200 p-3 bg-white">
              <div className="flex items-start justify-between gap-2 text-xs text-gray-500 mb-1.5">
                <span>离线只读链接（数据压缩编码在链接内，不上传服务器）</span>
                <span className="tabular-nums shrink-0 whitespace-nowrap">{shareUrl.length} 字符</span>
              </div>
              <div className="text-xs text-gray-600 bg-gray-50 rounded-xl p-2.5 break-all max-h-24 overflow-y-auto select-all font-mono">
                {shareUrl}
              </div>
            </div>

            {isUrlTooLong && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 text-amber-800 p-3 text-xs">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>
                  当前账单笔数较多，链接偏长，部分社交软件可能会截断。建议取消勾选「包含逐笔明细」，或改用「账单长图」分享。
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => copyText(shareUrl, '只读分享链接')}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gray-100 text-gray-900 text-sm font-semibold active:bg-gray-200 cursor-pointer"
              >
                <Copy size={16} />
                <span>复制链接</span>
              </button>
              <button
                type="button"
                onClick={handleNativeShareLink}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
              >
                <Share2 size={16} />
                <span>发送给好友</span>
              </button>
            </div>

            {onPreviewShared && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPreviewShared(payload);
                }}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-teal-700 active:opacity-70 cursor-pointer"
              >
                <ExternalLink size={14} />
                <span>预览对方打开的只读页面</span>
              </button>
            )}
          </div>
        )}

        {mode === 'image' && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-gray-100 p-2 flex items-center justify-center min-h-[240px] max-h-[380px] overflow-y-auto">
              {rendering ? (
                <span className="text-sm text-gray-400">正在生成高清账单长图...</span>
              ) : imageState ? (
                <img
                  src={imageState.dataUrl}
                  alt={payload.title}
                  className="w-full rounded-xl shadow-sm"
                />
              ) : (
                <span className="text-sm text-gray-400">未能生成图片</span>
              )}
            </div>
            <p className="text-[11px] text-center text-gray-400">
              iPhone 也可直接长按上方图片存储到相册，或点击下方按钮分享
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!imageState}
                onClick={() => {
                  if (!imageState) return;
                  triggerFileDownload(imageState.blob, `轻账-${month}.png`, 'image/png');
                  showToast('已开始下载图片', 'success');
                }}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gray-100 text-gray-900 text-sm font-semibold active:bg-gray-200 disabled:opacity-50 cursor-pointer"
              >
                <Download size={16} />
                <span>保存图片</span>
              </button>
              <button
                type="button"
                disabled={!imageState}
                onClick={handleNativeShareImage}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Share2 size={16} />
                <span>系统分享</span>
              </button>
            </div>
          </div>
        )}

        {mode === 'text' && (
          <div className="space-y-3">
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-gray-700 bg-gray-50 border border-gray-200 rounded-2xl p-3.5 max-h-64 overflow-y-auto">
              {shareText}
            </pre>
            <button
              type="button"
              onClick={() => copyText(shareText, '文字摘要')}
              className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
            >
              <Copy size={16} />
              <span>复制文字摘要</span>
            </button>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
