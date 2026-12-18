import type { ProjectBook, ProjectItem, ProjectItemStatus, ProjectTemplateKey } from '../types/ledger';
import { createId, formatMoney, formatMoneyPlain, getTodayString } from '../utils/format';

export interface ProjectTemplatePreset {
  key: ProjectTemplateKey;
  label: string;
  defaultName: string;
  icon: string;
  color: string;
  stages: string[];
  suggestedCategoryId: string;
  suggestedBudgetYuan: number;
}

export const PROJECT_TEMPLATE_PRESETS: ProjectTemplatePreset[] = [
  {
    key: 'renovation',
    label: '装修花费',
    defaultName: '新房装修',
    icon: 'home',
    color: '#D97706',
    stages: ['设计拆改', '水电改造', '泥瓦木工', '油漆门窗', '主材采购', '家具家电', '软装保洁', '其他'],
    suggestedCategoryId: 'cat-home',
    suggestedBudgetYuan: 150000,
  },
  {
    key: 'travel',
    label: '旅行出游',
    defaultName: '旅行预算',
    icon: 'plane',
    color: '#0EA5E9',
    stages: ['交通机票', '酒店住宿', '餐饮美食', '门票玩乐', '购物伴手礼', '其他'],
    suggestedCategoryId: 'cat-travel',
    suggestedBudgetYuan: 8000,
  },
  {
    key: 'moving',
    label: '搬家置办',
    defaultName: '搬家清单',
    icon: 'package',
    color: '#8B5CF6',
    stages: ['搬家物流', '房租押金', '清洁消毒', '添置用品', '其他'],
    suggestedCategoryId: 'cat-home',
    suggestedBudgetYuan: 5000,
  },
  {
    key: 'wedding',
    label: '婚礼筹备',
    defaultName: '婚礼预算',
    icon: 'gift',
    color: '#EC4899',
    stages: ['婚宴场地', '婚庆摄影', '礼服妆造', '三金钻戒', '喜糖伴手礼', '其他'],
    suggestedCategoryId: 'cat-social',
    suggestedBudgetYuan: 100000,
  },
  {
    key: 'custom',
    label: '自定义专项',
    defaultName: '我的专项',
    icon: 'folder-kanban',
    color: '#0D9488',
    stages: ['前期准备', '核心采购', '人工服务', '其他'],
    suggestedCategoryId: 'cat-other-exp',
    suggestedBudgetYuan: 0,
  },
];

export const COMMON_UNITS = ['个', '片', '㎡', '米', '桶', '套', '件', '天', '项', '组'];

export const STATUS_LABELS: Record<ProjectItemStatus, string> = {
  paid: '已付',
  deposit: '定金',
  pending: '待付',
};

export function getItemPaidCents(item: ProjectItem): number {
  if (item.status === 'paid') return item.amountCents;
  if (item.status === 'pending') return 0;
  return Math.min(item.amountCents, Math.max(0, item.paidCents ?? 0));
}

export function getItemPendingCents(item: ProjectItem): number {
  return Math.max(0, item.amountCents - getItemPaidCents(item));
}

export interface ProjectSummary {
  totalCents: number;
  paidCents: number;
  pendingCents: number;
  remainingBudgetCents: number;
  budgetRatio: number; // total / budget
  itemCount: number;
  paidCount: number;
  pendingCount: number;
  byStage: Array<{ stage: string; totalCents: number; paidCents: number; count: number }>;
}

export function computeProjectSummary(project: ProjectBook): ProjectSummary {
  let totalCents = 0;
  let paidCents = 0;
  let paidCount = 0;
  let pendingCount = 0;
  const stageMap = new Map<string, { totalCents: number; paidCents: number; count: number }>();

  for (const st of project.stages) {
    stageMap.set(st, { totalCents: 0, paidCents: 0, count: 0 });
  }

  for (const item of project.items) {
    totalCents += item.amountCents;
    const paid = getItemPaidCents(item);
    paidCents += paid;
    if (item.status === 'paid') paidCount++;
    else pendingCount++;

    const cur = stageMap.get(item.stage) ?? { totalCents: 0, paidCents: 0, count: 0 };
    cur.totalCents += item.amountCents;
    cur.paidCents += paid;
    cur.count += 1;
    stageMap.set(item.stage, cur);
  }

  const pendingCents = Math.max(0, totalCents - paidCents);
  const budgetRatio = project.budgetCents > 0 ? totalCents / project.budgetCents : 0;

  return {
    totalCents,
    paidCents,
    pendingCents,
    remainingBudgetCents: project.budgetCents - totalCents,
    budgetRatio,
    itemCount: project.items.length,
    paidCount,
    pendingCount,
    byStage: Array.from(stageMap.entries()).map(([stage, stats]) => ({ stage, ...stats })),
  };
}

