import LZString from 'lz-string';
import type { ProjectBook, ProjectItemStatus } from '../types/ledger';
import { formatMoney } from './format';
import {
  computeProjectSummary,
  formatQuantitySpec,
  getItemPaidCents,
  getItemPendingCents,
  STATUS_LABELS,
} from './projects';

export const PROJECT_SHARE_HASH_PREFIX = '#share-project=';
export const MAX_PROJECT_SHARE_URL_LENGTH = 6000;

export interface SharedProjectItem {
  name: string;
  stage: string;
  quantity?: number;
  unit?: string;
  unitPriceCents?: number;
  amountCents: number;
  paidCents?: number;
  status: ProjectItemStatus;
  vendor?: string;
  date: string;
  note: string;
}

export interface SharedProjectPayload {
  v: 1;
  name: string;
  color: string;
  icon: string;
  currency: string;
  budgetCents: number;
  totalCents: number;
  paidCents: number;
  pendingCents: number;
  note?: string;
  createdAt: number;
  includeDetails: boolean;
  stages: string[];
  stageTotals: Array<{ stage: string; totalCents: number; paidCents: number; count: number }>;
  items: SharedProjectItem[];
}

export interface ProjectShareOptions {
  currency: string;
  includeDetails: boolean;
  hideVendor: boolean;
  hideNotes: boolean;
  hidePending: boolean;
}

const STATUS_TO_CODE: Record<ProjectItemStatus, number> = { paid: 0, deposit: 1, pending: 2 };
const CODE_TO_STATUS: ProjectItemStatus[] = ['paid', 'deposit', 'pending'];

export function buildSharedProjectPayload(
  project: ProjectBook,
  options: ProjectShareOptions,
): SharedProjectPayload {
  const filteredItems = options.hidePending
    ? project.items.filter((i) => i.status !== 'pending')
    : project.items;
  const scopedBook: ProjectBook = { ...project, items: filteredItems };
  const summary = computeProjectSummary(scopedBook);

  const stageTotals = summary.byStage.filter((s) => s.count > 0);
  const stages = stageTotals.map((s) => s.stage);

  const items: SharedProjectItem[] = options.includeDetails
    ? [...filteredItems]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
        .map((item) => ({
          name: item.name,
          stage: item.stage,
          quantity: item.quantity,
          unit: item.unit,
          unitPriceCents: item.unitPriceCents,
          amountCents: item.amountCents,
          paidCents: item.status === 'deposit' ? getItemPaidCents(item) : undefined,
          status: item.status,
          vendor: options.hideVendor ? undefined : item.vendor,
          date: item.date,
          note: options.hideNotes ? '' : item.note,
        }))
    : [];

  return {
    v: 1,
    name: project.name,
    color: project.color,
    icon: project.icon,
    currency: options.currency,
    budgetCents: project.budgetCents,
    totalCents: summary.totalCents,
    paidCents: summary.paidCents,
    pendingCents: summary.pendingCents,
    note: options.hideNotes ? undefined : project.note,
    createdAt: Date.now(),
    includeDetails: options.includeDetails,
    stages,
    stageTotals,
    items,
  };
}

export function encodeSharedProject(payload: SharedProjectPayload): string {
  const compact = [
    payload.v,
    payload.name,
    payload.color,
    payload.icon,
    payload.currency,
    payload.budgetCents,
    payload.totalCents,
    payload.paidCents,
    payload.pendingCents,
    payload.note ?? '',
    payload.createdAt,
    payload.includeDetails ? 1 : 0,
    payload.stageTotals.map((s) => [s.stage, s.totalCents, s.paidCents, s.count]),
    payload.items.map((i) => [
      i.name,
      i.stage,
      i.quantity ?? 0,
      i.unit ?? '',
      i.unitPriceCents ?? 0,
      i.amountCents,
      i.paidCents ?? 0,
      STATUS_TO_CODE[i.status],
      i.vendor ?? '',
      i.date,
      i.note,
    ]),
  ];
  return LZString.compressToEncodedURIComponent(JSON.stringify(compact));
}

