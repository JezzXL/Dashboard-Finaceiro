import type { BackupData, Category, Expense, Subscription } from '../types/finance';
import { FAMILY_MEMBERS } from './constants';
import { parseISO, toISODate } from './date-helpers';

export const BACKUP_APP = 'familycash';

/**
 * Versão do formato do arquivo. Quando os dados mudarem de forma (ex.: valores em centavos),
 * aumente este número e adicione a migração da versão anterior em `parseBackup`.
 */
export const BACKUP_VERSION = 1;

export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: BackupData;
}

export interface BackupSummary {
  expenses: number;
  subscriptions: number;
  categories: number;
  categoryRules: number;
  exportedAt: string;
}

export type ParseBackupResult =
  | { ok: true; data: BackupData; summary: BackupSummary }
  | { ok: false; error: string };

/* -------------------------------------------------------------------------- */
/*  Exportar                                                                   */
/* -------------------------------------------------------------------------- */

export const buildBackup = (data: BackupData, now: Date = new Date()): BackupFile => ({
  app: BACKUP_APP,
  version: BACKUP_VERSION,
  exportedAt: now.toISOString(),
  data,
});

export const serializeBackup = (backup: BackupFile): string => JSON.stringify(backup, null, 2);

export const backupFileName = (now: Date = new Date(), prefix = 'familycash-backup'): string =>
  `${prefix}-${toISODate(now)}.json`;

export const summarize = (data: BackupData, exportedAt = ''): BackupSummary => ({
  expenses: data.expenses.length,
  subscriptions: data.subscriptions.length,
  categories: data.categories.length,
  categoryRules: Object.keys(data.categoryRules).length,
  exportedAt,
});

/** Baixa um texto como arquivo. Roda só no navegador. */
export function downloadTextFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* -------------------------------------------------------------------------- */
/*  Validação                                                                  */
/* -------------------------------------------------------------------------- */

const MEMBER_NAMES = new Set<string>(FAMILY_MEMBERS.map((member) => member.name));

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

const isPositiveNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

const isPositiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

const isValidISODate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(parseISO(value).getTime());

type Checked<T> = { value: T } | { error: string };

function checkExpense(raw: unknown): Checked<Expense> {
  if (!isRecord(raw)) return { error: 'registro inválido' };
  if (!isNonEmptyString(raw.id)) return { error: 'sem identificador' };
  if (typeof raw.description !== 'string') return { error: 'descrição inválida' };
  if (!isPositiveNumber(raw.amount)) return { error: 'valor inválido' };
  if (typeof raw.category !== 'string') return { error: 'categoria inválida' };
  if (typeof raw.member !== 'string' || !MEMBER_NAMES.has(raw.member)) {
    return { error: `membro desconhecido (${JSON.stringify(raw.member) ?? 'vazio'})` };
  }
  if (!isValidISODate(raw.date)) return { error: 'data inválida' };
  if (typeof raw.isInstallment !== 'boolean') return { error: 'campo de parcelamento inválido' };

  const expense: Expense = {
    id: raw.id,
    description: raw.description,
    amount: raw.amount,
    category: raw.category,
    member: raw.member as Expense['member'],
    date: raw.date,
    isInstallment: raw.isInstallment,
  };

  if (raw.totalInstallments !== undefined) {
    if (!isPositiveInt(raw.totalInstallments)) return { error: 'total de parcelas inválido' };
    expense.totalInstallments = raw.totalInstallments;
  }
  if (raw.currentInstallment !== undefined) {
    if (!isPositiveInt(raw.currentInstallment)) return { error: 'número da parcela inválido' };
    expense.currentInstallment = raw.currentInstallment;
  }
  if (
    expense.totalInstallments !== undefined &&
    expense.currentInstallment !== undefined &&
    expense.currentInstallment > expense.totalInstallments
  ) {
    return { error: 'parcela maior que o total de parcelas' };
  }
  if (raw.groupId !== undefined) {
    if (typeof raw.groupId !== 'string') return { error: 'grupo de parcelas inválido' };
    expense.groupId = raw.groupId;
  }
  if (raw.isSubscription !== undefined) {
    if (typeof raw.isSubscription !== 'boolean') return { error: 'campo de assinatura inválido' };
    expense.isSubscription = raw.isSubscription;
  }
  if (raw.subscriptionId !== undefined) {
    if (typeof raw.subscriptionId !== 'string') return { error: 'assinatura de origem inválida' };
    expense.subscriptionId = raw.subscriptionId;
  }
  if (raw.adopted !== undefined) {
    if (typeof raw.adopted !== 'boolean') return { error: 'campo de vínculo inválido' };
    expense.adopted = raw.adopted;
  }

  return { value: expense };
}

