import LZString from 'lz-string';
import type {
  Account,
  Category,
  QuickAddPrefill,
  SharedCategory,
  SharedPayload,
  SharedTransaction,
  Transaction,
  TransactionType,
} from '../types/ledger';
import { computeCategoryStats, computeMonthlySummary } from './calculations';
import { formatMoney, formatMonthLabel } from './format';

export interface ShareOptions {
  title?: string;
  month: string; // YYYY-MM
  currency: string;
  budgetCents: number;
  includeDetails: boolean;
  hideAccountNames: boolean;
  hideNotes: boolean;
  includeTransfers: boolean;
}

export const MAX_RECOMMENDED_URL_LENGTH = 6000;

export function buildSharedPayload(
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  options: ShareOptions,
): SharedPayload {
  const filtered = transactions.filter((tx) =>
    options.includeTransfers ? true : tx.type !== 'transfer',
  );
  const summary = computeMonthlySummary(filtered);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

  const sharedCategories: SharedCategory[] = [];
  const catIdxMap = new Map<string, number>();

  const registerCat = (catId: string | undefined): number => {
    if (!catId) return -1;
    const existing = catIdxMap.get(catId);
    if (existing !== undefined) return existing;
    const cat = catMap.get(catId);
    if (!cat) return -1;
    const idx = sharedCategories.length;
    sharedCategories.push({
      id: cat.id,
      name: cat.name,
      color: cat.color,
      icon: cat.icon,
    });
    catIdxMap.set(catId, idx);
    return idx;
  };

  const expenseStats = computeCategoryStats(filtered, categories, 'expense');
  const incomeStats = computeCategoryStats(filtered, categories, 'income');

  const categoryTotals: SharedPayload['categoryTotals'] = [
    ...expenseStats.map((s) => ({
      categoryIndex: registerCat(s.categoryId),
      amountCents: s.amountCents,
      type: 'expense' as const,
    })),
    ...incomeStats.map((s) => ({
      categoryIndex: registerCat(s.categoryId),
      amountCents: s.amountCents,
      type: 'income' as const,
    })),
  ];

  const sharedTransactions: SharedTransaction[] = options.includeDetails
    ? [...filtered]
        .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
        .map((tx) => ({
          type: tx.type,
          amountCents: tx.amountCents,
          categoryIndex: tx.type === 'transfer' ? -1 : registerCat(tx.categoryId),
          accountName: options.hideAccountNames ? undefined : accMap.get(tx.accountId),
          toAccountName:
            options.hideAccountNames || !tx.toAccountId ? undefined : accMap.get(tx.toAccountId),
          date: tx.date,
          note: options.hideNotes ? '' : tx.note,
        }))
    : [];

  return {
    v: 1,
    title: options.title?.trim() || `${formatMonthLabel(options.month)}账单`,
    month: options.month,
    currency: options.currency,
    expenseCents: summary.expenseCents,
    incomeCents: summary.incomeCents,
    budgetCents: options.budgetCents,
    createdAt: Date.now(),
    includeDetails: options.includeDetails,
    categories: sharedCategories,
    categoryTotals,
    transactions: sharedTransactions,
  };
}

export function encodeSharePayload(payload: SharedPayload): string {
  // Compact tuple representation to keep links short.
  const compact = [
    payload.v,
    payload.title,
    payload.month,
    payload.currency,
    payload.expenseCents,
    payload.incomeCents,
    payload.budgetCents,
    payload.createdAt,
    payload.includeDetails ? 1 : 0,
    payload.categories.map((c) => [c.name, c.color, c.icon]),
    payload.categoryTotals.map((ct) => [ct.categoryIndex, ct.amountCents, ct.type === 'expense' ? 0 : 1]),
    payload.transactions.map((t) => [
      t.type === 'expense' ? 0 : t.type === 'income' ? 1 : 2,
      t.amountCents,
      t.categoryIndex,
      t.date,
      t.note,
      t.accountName ?? '',
      t.toAccountName ?? '',
    ]),
  ];
  return LZString.compressToEncodedURIComponent(JSON.stringify(compact));
}

