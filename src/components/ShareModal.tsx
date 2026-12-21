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
import type { SharedPayload, Transaction } from '../types/ledger';
import { filterTransactionsByMonth, getEffectiveMonthlyBudget } from '../utils/calculations';
import { triggerFileDownload } from '../utils/exportImport';
import { formatMoney, formatMonthLabel } from '../utils/format';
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
  filtered: Transaction[] | null;
  onPreviewShared?: (payload: SharedPayload) => void;
}

type ShareMode = 'link' | 'image' | 'text';

export function ShareModal({ open, onClose, month, filtered, onPreviewShared }: ShareModalProps) {
  const { transactions, categories, accounts, budget, settings, showToast } = useLedger();
  const [mode, setMode] = useState<ShareMode>('link');
  const [wholeMonth, setWholeMonth] = useState(filtered === null);
  const [title, setTitle] = useState(`${formatMonthLabel(month)}${filtered ? '筛选' : ''}账单`);
  const [includeDetails, setIncludeDetails] = useState(false);
  const [hideAccountNames, setHideAccountNames] = useState(true);
  const [hideNotes, setHideNotes] = useState(true);
  const [includeTransfers, setIncludeTransfers] = useState(false);
  const [image, setImage] = useState<{ dataUrl: string; blob: Blob; payload: object } | null>(null);
  const [rendering, setRendering] = useState(false);

  const scoped = useMemo(() => wholeMonth ? filterTransactionsByMonth(transactions, month) : filtered ?? [],
    [wholeMonth, transactions, month, filtered]);
  const withDetails = includeDetails && mode !== 'text';
  const withTransfers = withDetails && includeTransfers;
  const count = scoped.filter(tx => withTransfers || tx.type !== 'transfer').length;

  const payload = useMemo(
    () =>
      buildSharedPayload(scoped, categories, accounts, {
        title,
        month,
        currency: settings.currencySymbol,
        budgetCents: wholeMonth ? getEffectiveMonthlyBudget(budget, month) : 0,
        includeDetails: withDetails,
        hideAccountNames,
        hideNotes,
        includeTransfers: withTransfers,
      }),
    [
      scoped,
      wholeMonth,
      categories,
      accounts,
      title,
      month,
      settings.currencySymbol,
      budget,
      withDetails,
      hideAccountNames,
      hideNotes,
      withTransfers,
    ],
  );

  const imageState = image?.payload === payload ? image : null;
  const shareUrl = useMemo(() => buildShareUrl(payload), [payload]);
  const shareText = useMemo(() => buildShareTextSummary(payload), [payload]);
  const isUrlTooLong = shareUrl.length > MAX_RECOMMENDED_URL_LENGTH;

  useEffect(() => {
    if (!open || mode !== 'image') return;
    let cancelled = false;
    setRendering(true);
    renderShareCardPng(payload)
      .then((res) => {
        if (!cancelled) setImage({ ...res, payload });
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
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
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
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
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

        {filtered !== null && (
          <div className="grid grid-cols-2 gap-2">
            {[false, true].map(full => (
              <button key={String(full)} type="button" aria-pressed={wholeMonth === full}
                className={`rounded-xl py-2 text-xs font-semibold border ${wholeMonth === full ? 'bg-teal-50 border-teal-600 text-teal-800' : 'border-gray-200 text-gray-600'}`}
                onClick={() => {
                  setWholeMonth(full);
                  setTitle(`${formatMonthLabel(month)}${full ? '' : '筛选'}账单`);
                  setIncludeDetails(false);
                  setHideNotes(true);
                  setHideAccountNames(true);
                  setIncludeTransfers(false);
                }}>
                {full ? '整月全部账户' : '当前筛选'}
              </button>
            ))}
          </div>
        )}
        <div className="rounded-xl bg-teal-50 text-teal-900 text-xs p-3 leading-relaxed">
          <strong>{wholeMonth ? '整月全部账户' : '当前筛选'} · {count} 笔 · {withDetails ? '含明细' : '仅汇总'}</strong>
          <div>支出 {formatMoney(payload.expenseCents, payload.currency)}　收入 {formatMoney(payload.incomeCents, payload.currency)}</div>
          {mode === 'link' && <p>拿到链接的人都能查看这份快照，请核对分享范围。</p>}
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
          {mode !== 'text' && <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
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
                disabled={!includeDetails}
                checked={!includeDetails || hideAccountNames}
                onChange={(e) => setHideAccountNames(e.target.checked)}
                className="accent-teal-600 w-4 h-4 rounded"
              />
              <span>隐藏账户名称</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!includeDetails}
                checked={!includeDetails || hideNotes}
                onChange={(e) => setHideNotes(e.target.checked)}
                className="accent-teal-600 w-4 h-4 rounded"
              />
              <span>隐藏备注内容</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!includeDetails}
                checked={withTransfers}
                onChange={(e) => setIncludeTransfers(e.target.checked)}
                className="accent-teal-600 w-4 h-4 rounded"
              />
              <span>包含转账记录</span>
            </label>
          </div>}
        </div>

        {count === 0 && <p className="text-sm text-center text-gray-600">当前范围没有可分享的收支。转账需开启逐笔明细和转账记录。</p>}
        {/* Content by mode */}
        {count > 0 && mode === 'link' && (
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

        {count > 0 && mode === 'image' && (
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

        {count > 0 && mode === 'text' && (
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