export function decodeSharedProject(encoded: string): SharedProjectPayload | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const arr = JSON.parse(json);
    if (!Array.isArray(arr) || arr[0] !== 1) return null;

    const stageTotals = (arr[12] as Array<[string, number, number, number]>).map(
      ([stage, totalCents, paidCents, count]) => ({ stage, totalCents, paidCents, count }),
    );
    const items: SharedProjectItem[] = (
      arr[13] as Array<[string, string, number, string, number, number, number, number, string, string, string]>
    ).map(
      ([name, stage, quantity, unit, unitPriceCents, amountCents, paidCents, statusCode, vendor, date, note]) => ({
        name,
        stage,
        quantity: quantity > 0 ? quantity : undefined,
        unit: unit || undefined,
        unitPriceCents: unitPriceCents > 0 ? unitPriceCents : undefined,
        amountCents,
        paidCents: paidCents > 0 ? paidCents : undefined,
        status: CODE_TO_STATUS[statusCode] ?? 'paid',
        vendor: vendor || undefined,
        date,
        note: note || '',
      }),
    );

    return {
      v: 1,
      name: String(arr[1] ?? '专项账单'),
      color: String(arr[2] ?? '#D97706'),
      icon: String(arr[3] ?? 'home'),
      currency: String(arr[4] ?? '¥'),
      budgetCents: Number(arr[5] ?? 0),
      totalCents: Number(arr[6] ?? 0),
      paidCents: Number(arr[7] ?? 0),
      pendingCents: Number(arr[8] ?? 0),
      note: arr[9] ? String(arr[9]) : undefined,
      createdAt: Number(arr[10] ?? Date.now()),
      includeDetails: arr[11] === 1,
      stages: stageTotals.map((s) => s.stage),
      stageTotals,
      items,
    };
  } catch {
    return null;
  }
}

export function buildProjectShareUrl(payload: SharedProjectPayload, baseHref?: string): string {
  const encoded = encodeSharedProject(payload);
  const href = baseHref ?? (typeof window !== 'undefined' ? window.location.href : 'https://example.com/');
  const cleanBase = href.split('#')[0];
  return `${cleanBase}${PROJECT_SHARE_HASH_PREFIX}${encoded}`;
}

