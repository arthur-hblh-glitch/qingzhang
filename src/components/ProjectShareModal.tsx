import { formatMoney } from '../utils/format';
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
import type { ProjectBook } from '../types/ledger';
import { triggerFileDownload } from '../utils/exportImport';
import { getTodayString } from '../utils/format';
import { buildProjectShareText } from '../utils/projects';
import {
  buildProjectShareUrl,
  buildSharedProjectPayload,
  MAX_PROJECT_SHARE_URL_LENGTH,
  renderProjectShareCardPng,
  type SharedProjectPayload,
} from '../utils/projectShare';
import { ModalSheet } from './ModalSheet';

interface ProjectShareModalProps {
  open: boolean;
  onClose: () => void;
  project: ProjectBook;
  onPreviewShared?: (payload: SharedProjectPayload) => void;
}

type ShareMode = 'link' | 'image' | 'text';

export function ProjectShareModal({
  open,
  onClose,
  project,
  onPreviewShared,
}: ProjectShareModalProps) {
  const { settings, showToast } = useLedger();
  const [mode, setMode] = useState<ShareMode>('link');
  const [includeDetails, setIncludeDetails] = useState(false);
  const [hideVendor, setHideVendor] = useState(true);
  const [hideNotes, setHideNotes] = useState(true);
  const [hidePending, setHidePending] = useState(false);
  const [image, setImage] = useState<{ dataUrl: string; blob: Blob; payload: object } | null>(null);
  const [rendering, setRendering] = useState(false);

  const c = settings.currencySymbol;

  const payload = useMemo(
    () =>
      buildSharedProjectPayload(project, {
        currency: c,
        includeDetails,
        hideVendor,
        hideNotes,
        hidePending,
      }),
    [project, c, includeDetails, hideVendor, hideNotes, hidePending],
  );

  const imageState = image?.payload === payload ? image : null;
  const shareUrl = useMemo(() => buildProjectShareUrl(payload), [payload]);
  const shareText = useMemo(() => {
    if (!includeDetails) return [
      `【${project.name}】`, `总计 ${formatMoney(payload.totalCents, c)}`,
      `已付 ${formatMoney(payload.paidCents, c)}`, `待付 ${formatMoney(payload.pendingCents, c)}`,
    ].join('\n');
    const filtered: ProjectBook = {
      ...project,
      items: (hidePending ? project.items.filter((i) => i.status !== 'pending') : project.items).map(
        (i) => ({
          ...i,
          vendor: hideVendor ? undefined : i.vendor,
          note: hideNotes ? '' : i.note,
        }),
      ),
    };
    return buildProjectShareText(filtered, c);
  }, [project, c, hidePending, hideVendor, hideNotes, includeDetails, payload]);

  const isUrlTooLong = shareUrl.length > MAX_PROJECT_SHARE_URL_LENGTH;

  useEffect(() => {
    if (!open || mode !== 'image') return;
    let cancelled = false;
    setRendering(true);
    renderProjectShareCardPng(payload)
      .then((res) => {
        if (!cancelled) setImage({ ...res, payload });
      })
      .catch(() => {
        if (!cancelled) showToast('生成专项账单长图失败', 'error');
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
        await navigator.share({
          title: `${project.name} · 专项花费`,
          text: `查看「${project.name}」花费清单（无需登录，只读）`,
          url: shareUrl,
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    await copyText(shareUrl, '专项只读分享链接');
  };

  const handleNativeShareImage = async () => {
    if (!imageState) return;
    const filename = `${project.name}-${getTodayString()}.png`;
    const file = new File([imageState.blob], filename, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: `${project.name} · 专项花费`, files: [file] });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    triggerFileDownload(imageState.blob, filename, 'image/png');
    showToast('已开始下载长图', 'success');
  };

  return (
    <ModalSheet open={open} onClose={onClose} title={`分享「${project.name}」`}>
      <div className="space-y-4">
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

        <p className="rounded-xl bg-teal-50 p-3 text-xs text-teal-900 leading-relaxed">
          {payload.stageTotals.reduce((sum, stage) => sum + stage.count, 0)} 项 · 合计 {formatMoney(payload.totalCents, c)}
          {includeDetails ? ' · 含逐笔明细' : ' · 仅汇总'}
          {mode === 'link' && <span className="block">拿到链接的人都能查看这份快照。</span>}
        </p>
        <div className="rounded-2xl bg-gray-50 p-3.5 grid grid-cols-2 gap-2 text-xs text-gray-700">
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
              checked={hideVendor}
              onChange={(e) => setHideVendor(e.target.checked)}
              className="accent-teal-600 w-4 h-4 rounded"
            />
            <span>隐藏商家/品牌</span>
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
              checked={hidePending}
              onChange={(e) => setHidePending(e.target.checked)}
              className="accent-teal-600 w-4 h-4 rounded"
            />
            <span>隐藏待付项</span>
          </label>
        </div>

        {mode === 'link' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-gray-200 p-3 bg-white">
              <div className="flex items-start justify-between gap-2 text-xs text-gray-500 mb-1.5">
                <span>离线只读链接（对方打开无需登录，不上传服务器）</span>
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
                  条目较多导致链接偏长，建议取消勾选「包含逐笔明细」或改用「账单长图」分享。
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => copyText(shareUrl, '专项只读分享链接')}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gray-100 text-gray-900 text-sm font-semibold active:bg-gray-200 cursor-pointer"
              >
                <Copy size={16} />
                <span>复制链接</span>
              </button>
              <button
                type="button"
                onClick={() => void handleNativeShareLink()}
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
                <span className="text-sm text-gray-400">正在生成高清专项长图...</span>
              ) : imageState ? (
                <img src={imageState.dataUrl} alt={project.name} className="w-full rounded-xl shadow-sm" />
              ) : (
                <span className="text-sm text-gray-400">未能生成图片</span>
              )}
            </div>
            <p className="text-[11px] text-center text-gray-400">
              iPhone 也可长按上方图片存到相册，或点击下方直接分享给家人
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!imageState}
                onClick={() => {
                  if (!imageState) return;
                  triggerFileDownload(imageState.blob, `${project.name}-${getTodayString()}.png`, 'image/png');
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
                onClick={() => void handleNativeShareImage()}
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
              onClick={() => copyText(shareText, '专项文字摘要')}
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