function checkSubscription(raw: unknown): Checked<Subscription> {
  if (!isRecord(raw)) return { error: 'registro inválido' };
  if (!isNonEmptyString(raw.id)) return { error: 'sem identificador' };
  if (typeof raw.description !== 'string') return { error: 'descrição inválida' };
  if (!isPositiveNumber(raw.amount)) return { error: 'valor inválido' };
  if (typeof raw.category !== 'string') return { error: 'categoria inválida' };
  if (typeof raw.member !== 'string' || !MEMBER_NAMES.has(raw.member)) {
    return { error: `membro desconhecido (${JSON.stringify(raw.member) ?? 'vazio'})` };
  }
  if (!isValidISODate(raw.startDate)) return { error: 'data de início inválida' };
  if (typeof raw.isActive !== 'boolean') return { error: 'campo "ativa" inválido' };
  if (!isPositiveInt(raw.dayOfMonth) || raw.dayOfMonth > 31) return { error: 'dia do mês inválido' };

  const subscription: Subscription = {
    id: raw.id,
    description: raw.description,
    amount: raw.amount,
    category: raw.category,
    member: raw.member as Subscription['member'],
    startDate: raw.startDate,
    isActive: raw.isActive,
    dayOfMonth: raw.dayOfMonth,
  };

  if (raw.aliases !== undefined) {
    if (!Array.isArray(raw.aliases) || raw.aliases.length > MAX_ALIASES || !raw.aliases.every(isNonEmptyString)) {
      return { error: 'nomes alternativos inválidos' };
    }
    subscription.aliases = [...raw.aliases];
  }

  return { value: subscription };
}

function checkCategory(raw: unknown): Checked<Category> {
  if (!isRecord(raw)) return { error: 'registro inválido' };
  if (!isNonEmptyString(raw.id)) return { error: 'sem identificador' };
  if (!isNonEmptyString(raw.name)) return { error: 'sem nome' };
  if (typeof raw.icon !== 'string') return { error: 'ícone inválido' };
  if (typeof raw.color !== 'string') return { error: 'cor inválida' };
  if (typeof raw.createdAt !== 'string') return { error: 'data de criação inválida' };

  return {
    value: { id: raw.id, name: raw.name, icon: raw.icon, color: raw.color, createdAt: raw.createdAt },
  };
}

const MAX_ERRORS_SHOWN = 5;
const MAX_ALIASES = 20;

/** Valida uma lista inteira e devolve os itens limpos ou a lista de problemas. */
function checkList<T extends { id: string }>(
  raw: unknown,
  label: string,
  check: (item: unknown) => Checked<T>,
): { items: T[]; errors: string[] } {
  if (!Array.isArray(raw)) return { items: [], errors: [`"${label}" não é uma lista`] };

  const items: T[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  raw.forEach((entry, index) => {
    const result = check(entry);
    const name = isRecord(entry) ? (entry.description ?? entry.name) : undefined;
    const hint = typeof name === 'string' && name.trim() ? ` (${name.trim()})` : '';

    if ('error' in result) {
      errors.push(`${label} #${index + 1}: ${result.error}${hint}`);
      return;
    }
    if (seen.has(result.value.id)) {
      errors.push(`${label} #${index + 1}: identificador repetido${hint}`);
      return;
    }

    seen.add(result.value.id);
    items.push(result.value);
  });

  return { items, errors };
}

/**
 * Lê e valida um arquivo de backup. É tudo ou nada: se qualquer item estiver
 * inválido, o arquivo inteiro é recusado e nada deve ser alterado.
 */
export function parseBackup(text: string): ParseBackupResult {
  let json: unknown;

  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'Esse arquivo não é um JSON válido. Ele pode estar corrompido ou não ser um backup.' };
  }

  if (!isRecord(json) || json.app !== BACKUP_APP) {
    return { ok: false, error: 'Esse arquivo não é um backup do FamilyCash.' };
  }

  if (typeof json.version !== 'number' || !Number.isInteger(json.version) || json.version < 1) {
    return { ok: false, error: 'O backup não informa a versão do formato.' };
  }

  if (json.version > BACKUP_VERSION) {
    return {
      ok: false,
      error: 'Esse backup foi criado por uma versão mais nova do app. Atualize o app antes de restaurar.',
    };
  }

  if (!isRecord(json.data)) {
    return { ok: false, error: 'O backup não contém dados.' };
  }

  const expenses = checkList(json.data.expenses, 'Gasto', checkExpense);
  const subscriptions = checkList(json.data.subscriptions, 'Assinatura', checkSubscription);
  const categories = checkList(json.data.categories, 'Categoria', checkCategory);
  const errors = [...expenses.errors, ...subscriptions.errors, ...categories.errors];

  const categoryRules: Record<string, string> = {};
  if (json.data.categoryRules !== undefined) {
    if (!isRecord(json.data.categoryRules)) {
      errors.push('"categoryRules" não é um objeto');
    } else {
      for (const [key, value] of Object.entries(json.data.categoryRules)) {
        if (typeof value === 'string') categoryRules[key] = value;
        else errors.push(`Regra de categoria "${key}": valor inválido`);
      }
    }
  }

  if (errors.length === 0 && categories.items.length === 0) {
    errors.push('O backup não tem nenhuma categoria');
  }

  if (errors.length > 0) {
    const shown = errors.slice(0, MAX_ERRORS_SHOWN).join('; ');
    const hidden = errors.length - MAX_ERRORS_SHOWN;
    return {
      ok: false,
      error: `O backup tem ${errors.length} ${errors.length === 1 ? 'problema' : 'problemas'} e nada foi alterado. ${shown}${
        hidden > 0 ? `; e mais ${hidden}.` : '.'
      }`,
    };
  }

  const data: BackupData = {
    expenses: expenses.items,
    subscriptions: subscriptions.items,
    categories: categories.items,
    categoryRules,
  };

  return {
    ok: true,
    data,
    summary: summarize(data, typeof json.exportedAt === 'string' ? json.exportedAt : ''),
  };
}