export function extractSharedProjectFromHash(hash: string): SharedProjectPayload | null {
  const trimmed = hash.trim();
  if (!trimmed.startsWith(PROJECT_SHARE_HASH_PREFIX)) return null;
  return decodeSharedProject(trimmed.slice(PROJECT_SHARE_HASH_PREFIX.length));
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function renderProjectShareCardPng(
  payload: SharedProjectPayload,
): Promise<{ blob: Blob; dataUrl: string }> {
  const width = 750;
  const pad = 40;
  const cardW = width - pad * 2;
  const stages = payload.stageTotals.slice(0, 8);
  const previewItems = payload.includeDetails ? payload.items.slice(0, 15) : [];

  const headerH = payload.budgetCents > 0 ? 320 : 285;
  const stageH = stages.length > 0 ? 78 + stages.length * 60 + 18 : 110;
  const itemH = previewItems.length > 0 ? 78 + previewItems.length * 64 + 24 : 0;
  const footerH = 84;
  const height = pad + headerH + 24 + stageH + (itemH > 0 ? 24 + itemH : 0) + footerH;

  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化图片画布');
  ctx.scale(scale, scale);

  const fontSans = '-apple-system, BlinkMacSystemFont, "PingFang SC", "SF Pro Text", "Microsoft YaHei", sans-serif';
  const c = payload.currency;
  const accent = /^#[0-9a-fA-F]{6}$/.test(payload.color) ? payload.color : '#D97706';

  ctx.fillStyle = '#F2F2F7';
  ctx.fillRect(0, 0, width, height);

  // Hero card
  drawRoundedRect(ctx, pad, pad, cardW, headerH, 32);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.save();
  drawRoundedRect(ctx, pad, pad, cardW, headerH, 32);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.beginPath();
  ctx.arc(pad + cardW - 40, pad + headerH - 20, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(pad + cardW - 60, pad + 30, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = `500 24px ${fontSans}`;
  ctx.fillText('轻账 · 专项花费清单', pad + 36, pad + 54);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 36px ${fontSans}`;
  const titleText = payload.name.length > 14 ? `${payload.name.slice(0, 13)}…` : payload.name;
  ctx.fillText(titleText, pad + 36, pad + 104);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = `400 22px ${fontSans}`;
  const totalCount = payload.stageTotals.reduce((acc, s) => acc + s.count, 0);
  ctx.fillText(`总花费（共 ${totalCount} 项）`, pad + 36, pad + 148);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 52px ${fontSans}`;
  ctx.fillText(formatMoney(payload.totalCents, c), pad + 36, pad + 204);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `500 23px ${fontSans}`;
  ctx.fillText(`已付 ${formatMoney(payload.paidCents, c)}`, pad + 36, pad + 252);
  ctx.fillText(`待付/尾款 ${formatMoney(payload.pendingCents, c)}`, pad + 310, pad + 252);

  if (payload.budgetCents > 0) {
    const ratio = payload.totalCents / payload.budgetCents;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `400 20px ${fontSans}`;
    ctx.fillText(
      `总预算 ${formatMoney(payload.budgetCents, c)}（已占 ${Math.round(ratio * 100)}%）`,
      pad + 36,
      pad + 290,
    );
    drawRoundedRect(ctx, pad + 36, pad + 300, cardW - 72, 10, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();
    drawRoundedRect(ctx, pad + 36, pad + 300, Math.max(10, (cardW - 72) * Math.min(1, ratio)), 10, 5);
    ctx.fillStyle = ratio > 1 ? '#FCA5A5' : '#FFFFFF';
    ctx.fill();
  }

  // Stage breakdown card
  let y = pad + headerH + 24;
  drawRoundedRect(ctx, pad, y, cardW, stageH, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.font = `600 28px ${fontSans}`;
  ctx.fillText('各阶段花费汇总', pad + 32, y + 52);

  if (stages.length === 0) {
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `400 24px ${fontSans}`;
    ctx.fillText('暂无花费记录', pad + 32, y + 92);
  } else {
    let sy = y + 92;
    for (const st of stages) {
      const ratio = payload.totalCents > 0 ? st.totalCents / payload.totalCents : 0;
      ctx.fillStyle = '#1F2937';
      ctx.font = `500 23px ${fontSans}`;
      ctx.fillText(`${st.stage}  ${Math.round(ratio * 100)}% · ${st.count}项`, pad + 32, sy + 6);

      ctx.fillStyle = '#111827';
      ctx.font = `600 23px ${fontSans}`;
      ctx.textAlign = 'right';
      ctx.fillText(formatMoney(st.totalCents, c), pad + cardW - 32, sy + 6);
      ctx.textAlign = 'left';

      const barW = cardW - 64;
      drawRoundedRect(ctx, pad + 32, sy + 18, barW, 9, 4.5);
      ctx.fillStyle = '#F3F4F6';
      ctx.fill();
      drawRoundedRect(ctx, pad + 32, sy + 18, Math.max(10, barW * ratio), 9, 4.5);
      ctx.fillStyle = accent;
      ctx.fill();
      sy += 60;
    }
  }
  y += stageH;

  // Items card
  if (previewItems.length > 0) {
    y += 24;
    drawRoundedRect(ctx, pad, y, cardW, itemH, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.font = `600 28px ${fontSans}`;
    ctx.fillText(
      payload.items.length > previewItems.length
        ? `花费明细（显示前 ${previewItems.length} / ${payload.items.length} 项）`
        : `花费明细（共 ${payload.items.length} 项）`,
      pad + 32,
      y + 52,
    );

    let iy = y + 96;
    for (const item of previewItems) {
      const spec = formatQuantitySpec(
        {
          id: '',
          createdAt: 0,
          updatedAt: 0,
          ...item,
        },
        c,
      );
      const sub = [item.stage, spec, item.vendor, item.date.slice(5)].filter(Boolean).join(' · ');
      const title = item.name.length > 18 ? `${item.name.slice(0, 17)}…` : item.name;
      const badge = STATUS_LABELS[item.status];

      ctx.fillStyle = '#111827';
      ctx.font = `500 22px ${fontSans}`;
      ctx.fillText(`${title}  [${badge}]`, pad + 32, iy + 2);

      if (sub) {
        ctx.fillStyle = '#6B7280';
        ctx.font = `400 18px ${fontSans}`;
        const truncated = sub.length > 34 ? `${sub.slice(0, 33)}…` : sub;
        ctx.fillText(truncated, pad + 32, iy + 26);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#111827';
      ctx.font = `600 22px ${fontSans}`;
      ctx.fillText(formatMoney(item.amountCents, c), pad + cardW - 32, iy + 4);
      if (item.status === 'deposit') {
        const pending = getItemPendingCents({ id: '', createdAt: 0, updatedAt: 0, ...item });
        ctx.fillStyle = '#D97706';
        ctx.font = `400 16px ${fontSans}`;
        ctx.fillText(`待付 ${formatMoney(pending, c)}`, pad + cardW - 32, iy + 24);
      }
      ctx.textAlign = 'left';
      iy += 64;
    }
    y += itemH;
  }

  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 20px ${fontSans}`;
  ctx.textAlign = 'center';
  const genDate = new Date(payload.createdAt).toLocaleDateString('zh-CN');
  ctx.fillText(`生成于 ${genDate} · 轻账 PWA（只读分享快照）`, width / 2, y + 50);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('生成 PNG 失败'))), 'image/png');
  });
  return { blob, dataUrl };
}