export function formatQuantitySpec(item: ProjectItem, currency = '¥'): string | null {
  if (typeof item.quantity !== 'number' || item.quantity <= 0) return null;
  const qtyStr = Number.isInteger(item.quantity) ? String(item.quantity) : String(item.quantity);
  const unit = item.unit?.trim() || '件';
  if (typeof item.unitPriceCents === 'number' && item.unitPriceCents > 0) {
    return `${qtyStr}${unit} × ${formatMoney(item.unitPriceCents, currency)}`;
  }
  return `数量 ${qtyStr}${unit}`;
}

export function exportProjectToCsv(project: ProjectBook): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = ['阶段', '项目内容', '数量', '单位', '单价(元)', '总价(元)', '已付(元)', '待付(元)', '状态', '商家/品牌', '日期', '备注'];
  const rows = [...project.items]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .map((item) => [
      item.stage,
      item.name,
      item.quantity ? String(item.quantity) : '',
      item.unit ?? '',
      item.unitPriceCents ? formatMoneyPlain(item.unitPriceCents) : '',
      formatMoneyPlain(item.amountCents),
      formatMoneyPlain(getItemPaidCents(item)),
      formatMoneyPlain(getItemPendingCents(item)),
      STATUS_LABELS[item.status],
      item.vendor ?? '',
      item.date,
      item.note ?? '',
    ]);
  return `\uFEFF${[header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n')}`;
}

export function buildProjectShareText(project: ProjectBook, currency = '¥'): string {
  const s = computeProjectSummary(project);
  const lines = [
    `【${project.name} · 专项花费清单】`,
    `总计：${formatMoney(s.totalCents, currency)}（共 ${s.itemCount} 项）`,
    `已付：${formatMoney(s.paidCents, currency)}`,
  ];
  if (s.pendingCents > 0) {
    lines.push(`待付/尾款：${formatMoney(s.pendingCents, currency)}`);
  }
  if (project.budgetCents > 0) {
    lines.push(`总预算：${formatMoney(project.budgetCents, currency)}（已占 ${Math.round(s.budgetRatio * 100)}%）`);
  }

  const nonEmptyStages = s.byStage.filter((st) => st.count > 0);
  if (nonEmptyStages.length > 0) {
    lines.push('', '各阶段明细：');
    for (const st of nonEmptyStages) {
      lines.push(`\n▸ ${st.stage}（${formatMoney(st.totalCents, currency)}）`);
      const items = project.items.filter((i) => i.stage === st.stage);
      for (const item of items) {
        const spec = formatQuantitySpec(item, currency);
        const statusTag = item.status === 'paid' ? '' : ` [${STATUS_LABELS[item.status]}]`;
        const specPart = spec ? ` (${spec})` : '';
        lines.push(`  · ${item.name}${specPart}：${formatMoney(item.amountCents, currency)}${statusTag}`);
      }
    }
  }
  lines.push('', '由轻账 PWA 生成');
  return lines.join('\n');
}

export function createSampleRenovationProject(): ProjectBook {
  const preset = PROJECT_TEMPLATE_PRESETS[0];
  const today = getTodayString();
  const now = Date.now();
  const items: ProjectItem[] = [
    {
      id: createId('pi'),
      name: '全屋水电改造（包工包料）',
      stage: '水电改造',
      quantity: 95,
      unit: '㎡',
      unitPriceCents: 9800,
      amountCents: 931000,
      status: 'paid',
      vendor: '本地施工队',
      date: today,
      note: '含强弱电与冷热水管',
      createdAt: now - 300_000,
      updatedAt: now - 300_000,
    },
    {
      id: createId('pi'),
      name: '客厅 800×800 柔光地砖',
      stage: '主材采购',
      quantity: 120,
      unit: '片',
      unitPriceCents: 8500,
      amountCents: 1020000,
      status: 'paid',
      vendor: '东鹏瓷砖',
      date: today,
      note: '含 5% 损耗备用',
      createdAt: now - 200_000,
      updatedAt: now - 200_000,
    },
    {
      id: createId('pi'),
      name: '全屋定制衣柜与橱柜',
      stage: '家具家电',
      amountCents: 2800000,
      paidCents: 800000,
      status: 'deposit',
      vendor: '索菲亚门店',
      date: today,
      note: '已付定金 8000，安装验收后付尾款',
      createdAt: now - 100_000,
      updatedAt: now - 100_000,
    },
    {
      id: createId('pi'),
      name: '净味环保乳胶漆',
      stage: '油漆门窗',
      quantity: 6,
      unit: '桶',
      unitPriceCents: 46000,
      amountCents: 276000,
      status: 'pending',
      vendor: '立邦官方',
      date: today,
      note: '两底两面，含调色',
      createdAt: now,
      updatedAt: now,
    },
  ];
  return {
    id: createId('sample-proj'),
    name: '新房装修（示例）',
    templateKey: 'renovation',
    icon: preset.icon,
    color: preset.color,
    budgetCents: 15000000,
    stages: [...preset.stages],
    note: '可按阶段记录每笔材料与人工，点击任意项编辑或删除',
    items,
    createdAt: now,
    updatedAt: now,
  };
}

export function isSampleProject(project: ProjectBook): boolean {
  return project.id.startsWith('sample-proj-') || project.name === '新房装修（示例）';
}
