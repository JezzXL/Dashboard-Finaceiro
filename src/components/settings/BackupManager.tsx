import { useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  X,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { useFinance } from '../../hooks/useFinance';
import { DEFAULT_CATEGORIES } from '../../utils/default-categories';
import {
  MAX_BACKUP_BYTES,
  backupFileName,
  buildBackup,
  downloadTextFile,
  parseBackup,
  serializeBackup,
  summarize,
} from '../../utils/backup-helpers';
import type { BackupSummary } from '../../utils/backup-helpers';
import type { BackupData } from '../../types/finance';

type Step = 'main' | 'confirm' | 'done';

interface Pending {
  data: BackupData;
  summary: BackupSummary;
  fileName: string;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const describe = (s: Pick<BackupSummary, 'expenses' | 'subscriptions' | 'categories'>) =>
  [
    plural(s.expenses, 'gasto', 'gastos'),
    plural(s.subscriptions, 'assinatura', 'assinaturas'),
    plural(s.categories, 'categoria', 'categorias'),
  ].join(' · ');

const formatExportedAt = (iso: string): string => {
  const date = new Date(iso);
  return iso && !isNaN(date.getTime()) ? date.toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' }) : 'data desconhecida';
};

export function BackupManager({ onClose }: { onClose: () => void }) {
  const { expenses, subscriptions, categories, categoryRules, replaceAllData } = useFinance();

  const [step, setStep] = useState<Step>('main');
  const [error, setError] = useState('');
  const [exportedName, setExportedName] = useState('');
  const [exportError, setExportError] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [saveCopyFirst, setSaveCopyFirst] = useState(true);
  const [restored, setRestored] = useState<BackupSummary | null>(null);

  const currentData: BackupData = { expenses, subscriptions, categories, categoryRules };
  const currentSummary = summarize(currentData);
  const hasCurrentData =
    expenses.length > 0 ||
    subscriptions.length > 0 ||
    Object.keys(categoryRules).length > 0 ||
    categories.length !== DEFAULT_CATEGORIES.length;

  const handleExport = () => {
    const text = serializeBackup(buildBackup(currentData));

    // Garantia: só entrega um arquivo que o próprio app conseguiria restaurar depois.
    const check = parseBackup(text);
    if (!check.ok) {
      setExportedName('');
      setExportError(`Não gerei o arquivo porque ele não poderia ser restaurado depois. ${check.error} Corrija ou exclua o item indicado e tente de novo.`);
      return;
    }

    const name = backupFileName();
    downloadTextFile(name, text);
    setExportError('');
    setExportedName(name);
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');

    if (file.size > MAX_BACKUP_BYTES) {
      setError('Esse arquivo é grande demais para ser um backup do FamilyCash.');
      return;
    }

    let text: string;
    try {
      text = await file.text();
    } catch {
      setError('Não consegui ler esse arquivo.');
      return;
    }

    const result = parseBackup(text);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setPending({ data: result.data, summary: result.summary, fileName: file.name });
    setSaveCopyFirst(true);
    setStep('confirm');
  };

  const handleRestore = () => {
    if (!pending) return;

    // A cópia dos dados atuais é baixada ANTES de qualquer substituição.
    if (hasCurrentData && saveCopyFirst) {
      downloadTextFile(
        backupFileName(new Date(), 'familycash-backup-antes-de-restaurar'),
        serializeBackup(buildBackup(currentData)),
      );
    }

    replaceAllData(pending.data);
    setRestored(pending.summary);
    setStep('done');
  };

  /* ------------------------------- Concluído ------------------------------- */
  if (step === 'done' && restored) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4">
          <CheckCircle2 size={48} />
        </div>
        <h3 className="text-xl font-bold">Backup restaurado!</h3>
        <p className="text-slate-500 mt-1">{describe(restored)}</p>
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

  /* ------------------------------- Confirmação ------------------------------ */
  if (step === 'confirm' && pending) {
    return (
      <div className="p-6 space-y-5">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold">Restaurar backup?</h2>
          <button type="button" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
          <p className="text-[11px] uppercase font-black text-emerald-700 tracking-wider">Arquivo válido</p>
          <p className="font-bold text-slate-800 mt-1 break-all">{pending.fileName}</p>
          <p className="text-sm text-slate-600 mt-1">{describe(pending.summary)}</p>
          <p className="text-xs text-slate-400 mt-1">Criado em {formatExportedAt(pending.summary.exportedAt)}</p>
        </div>

        <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex gap-3">
          <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-700">
            {hasCurrentData ? (
              <>
                <p className="font-bold">Isso substitui tudo o que está neste navegador:</p>
                <p className="mt-1">{describe(currentSummary)}</p>
              </>
            ) : (
              <p className="font-bold">Ainda não há dados neste navegador, então nada será perdido.</p>
            )}
          </div>
        </div>

        {hasCurrentData && (
          <label className="flex items-start gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={saveCopyFirst}
              onChange={(e) => setSaveCopyFirst(e.target.checked)}
              className="w-4 h-4 accent-blue-500 mt-0.5"
            />
            <span>
              <span className="font-semibold">Baixar uma cópia dos dados atuais antes de substituir</span>
              <span className="block text-xs text-slate-400">Recomendado: assim dá para voltar atrás.</span>
            </span>
          </label>
        )}

        <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-between">
          <button
            type="button"
            onClick={() => {
              setPending(null);
              setStep('main');
            }}
            className="px-5 py-3 rounded-xl font-bold text-slate-500 hover:bg-slate-100 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleRestore}
            className="bg-blue-500 text-white px-6 py-3 rounded-xl font-bold shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            Substituir e restaurar
          </button>
        </div>
      </div>
    );
  }

  /* ---------------------------------- Início --------------------------------- */
  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <ShieldCheck size={22} className="text-blue-500" /> Backup dos dados
        </h2>
        <button type="button" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors" aria-label="Fechar">
          <X size={20} />
        </button>
      </div>

      <section className="space-y-3">
        <h3 className="text-sm font-black uppercase tracking-wider text-slate-400">Salvar</h3>
        <div className="bg-slate-50 rounded-2xl p-4 space-y-3">
          <p className="text-sm text-slate-600">
            Baixa um arquivo com tudo o que está neste navegador: <strong>{describe(currentSummary)}</strong>.
          </p>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-2 bg-slate-800 text-white px-5 py-3 rounded-xl font-bold shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            <Download size={18} /> Baixar backup
          </button>
          {exportError && (
            <div className="flex gap-3 items-start bg-red-50 text-red-700 p-4 rounded-xl text-sm" role="alert">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <p>{exportError}</p>
            </div>
          )}
          {exportedName && (
            <p className="text-sm text-emerald-600 font-semibold flex items-center gap-1.5" role="status">
              <CheckCircle2 size={16} /> Arquivo gerado: {exportedName}
            </p>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-black uppercase tracking-wider text-slate-400">Restaurar</h3>
        <label className="flex items-center gap-4 border-2 border-dashed border-slate-200 rounded-2xl p-5 cursor-pointer hover:bg-slate-50 hover:border-blue-300 transition-colors">
          <div className="p-3 bg-blue-50 text-blue-500 rounded-xl">
            <Upload size={22} />
          </div>
          <div>
            <p className="font-bold text-slate-700">Escolher arquivo de backup (.json)</p>
            <p className="text-sm text-slate-400">Você confere tudo antes de substituir os dados.</p>
          </div>
          <input type="file" accept=".json,application/json" onChange={handleFile} className="hidden" />
        </label>

        {error && (
          <div className="flex gap-3 items-start bg-red-50 text-red-700 p-4 rounded-xl text-sm" role="alert">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <p>{error}</p>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-400">
        Seus dados ficam só neste navegador. Guarde o arquivo em um lugar seguro (nuvem ou e-mail para você mesmo) e
        use-o para levar tudo para outro computador ou celular.
      </p>
    </div>
  );
}
