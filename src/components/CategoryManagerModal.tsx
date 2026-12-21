import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLedger } from '../context/LedgerContext';
import { COLOR_PALETTE } from '../data/defaults';
import type { Category, CategoryType } from '../types/ledger';
import { CATEGORY_ICON_KEYS, IconBadge } from '../utils/icons';
import { ModalSheet } from './ModalSheet';

interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export function CategoryManagerModal({ open, onClose }: CategoryManagerModalProps) {
  const { categories, saveCategory, deleteCategory, showToast } = useLedger();
  const [tab, setTab] = useState<CategoryType>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('tag');
  const [color, setColor] = useState('#0D9488');

  const list = useMemo(() => categories.filter((c) => c.type === tab), [categories, tab]);

  const startCreate = () => {
    setEditing(null);
    setCreating(true);
    setName('');
    setIcon(tab === 'expense' ? 'tag' : 'coins');
    setColor(tab === 'expense' ? '#0D9488' : '#10B981');
  };

  const startEdit = (cat: Category) => {
    setCreating(false);
    setEditing(cat);
    setName(cat.name);
    setIcon(cat.icon);
    setColor(cat.color);
  };

  const cancelForm = () => {
    setCreating(false);
    setEditing(null);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      showToast('请输入分类名称', 'error');
      return;
    }
    await saveCategory({
      id: editing?.id,
      name: trimmed,
      type: editing?.type ?? tab,
      icon,
      color,
      sortOrder: editing?.sortOrder ?? list.length + 1,
      isDefault: editing?.isDefault,
    });
    showToast(editing ? '分类已更新' : '已添加新分类', 'success');
    cancelForm();
  };

  const handleDelete = async (cat: Category) => {
    if (!window.confirm(`确定删除分类「${cat.name}」吗？已有账单将保留并显示为未分类。`)) return;
    const ok = await deleteCategory(cat.id);
    if (ok) showToast('分类已删除');
  };

  const inForm = creating || editing !== null;

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        cancelForm();
        onClose();
      }}
      title={inForm ? (editing ? '编辑分类' : '新增分类') : '管理收支分类'}
      headerRight={
        inForm ? (
          <button
            type="button"
            onClick={() => void handleSave()}
            className="px-3.5 py-1.5 rounded-full hero-gradient text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            保存
          </button>
        ) : null
      }
      footer={
        inForm ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={cancelForm}
              className="py-3 rounded-xl bg-gray-100 text-gray-700 text-sm font-semibold active:bg-gray-200 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
            >
              保存分类
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startCreate}
            className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl hero-gradient text-white text-sm font-semibold active:opacity-90 cursor-pointer"
          >
            <Plus size={17} />
            <span>新增{tab === 'expense' ? '支出' : '收入'}分类</span>
          </button>
        )
      }
    >
      {inForm ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <IconBadge icon={icon} color={color} size="lg" solid />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="输入分类名称（如：咖啡、房租）"
              maxLength={10}
              className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">选择颜色</div>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    color === c ? 'scale-115 ring-2 ring-offset-2 ring-gray-800' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">选择图标</div>
            <div className="grid grid-cols-7 gap-2 max-h-48 overflow-y-auto py-1">
              {CATEGORY_ICON_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIcon(key)}
                  className={`flex items-center justify-center rounded-xl p-1 cursor-pointer ${
                    icon === key ? 'ring-2 ring-teal-600' : ''
                  }`}
                >
                  <IconBadge icon={key} color={color} size="sm" solid={icon === key} />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 bg-gray-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('expense')}
              className={`py-1.5 text-sm font-semibold rounded-lg cursor-pointer ${
                tab === 'expense' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              支出分类
            </button>
            <button
              type="button"
              onClick={() => setTab('income')}
              className={`py-1.5 text-sm font-semibold rounded-lg cursor-pointer ${
                tab === 'income' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              收入分类
            </button>
          </div>

          <div className="divide-y divide-gray-100 max-h-[52dvh] overflow-y-auto">
            {list.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3">
                  <IconBadge icon={cat.icon} color={cat.color} size="sm" />
                  <span className="text-sm font-medium text-gray-900">{cat.name}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(cat)}
                    aria-label="编辑"
                    className="p-2 text-gray-400 active:text-gray-700 cursor-pointer"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(cat)}
                    aria-label="删除"
                    className="p-2 text-gray-400 active:text-rose-500 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ModalSheet>
  );
}
