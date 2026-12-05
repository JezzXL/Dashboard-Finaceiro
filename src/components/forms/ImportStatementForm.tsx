import { useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Users,
} from 'lucide-react';
import { useFinance } from '../../hooks/useFinance';
import { FAMILY_MEMBERS } from '../../utils/constants';
import { formatCurrency } from '../../utils/currency-helpers';
import { formatDate, formatMonth, parseISO } from '../../utils/date-helpers';
import {
  expenseKey,
  learnKey,
  parseStatement,
  rowToExpense,
  suggestCategory,
  sumAmounts,
} from '../../utils/statement-import';
import { coverageKey, subscriptionCoverageKeys } from '../../utils/subscription-helpers';
import type { CategorySuggestion, StatementRow } from '../../utils/statement-import';
import type { Member } from '../../types/finance';

interface Draft {
  row: StatementRow;
  category: string;
  suggestion: CategorySuggestion;
  duplicate: boolean;
  /** Por que está marcado como "já lançado": mesmo gasto, ou mês já coberto por uma assinatura. */
  duplicateReason: 'exact' | 'subscription' | null;
  selected: boolean;
}

type Step = 'upload' | 'review' | 'done';

/** Lê o arquivo como UTF-8 e, se vier com caracteres quebrados, tenta Windows-1252. */
async function readFileText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function ImportStatementForm({ onClose }: { onClose: () => void }) {
  const { expenses, subscriptions, categories, categoryRules, importExpenses, saveCategoryRules } = useFinance();

  const [step, setStep] = useState<Step>('upload');
  const [member, setMember] = useState<Member>(FAMILY_MEMBERS[0].name);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [ignoredRows, setIgnoredRows] = useState<StatementRow[]>([]);
  const [importedSummary, setImportedSummary] = useState<{ count: number; months: string[] }>({
    count: 0,
    months: [],
  });

  const existingKeys = useMemo(
    () => new Set(expenses.map((e) => expenseKey(e.date, e.description, e.amount))),
    [expenses],
  );

  const coveredBySubscription = useMemo(
    () => subscriptionCoverageKeys(subscriptions, expenses),
    [subscriptions, expenses],
  );

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');

    let text: string;
    try {
      text = await readFileText(file);
    } catch {
      setError('Não consegui ler esse arquivo.');
      return;
    }

    const result = parseStatement(text);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    const expenseRows = result.rows.filter((row) => row.kind === 'expense');
    if (expenseRows.length === 0) {
      setError('Não encontrei nenhum gasto nesse arquivo.');
      return;
    }

    setDrafts(
      expenseRows.map((row) => {
        const suggestion = suggestCategory(row.description, categoryRules, categories);
        const duplicateReason = existingKeys.has(expenseKey(row.date, row.description, row.amount))
          ? 'exact'
          : coveredBySubscription.has(coverageKey(row.description, row.date))
            ? 'subscription'
            : null;
        const duplicate = duplicateReason !== null;
        return { row, category: suggestion.category, suggestion, duplicate, duplicateReason, selected: !duplicate };
      }),
    );
    setIgnoredRows(result.rows.filter((row) => row.kind !== 'expense'));
    setFileName(file.name);
    setStep('review');
  };

  const updateDraft = (index: number, changes: Partial<Draft>) => {
    setDrafts((prev) => prev.map((draft, i) => (i === index ? { ...draft, ...changes } : draft)));
  };

  const selectedDrafts = drafts.filter((draft) => draft.selected);
  const selectedTotal = sumAmounts(selectedDrafts.map((draft) => draft.row.amount));
  const duplicateCount = drafts.filter((draft) => draft.duplicate).length;
  const unknownCount = selectedDrafts.filter((draft) => draft.suggestion.source === 'none').length;
  const allSelected = drafts.length > 0 && selectedDrafts.length === drafts.length;

  const toggleAll = () => {
    setDrafts((prev) => prev.map((draft) => ({ ...draft, selected: !allSelected })));
  };

  const handleConfirm = () => {
    if (selectedDrafts.length === 0) return;

    importExpenses(selectedDrafts.map((draft) => rowToExpense(draft.row, draft.category, member)));

    // Lembra só o que você corrigiu, para acertar sozinho nas próximas faturas.
    const learned: Record<string, string> = {};
    selectedDrafts.forEach((draft) => {
      if (draft.category && draft.category !== draft.suggestion.category) {
        learned[learnKey(draft.row.description)] = draft.category;
      }
    });
    saveCategoryRules(learned);

    const monthCounts = new Map<string, { label: string; count: number }>();
    selectedDrafts.forEach((draft) => {
      const date = parseISO(draft.row.date);
      const key = draft.row.date.slice(0, 7);
      const current = monthCounts.get(key);
      monthCounts.set(key, {
        label: formatMonth(date),
        count: (current?.count ?? 0) + 1,
      });
    });

    setImportedSummary({
      count: selectedDrafts.length,
      months: [...monthCounts.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, { label, count }]) => `${label}: ${count}`),
    });
    setStep('done');
  };

  /* ------------------------------ Etapa 3: concluído ----------------------------- */
  if (step === 'done') {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4">
          <CheckCircle2 size={48} />
        </div>
        <h3 className="text-xl font-bold">
          {importedSummary.count} {importedSummary.count === 1 ? 'gasto importado' : 'gastos importados'}!
        </h3>
        <p className="text-slate-500 mt-1">Lançados por {member}.</p>
        <ul className="mt-4 text-sm text-slate-600 space-y-1">
          {importedSummary.months.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="text-xs text-slate-400 mt-3">Use as setas do topo para navegar entre esses meses.</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 bg-blue-500 text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all"
        >
          Concluir
        </button>
      </div>
    );
  }

  const memberPicker = (
    <div className="space-y-2">
      <label className="text-sm font-semibold flex items-center gap-2">
        <Users size={14} /> De quem é este cartão?
      </label>
      <div className="flex gap-2 flex-wrap">
        {FAMILY_MEMBERS.map((option) => (
          <button
            key={option.name}
            type="button"
            onClick={() => setMember(option.name)}
            className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
              member === option.name
                ? 'text-white border-transparent shadow-md'
                : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
            }`}
            style={member === option.name ? { backgroundColor: option.color } : undefined}
          >
            {option.name}
          </button>
        ))}
      </div>
    </div>
  );

  /* ------------------------------ Etapa 1: arquivo ------------------------------- */
  if (step === 'upload') {
    return (
      <div className="p-6 space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold">Importar fatura</h2>
          <button type="button" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        {memberPicker}

        <label className="flex flex-col items-center justify-center gap-3 border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center cursor-pointer hover:bg-slate-50 hover:border-blue-300 transition-colors">
          <div className="p-4 bg-blue-50 text-blue-500 rounded-2xl">
            <Upload size={28} />
          </div>
          <div>
            <p className="font-bold text-slate-700">Escolher arquivo CSV</p>
            <p className="text-sm text-slate-400 mt-1">Fatura do cartão do Nubank</p>
          </div>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
        </label>

        {error && (
          <div className="flex gap-3 items-start bg-red-50 text-red-700 p-4 rounded-xl text-sm" role="alert">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <p>{error}</p>
          </div>
        )}

        <p className="text-xs text-slate-400">
          Nada é gravado agora: primeiro você confere tudo na próxima tela.
        </p>
      </div>
    );
  }

  /* ----------------------------- Etapa 2: conferência ---------------------------- */
  return (
    <div className="flex flex-col max-h-[90vh]">
      <div className="p-6 pb-4 space-y-4 border-b border-slate-100">
        <div className="flex justify-between items-center gap-4">
          <div className="min-w-0">
            <h2 className="text-xl font-bold">Conferir importação</h2>
            <p className="text-sm text-slate-400 flex items-center gap-1.5 truncate">
              <FileSpreadsheet size={14} className="shrink-0" /> {fileName}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        {memberPicker}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-slate-50 rounded-xl p-3 col-span-2 md:col-span-1">
            <p className="text-[11px] uppercase font-black text-slate-400 tracking-wider">Total a importar</p>
            <p className="text-lg font-bold text-slate-900">{formatCurrency(selectedTotal)}</p>
            <p className="text-xs text-slate-400">
              {selectedDrafts.length} de {drafts.length} gastos
            </p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-[11px] uppercase font-black text-slate-400 tracking-wider">Já lançados</p>
            <p className="text-lg font-bold text-slate-900">{duplicateCount}</p>
            <p className="text-xs text-slate-400">desmarcados</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-[11px] uppercase font-black text-slate-400 tracking-wider">Sem categoria</p>
            <p className="text-lg font-bold text-slate-900">{unknownCount}</p>
            <p className="text-xs text-slate-400">em "Outros"</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-[11px] uppercase font-black text-slate-400 tracking-wider">Ignorados</p>
            <p className="text-lg font-bold text-slate-900">{ignoredRows.length}</p>
            <p className="text-xs text-slate-400">pagamentos etc.</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-500 pb-1 cursor-pointer w-fit">
          <input type="checkbox" checked={allSelected} onChange={toggleAll} className="w-4 h-4 accent-blue-500" />
          {allSelected ? 'Desmarcar todos' : 'Marcar todos'}
        </label>

        {drafts.map((draft, index) => (
          <div
            key={`${draft.row.line}-${index}`}
            className={`flex flex-col md:flex-row md:items-center gap-3 p-3 rounded-xl border transition-colors ${
              draft.selected ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-100 opacity-60'
            }`}
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <input
                type="checkbox"
                checked={draft.selected}
                onChange={(e) => updateDraft(index, { selected: e.target.checked })}
                className="w-4 h-4 accent-blue-500 shrink-0"
                aria-label={`Importar ${draft.row.description}`}
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-800 truncate">{draft.row.description}</p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                  <span>{formatDate(draft.row.date)}</span>
                  {draft.row.installment && (
                    <span className="inline-flex items-center gap-1 text-blue-600 font-semibold">
                      <CreditCard size={10} /> Parcela {draft.row.installment.current}/{draft.row.installment.total}
                    </span>
                  )}
                  {draft.duplicateReason === 'exact' && <span className="text-amber-600 font-semibold">Já lançado</span>}
                  {draft.duplicateReason === 'subscription' && (
                    <span className="text-purple-600 font-semibold">Já coberto por uma assinatura</span>
                  )}
                  {draft.suggestion.source === 'learned' && (
                    <span className="text-emerald-600 font-semibold">Categoria lembrada</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-3 pl-7 md:pl-0">
              <span className="font-bold text-slate-900 whitespace-nowrap">{formatCurrency(draft.row.amount)}</span>
              <select
                value={draft.category}
                onChange={(e) => updateDraft(index, { category: e.target.value })}
                className={`text-sm rounded-lg border px-2 py-2 max-w-[11rem] bg-white ${
                  draft.suggestion.source === 'none' ? 'border-amber-300' : 'border-slate-200'
                }`}
                aria-label={`Categoria de ${draft.row.description}`}
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.name}>
                    {category.icon} {category.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}

        {ignoredRows.length > 0 && (
          <details className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-slate-600">
              Linhas ignoradas ({ignoredRows.length})
            </summary>
            <ul className="mt-3 space-y-2">
              {ignoredRows.map((row) => (
                <li key={row.line} className="flex justify-between gap-3 text-slate-500">
                  <span className="min-w-0">
                    <span className="font-medium">{row.title}</span>
                    <span className="block text-xs text-slate-400">
                      {row.kind === 'payment' && 'Pagamento da fatura, não é gasto.'}
                      {row.kind === 'credit' && 'Crédito ou estorno: o app ainda não lança valores negativos.'}
                      {row.kind === 'invalid' && `Linha ${row.line}: ${row.error}`}
                    </span>
                  </span>
                  {row.kind !== 'invalid' && (
                    <span className="whitespace-nowrap">{formatCurrency(row.amount)}</span>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div className="p-6 pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row gap-3 sm:justify-between sm:items-center">
        <button
          type="button"
          onClick={() => {
            setStep('upload');
            setDrafts([]);
            setIgnoredRows([]);
          }}
          className="px-5 py-3 rounded-xl font-bold text-slate-500 hover:bg-slate-100 transition-colors"
        >
          Trocar arquivo
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={selectedDrafts.length === 0}
          className="bg-blue-500 text-white px-6 py-3 rounded-xl font-bold shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-40 disabled:hover:scale-100 disabled:cursor-not-allowed"
        >
          Importar {selectedDrafts.length} {selectedDrafts.length === 1 ? 'gasto' : 'gastos'} · {formatCurrency(selectedTotal)}
        </button>
      </div>
    </div>
  );
}
