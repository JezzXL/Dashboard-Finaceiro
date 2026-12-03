import { useState } from 'react';
import { Tags, Trash2, X, AlertTriangle } from 'lucide-react';
import { useFinance } from '../../hooks/useFinance';
import { getCategoryUsage } from '../../utils/category-helpers';
import type { CategoryUsage } from '../../utils/category-helpers';
import type { DeleteCategoryResult } from '../../types/finance';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const describeUsage = (usage: CategoryUsage): string => {
  const parts: string[] = [];
  if (usage.expenses > 0) parts.push(plural(usage.expenses, 'gasto', 'gastos'));
  if (usage.subscriptions > 0) parts.push(plural(usage.subscriptions, 'assinatura', 'assinaturas'));
  return parts.length > 0 ? parts.join(' · ') : 'Sem uso';
};

const refusalMessage = (result: Extract<DeleteCategoryResult, { ok: false }>): string => {
  switch (result.reason) {
    case 'in_use':
      return `Não dá para excluir: a categoria está em uso (${describeUsage({
        expenses: result.expenseCount,
        subscriptions: result.subscriptionCount,
      })}).`;
    case 'last_category':
      return 'Mantenha pelo menos uma categoria.';
    case 'not_found':
      return 'Essa categoria não existe mais.';
  }
};

export function CategoryManager({ onClose }: { onClose: () => void }) {
  const { categories, expenses, subscriptions, deleteCategory } = useFinance();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleDelete = (id: string) => {
    const result = deleteCategory(id);
    setConfirmingId(null);
    setError(result.ok ? '' : refusalMessage(result));
  };

  return (
    <div className="flex flex-col max-h-[90vh]">
      <div className="p-6 pb-4 border-b border-slate-100">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Tags size={22} className="text-blue-500" /> Categorias
          </h2>
          <button type="button" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <p className="text-sm text-slate-400 mt-2">
          {plural(categories.length, 'categoria', 'categorias')}. Para criar uma nova, use o campo de categoria ao lançar
          um gasto. Só dá para excluir categorias sem gastos nem assinaturas.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-2">
        {error && (
          <div className="flex gap-3 items-start bg-red-50 text-red-700 p-4 rounded-xl text-sm" role="alert">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <p>{error}</p>
          </div>
        )}

        {categories.length === 0 && <p className="text-sm text-slate-400">Nenhuma categoria.</p>}

        {categories.map((category) => {
          const usage = getCategoryUsage(category.name, expenses, subscriptions);
          const inUse = usage.expenses + usage.subscriptions > 0;
          const isLast = categories.length <= 1;
          const blockedReason = inUse
            ? 'Em uso: não dá para excluir'
            : isLast
              ? 'Mantenha pelo menos uma categoria'
              : '';

          return (
            <div key={category.id} className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                style={{ backgroundColor: `${category.color}22` }}
                aria-hidden="true"
              >
                {category.icon}
              </span>

              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-800 truncate">{category.name}</p>
                <p className="text-xs text-slate-400">{describeUsage(usage)}</p>
              </div>

              {confirmingId === category.id ? (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-semibold text-slate-600 hidden sm:inline">Excluir?</span>
                  <button
                    type="button"
                    onClick={() => setConfirmingId(null)}
                    className="px-3 py-2 rounded-lg text-sm font-bold text-slate-500 hover:bg-slate-100 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(category.id)}
                    className="px-3 py-2 rounded-lg text-sm font-bold bg-red-500 text-white hover:bg-red-600 transition-colors"
                  >
                    Excluir
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setConfirmingId(category.id);
                  }}
                  disabled={blockedReason !== ''}
                  title={blockedReason || `Excluir ${category.name}`}
                  aria-label={`Excluir ${category.name}`}
                  className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all shrink-0 disabled:opacity-30 disabled:hover:text-slate-400 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