export function decodeSharePayload(encoded: string): SharedPayload | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const arr = JSON.parse(json);
    if (!Array.isArray(arr) || arr[0] !== 1) return null;

    const categories: SharedCategory[] = (arr[9] as Array<[string, string, string]>).map(
      ([name, color, icon], idx) => ({ id: `sc-${idx}`, name, color, icon }),
    );
    const categoryTotals: SharedPayload['categoryTotals'] = (
      arr[10] as Array<[number, number, number]>
    ).map(([categoryIndex, amountCents, typeCode]) => ({
      categoryIndex,
      amountCents,
      type: typeCode === 0 ? 'expense' : 'income',
    }));
    const transactions: SharedTransaction[] = (
      arr[11] as Array<[number, number, number, string, string, string, string]>
    ).map(([typeCode, amountCents, categoryIndex, date, note, accountName, toAccountName]) => ({
      type: typeCode === 0 ? 'expense' : typeCode === 1 ? 'income' : 'transfer',
      amountCents,
      categoryIndex,
      date,
      note: note || '',
      accountName: accountName || undefined,
      toAccountName: toAccountName || undefined,
    }));

    return {
      v: 1,
      title: String(arr[1] ?? '分享账单'),
      month: String(arr[2] ?? ''),
      currency: String(arr[3] ?? '¥'),
      expenseCents: Number(arr[4] ?? 0),
      incomeCents: Number(arr[5] ?? 0),
      budgetCents: Number(arr[6] ?? 0),
      createdAt: Number(arr[7] ?? Date.now()),
      includeDetails: arr[8] === 1,
      categories,
      categoryTotals,
      transactions,
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(payload: SharedPayload, baseHref?: string): string {
  const encoded = encodeSharePayload(payload);
  const href = baseHref ?? (typeof window !== 'undefined' ? window.location.href : 'https://example.com/');
  const cleanBase = href.split('#')[0];
  return `${cleanBase}#share=${encoded}`;
}

export function extractShareFromHash(hash: string): SharedPayload | null {
  const match = /^#share=(.+)$/.exec(hash.trim());
  if (!match) return null;
  return decodeSharePayload(match[1]);
}

/**
 * Parses iOS Shortcuts / URL quick-add hash, e.g.:
 * #add?type=expense&amount=18&cat=饮品零食&note=美式咖啡
 */
export function extractQuickAddFromHash(hash: string): QuickAddPrefill | null {
  const trimmed = hash.trim();
  if (trimmed === '#add') return {};
  const match = /^#add\?(.+)$/.exec(trimmed);
  if (!match) return null;
  const params = new URLSearchParams(match[1]);
  const rawType = params.get('type');
  const type: TransactionType | undefined =
    rawType === 'expense' || rawType === 'income' || rawType === 'transfer' ? rawType : undefined;
  return {
    type,
    amount: params.get('amount') ?? undefined,
    categoryName: params.get('cat') ?? params.get('category') ?? undefined,
    accountName: params.get('account') ?? undefined,
    note: params.get('note') ?? undefined,
  };
}

export function buildShareTextSummary(payload: SharedPayload): string {
  const c = payload.currency;
  const balance = payload.incomeCents - payload.expenseCents;
  const lines = [
    `【${payload.title}】`,
    `支出：${formatMoney(payload.expenseCents, c)}`,
    `收入：${formatMoney(payload.incomeCents, c)}`,
    `结余：${formatMoney(balance, c, true)}`,
  ];
  if (payload.budgetCents > 0) {
    const pct = Math.round((payload.expenseCents / payload.budgetCents) * 100);
    lines.push(`预算：${formatMoney(payload.budgetCents, c)}（已用 ${pct}%）`);
  }

  const topExpenses = payload.categoryTotals
    .filter((ct) => ct.type === 'expense')
    .sort((a, b) => b.amountCents - a.amountCents)
    .slice(0, 6);

  if (topExpenses.length > 0) {
    lines.push('', '主要支出分类：');
    for (const item of topExpenses) {
      const cat = payload.categories[item.categoryIndex];
      const pct = payload.expenseCents > 0 ? Math.round((item.amountCents / payload.expenseCents) * 100) : 0;
      lines.push(`· ${cat?.name ?? '未分类'}：${formatMoney(item.amountCents, c)}（${pct}%）`);
    }
  }

  if (payload.includeDetails && payload.transactions.length > 0) {
    lines.push('', `共 ${payload.transactions.length} 笔明细（由轻账生成）`);
  } else {
    lines.push('', '由轻账生成');
  }
  return lines.join('\n');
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

/**
 * Renders a crisp 750px-wide retina bill summary card directly to PNG via HTML5 Canvas.
 * Avoids html2canvas pitfalls with modern CSS color functions on iOS Safari.
 */
export async function renderShareCardPng(payload: SharedPayload): Promise<{ blob: Blob; dataUrl: string }> {
  const width = 750;
  const pad = 40;
  const cardW = width - pad * 2;
  const topExpenses = payload.categoryTotals
    .filter((ct) => ct.type === 'expense')
    .sort((a, b) => b.amountCents - a.amountCents)
    .slice(0, 6);
  const previewTxs = payload.includeDetails ? payload.transactions.slice(0, 12) : [];

  const headerH = 290;
  const catSectionH = topExpenses.length > 0 ? 78 + topExpenses.length * 64 + 20 : 120;
  const txSectionH = previewTxs.length > 0 ? 78 + previewTxs.length * 60 + 28 : 0;
  const footerH = 88;
  const height = pad + headerH + 24 + catSectionH + (txSectionH > 0 ? 24 + txSectionH : 0) + footerH;

  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化图片画布');
  ctx.scale(scale, scale);

  const fontSans = '-apple-system, BlinkMacSystemFont, "PingFang SC", "SF Pro Text", "Microsoft YaHei", sans-serif';

  // Background
  ctx.fillStyle = '#F2F2F7';
  ctx.fillRect(0, 0, width, height);

  // Header gradient card
  const grad = ctx.createLinearGradient(pad, pad, pad + cardW, pad + headerH);
  grad.addColorStop(0, '#0F766E');
  grad.addColorStop(1, '#10B981');
  drawRoundedRect(ctx, pad, pad, cardW, headerH, 32);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle decorative circles
  ctx.save();
  drawRoundedRect(ctx, pad, pad, cardW, headerH, 32);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.arc(pad + cardW - 60, pad + 30, 140, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pad + 40, pad + headerH + 20, 110, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Header text
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = `500 26px ${fontSans}`;
  ctx.fillText('轻账 · 账单概览', pad + 36, pad + 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 36px ${fontSans}`;
  ctx.fillText(payload.title, pad + 36, pad + 106);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = `400 22px ${fontSans}`;
  ctx.fillText('总支出', pad + 36, pad + 150);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 54px ${fontSans}`;
  ctx.fillText(formatMoney(payload.expenseCents, payload.currency), pad + 36, pad + 206);

  // Income / Balance / Budget row
  const balance = payload.incomeCents - payload.expenseCents;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `500 23px ${fontSans}`;
  ctx.fillText(`收入 ${formatMoney(payload.incomeCents, payload.currency)}`, pad + 36, pad + 256);
  ctx.fillText(`结余 ${formatMoney(balance, payload.currency, true)}`, pad + 290, pad + 256);
  if (payload.budgetCents > 0) {
    const pct = Math.round((payload.expenseCents / payload.budgetCents) * 100);
    ctx.textAlign = 'right';
    ctx.fillText(`预算 ${pct}%`, pad + cardW - 36, pad + 256);
    ctx.textAlign = 'left';
  }

  // Category breakdown card
  let y = pad + headerH + 24;
  drawRoundedRect(ctx, pad, y, cardW, catSectionH, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.font = `600 28px ${fontSans}`;
  ctx.fillText('支出分类占比', pad + 32, y + 52);

  if (topExpenses.length === 0) {
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `400 24px ${fontSans}`;
    ctx.fillText('本月暂无支出记录', pad + 32, y + 96);
  } else {
    let rowY = y + 92;
    for (const item of topExpenses) {
      const cat = payload.categories[item.categoryIndex];
      const ratio = payload.expenseCents > 0 ? item.amountCents / payload.expenseCents : 0;
      const pct = Math.round(ratio * 100);

      // Dot
      ctx.fillStyle = cat?.color ?? '#64748B';
      ctx.beginPath();
      ctx.arc(pad + 42, rowY + 2, 10, 0, Math.PI * 2);
      ctx.fill();

      // Label
      ctx.fillStyle = '#1F2937';
      ctx.font = `500 24px ${fontSans}`;
      ctx.fillText(`${cat?.name ?? '未分类'}  ${pct}%`, pad + 66, rowY + 10);

      // Amount
      ctx.fillStyle = '#111827';
      ctx.font = `600 24px ${fontSans}`;
      ctx.textAlign = 'right';
      ctx.fillText(formatMoney(item.amountCents, payload.currency), pad + cardW - 32, rowY + 10);
      ctx.textAlign = 'left';

      // Progress track
      const barX = pad + 66;
      const barY = rowY + 22;
      const barW = cardW - 98;
      drawRoundedRect(ctx, barX, barY, barW, 10, 5);
      ctx.fillStyle = '#F3F4F6';
      ctx.fill();

      drawRoundedRect(ctx, barX, barY, Math.max(10, barW * ratio), 10, 5);
      ctx.fillStyle = cat?.color ?? '#0D9488';
      ctx.fill();

      rowY += 64;
    }
  }

  y += catSectionH;

  // Optional transaction list card
  if (previewTxs.length > 0) {
    y += 24;
    drawRoundedRect(ctx, pad, y, cardW, txSectionH, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.font = `600 28px ${fontSans}`;
    ctx.fillText(
      payload.transactions.length > previewTxs.length
        ? `近期明细（显示前 ${previewTxs.length} / ${payload.transactions.length} 笔）`
        : `账单明细（共 ${payload.transactions.length} 笔）`,
      pad + 32,
      y + 52,
    );

    let ty = y + 96;
    for (const tx of previewTxs) {
      const cat = tx.categoryIndex >= 0 ? payload.categories[tx.categoryIndex] : null;
      const title = tx.type === 'transfer' ? '转账' : (cat?.name ?? '未分类');
      const sub = [tx.date.slice(5), tx.accountName, tx.note].filter(Boolean).join(' · ');

      ctx.fillStyle = tx.type === 'transfer' ? '#2563EB' : (cat?.color ?? '#64748B');
      ctx.beginPath();
      ctx.arc(pad + 40, ty + 2, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#111827';
      ctx.font = `500 23px ${fontSans}`;
      ctx.fillText(title, pad + 60, ty + 2);

      if (sub) {
        ctx.fillStyle = '#6B7280';
        ctx.font = `400 19px ${fontSans}`;
        const truncated = sub.length > 26 ? `${sub.slice(0, 25)}…` : sub;
        ctx.fillText(truncated, pad + 60, ty + 26);
      }

      ctx.textAlign = 'right';
      ctx.font = `600 23px ${fontSans}`;
      if (tx.type === 'income') {
        ctx.fillStyle = '#059669';
        ctx.fillText(`+${formatMoney(tx.amountCents, payload.currency)}`, pad + cardW - 32, ty + 10);
      } else if (tx.type === 'transfer') {
        ctx.fillStyle = '#2563EB';
        ctx.fillText(formatMoney(tx.amountCents, payload.currency), pad + cardW - 32, ty + 10);
      } else {
        ctx.fillStyle = '#111827';
        ctx.fillText(`-${formatMoney(tx.amountCents, payload.currency)}`, pad + cardW - 32, ty + 10);
      }
      ctx.textAlign = 'left';

      ty += 60;
    }
    y += txSectionH;
  }

  // Footer
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 21px ${fontSans}`;
  ctx.textAlign = 'center';
  const genDate = new Date(payload.createdAt).toLocaleDateString('zh-CN');
  ctx.fillText(`生成于 ${genDate} · 轻账 PWA（数据本地存储，仅作只读展示）`, width / 2, y + 52);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('生成 PNG 失败'))), 'image/png');
  });
  return { blob, dataUrl };
}
