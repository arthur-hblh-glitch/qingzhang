import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLedger } from '../context/LedgerContext';
import { COLOR_PALETTE } from '../data/defaults';
import type { ProjectBook, ProjectTemplateKey } from '../types/ledger';
import { parseYuanToCents } from '../utils/format';
import { IconBadge } from '../utils/icons';
import { PROJECT_TEMPLATE_PRESETS } from '../utils/projects';
import { ModalSheet } from './ModalSheet';

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  editing?: ProjectBook | null;
  initialTemplate?: ProjectTemplateKey;
  onSaved?: (project: ProjectBook) => void;
  onDeleted?: (id: string) => void;
}

export function ProjectFormModal({
  open,
  onClose,
  editing,
  initialTemplate = 'renovation',
  onSaved,
  onDeleted,
}: ProjectFormModalProps) {
  const { saveProject, deleteProject, showToast } = useLedger();

  const [templateKey, setTemplateKey] = useState<ProjectTemplateKey>('renovation');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('home');
  const [color, setColor] = useState('#D97706');
  const [budgetInput, setBudgetInput] = useState('');
  const [stages, setStages] = useState<string[]>([]);
  const [newStage, setNewStage] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTemplateKey(editing.templateKey);
      setName(editing.name);
      setIcon(editing.icon);
      setColor(editing.color);
      setBudgetInput(editing.budgetCents > 0 ? (editing.budgetCents / 100).toString() : '');
      setStages([...editing.stages]);
      setNote(editing.note ?? '');
    } else {
      const preset =
        PROJECT_TEMPLATE_PRESETS.find((p) => p.key === initialTemplate) ?? PROJECT_TEMPLATE_PRESETS[0];
      setTemplateKey(preset.key);
      setName(preset.defaultName);
      setIcon(preset.icon);
      setColor(preset.color);
      setBudgetInput(preset.suggestedBudgetYuan > 0 ? String(preset.suggestedBudgetYuan) : '');
      setStages([...preset.stages]);
      setNote('');
    }
    setNewStage('');
  }, [open, editing, initialTemplate]);

  const applyPreset = (key: ProjectTemplateKey) => {
    const preset = PROJECT_TEMPLATE_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    setTemplateKey(key);
    setName(preset.defaultName);
    setIcon(preset.icon);
    setColor(preset.color);
    setBudgetInput(preset.suggestedBudgetYuan > 0 ? String(preset.suggestedBudgetYuan) : '');
    setStages([...preset.stages]);
  };

  const addStage = () => {
    const trimmed = newStage.trim();
    if (!trimmed) return;
    if (stages.includes(trimmed)) {
      showToast('该阶段已存在', 'error');
      return;
    }
    setStages((prev) => [...prev, trimmed]);
    setNewStage('');
  };

  const removeStage = (st: string) => {
    if (stages.length <= 1) {
      showToast('至少保留一个阶段分类', 'error');
      return;
    }
    setStages((prev) => prev.filter((s) => s !== st));
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      showToast('请输入专项名称', 'error');
      return;
    }
    const saved = await saveProject({
      id: editing?.id,
      name: trimmed,
      templateKey,
      icon,
      color,
      budgetCents: Math.max(0, parseYuanToCents(budgetInput)),
      stages: stages.length > 0 ? stages : ['其他'],
      note: note.trim() || undefined,
    });
    showToast(editing ? '专项账本已更新' : `已创建「${saved.name}」`, 'success');
    onClose();
    onSaved?.(saved);
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!window.confirm(`确定删除专项账本「${editing.name}」及其全部 ${editing.items.length} 条记录吗？已同步的日常支出会保留。此操作无法撤销。`)) {
      return;
    }
    await deleteProject(editing.id);
    showToast('已删除专项账本');
    onClose();
    onDeleted?.(editing.id);
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editing ? '编辑专项账本' : '新建专项账本'}
      headerRight={
        <div className="flex items-center gap-1.5">
          {editing && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              aria-label="删除专项"
              className="w-8 h-8 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center active:bg-rose-100 cursor-pointer"
            >
              <Trash2 size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            className="px-3.5 py-1.5 rounded-full hero-gradient text-white text-xs font-semibold shadow-xs active:opacity-90 cursor-pointer"
          >
            {editing ? '保存' : '创建'}
          </button>
        </div>
      }
      footer={
        <button
          type="button"
          onClick={() => void handleSave()}
          className="w-full py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
        >
          {editing ? '保存修改' : '立即创建'}
        </button>
      }
    >
      <div className="space-y-4">
        {!editing && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">选择模板（预置阶段分组）</div>
            <div className="grid grid-cols-5 gap-1.5">
              {PROJECT_TEMPLATE_PRESETS.map((p) => {
                const selected = p.key === templateKey;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => applyPreset(p.key)}
                    className={`flex flex-col items-center gap-1 py-2 rounded-2xl border transition-all cursor-pointer ${
                      selected ? 'border-teal-600 bg-teal-50/60' : 'border-gray-100 bg-gray-50'
                    }`}
                  >
                    <IconBadge icon={p.icon} color={p.color} size="sm" solid={selected} />
                    <span className={`text-[10px] truncate max-w-full px-1 ${selected ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
                      {p.key === 'custom' ? '自定义' : p.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          <IconBadge icon={icon} color={color} size="lg" solid />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="专项名称（如：新房装修）"
            maxLength={20}
            className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-teal-500 focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">总预算（元，可选）</label>
            <input
              type="number"
              inputMode="decimal"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              placeholder="不限"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">主题颜色</label>
            <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
              {COLOR_PALETTE.slice(0, 8).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setColor(col)}
                  className={`w-5 h-5 rounded-full cursor-pointer ${
                    color === col ? 'ring-2 ring-offset-1 ring-gray-800 scale-110' : ''
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-gray-500 mb-2">阶段 / 子项分组</div>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {stages.map((st) => (
              <span
                key={st}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 text-xs text-gray-700"
              >
                <span>{st}</span>
                <button
                  type="button"
                  onClick={() => removeStage(st)}
                  aria-label={`移除 ${st}`}
                  className="text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newStage}
              onChange={(e) => setNewStage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addStage();
                }
              }}
              placeholder="添加自定义阶段（如：监理）"
              maxLength={10}
              className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs outline-none focus:border-teal-500 focus:bg-white"
            />
            <button
              type="button"
              onClick={addStage}
              className="px-3 py-1.5 rounded-xl bg-gray-900 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} />
              <span>添加</span>
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs text-gray-500 mb-1">备注说明（可选）</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={templateKey === 'travel' ? '例如：两人出游，五天四晚' : templateKey === 'renovation' ? '例如：95㎡ 三房两厅，半包' : '填写专项说明（可选）'}
            maxLength={60}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white"
          />
        </div>
      </div>
    </ModalSheet>
  );
}
