import type { Expense, Subscription } from '../types/finance';
import { getDateInMonth, parseISO, toISODate } from './date-helpers';
import { normalizeText } from './statement-import';

/** Janela de meses em que os gastos de assinatura são gerados, a partir do mês atual. */
export const MONTHS_BACK = 12;
export const MONTHS_AHEAD = 3;

/**
 * Gastos de assinatura que ainda não existem na lista: um por mês, por assinatura ativa,
 * dentro da janela e a partir da data de início. Função pura: não altera nada.
 *
 * Uma assinatura tem no máximo UM gasto por mês: se já existe algum gasto dela naquele mês
 * (gerado, ou um lançamento real ligado a ela em outro dia), não gera outro.
 */
export function getMissingSubscriptionExpenses(
  subscriptions: Subscription[],
  expenses: Expense[],
  today: Date = new Date(),
): Expense[] {
  const existing = new Set(
    expenses.filter((expense) => expense.subscriptionId).map((expense) => `${expense.subscriptionId}|${expense.date.slice(0, 7)}`),
  );
  const missing: Expense[] = [];

  for (const subscription of subscriptions) {
    if (!subscription.isActive) continue;

    const start = parseISO(subscription.startDate);

    for (let offset = -MONTHS_BACK; offset <= MONTHS_AHEAD; offset++) {
      const target = getDateInMonth(today.getFullYear(), today.getMonth() + offset, subscription.dayOfMonth);
      if (target < start) continue;

      const date = toISODate(target);
      const key = `${subscription.id}|${date.slice(0, 7)}`;
      if (existing.has(key)) continue;

      existing.add(key);
      missing.push({
        id: crypto.randomUUID(),
        description: `${subscription.description} (Assinatura)`,
        amount: subscription.amount,
        category: subscription.category,
        member: subscription.member,
        date,
        isInstallment: false,
        isSubscription: true,
        subscriptionId: subscription.id,
      });
    }
  }

  return missing;
}

/**
 * Remove cópias IDÊNTICAS de gastos de assinatura (mesma assinatura, data, descrição, valor,
 * categoria e membro), mantendo a primeira. Cópias que o usuário editou, e gastos lançados à mão,
 * nunca são tocados.
 */
export function removeDuplicateSubscriptionExpenses(expenses: Expense[]): Expense[] {
  const seen = new Set<string>();

  return expenses.filter((expense) => {
    if (!expense.isSubscription || !expense.subscriptionId) return true;

    const key = [expense.subscriptionId, expense.date, expense.description, expense.amount, expense.category, expense.member].join('|');
    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}

/**
 * Deixa a lista de gastos em dia com as assinaturas: remove cópias idênticas e completa os meses
 * que faltam. Devolve a MESMA lista (mesma referência) quando não há nada a mudar.
 */
export function reconcileSubscriptionExpenses(
  expenses: Expense[],
  subscriptions: Subscription[],
  today: Date = new Date(),
): Expense[] {
  const cleaned = removeDuplicateSubscriptionExpenses(expenses);
  const missing = getMissingSubscriptionExpenses(subscriptions, cleaned, today);

  if (missing.length === 0 && cleaned.length === expenses.length) return expenses;
  return [...cleaned, ...missing];
}

/** Devolve o gasto sem o vínculo com a assinatura (vira um lançamento comum). */
export function unlinkFromSubscription(expense: Expense): Expense {
  const copy: Expense = { ...expense };
  delete copy.isSubscription;
  delete copy.subscriptionId;
  delete copy.adopted;
  return copy;
}

/* -------------------------------------------------------------------------- */
/*  Transformar um lançamento em assinatura                                    */
/* -------------------------------------------------------------------------- */

const MAX_ALIASES = 20;

/**
 * Lançamentos que provavelmente são a MESMA cobrança em outros meses: mesmo nome e mesmo membro,
 * comuns (nem parcelados, nem de assinatura). Só entra um por mês, e nunca o mês do próprio lançamento;
 * se houver dois no mesmo mês, aquele mês é ignorado por ser ambíguo.
 */
export function findRelatedExpenses(expense: Expense, expenses: Expense[]): Expense[] {
  const name = normalizeText(expense.description);
  if (!name) return [];

  const month = (item: Expense) => item.date.slice(0, 7);
  const byMonth = new Map<string, Expense[]>();

  for (const candidate of expenses) {
    if (candidate.id === expense.id) continue;
    if (candidate.isInstallment || candidate.isSubscription || candidate.subscriptionId) continue;
    if (candidate.member !== expense.member) continue;
    if (normalizeText(candidate.description) !== name) continue;
    if (month(candidate) === month(expense)) continue;

    byMonth.set(month(candidate), [...(byMonth.get(month(candidate)) ?? []), candidate]);
  }

  return [...byMonth.values()]
    .filter((sameMonth) => sameMonth.length === 1)
    .map(([only]) => only)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Monta a assinatura a partir de um lançamento (já com as edições do usuário). Começa no lançamento
 * mais antigo entre ele e os vinculados e cobra no dia do lançamento. Guarda os nomes originais da
 * fatura em `aliases`, para a importação reconhecer a cobrança depois.
 */
export function buildSubscriptionFromExpense(edited: Expense, original: Expense, related: Expense[]): Subscription {
  const startDate = [edited.date, ...related.map((item) => item.date)].sort()[0];
  const names = [original.description, ...related.map((item) => item.description)]
    .map((name) => name.trim())
    .filter(Boolean);

  return {
    id: crypto.randomUUID(),
    description: edited.description.trim() || original.description,
    amount: edited.amount,
    category: edited.category,
    member: edited.member,
    startDate,
    isActive: true,
    dayOfMonth: parseISO(edited.date).getDate(),
    aliases: [...new Set(names)].slice(0, MAX_ALIASES),
  };
}

/** Liga o lançamento a uma assinatura sem apagá-lo quando a assinatura for excluída. */
export const linkToSubscription = (expense: Expense, subscriptionId: string): Expense => ({
  ...expense,
  isSubscription: true,
  subscriptionId,
  adopted: true,
});

/* -------------------------------------------------------------------------- */
/*  Reconhecer cobranças já cobertas por uma assinatura (importação)           */
/* -------------------------------------------------------------------------- */

/** Chave "nome|AAAA-MM" de uma cobrança, comparável com as de subscriptionCoverageKeys. */
export const coverageKey = (description: string, date: string): string =>
  `${normalizeText(description)}|${date.slice(0, 7)}`;

/**
 * Pares nome+mês que já têm gasto de alguma assinatura. Os nomes são a descrição da assinatura e
 * seus `aliases` (como a cobrança aparece na fatura).
 */
export function subscriptionCoverageKeys(subscriptions: Subscription[], expenses: Expense[]): Set<string> {
  const namesById = new Map<string, string[]>();
  for (const subscription of subscriptions) {
    namesById.set(subscription.id, [subscription.description, ...(subscription.aliases ?? [])]);
  }

  const keys = new Set<string>();
  for (const expense of expenses) {
    if (!expense.subscriptionId) continue;
    for (const name of namesById.get(expense.subscriptionId) ?? []) {
      if (normalizeText(name)) keys.add(coverageKey(name, expense.date));
    }
  }

  return keys;
}
