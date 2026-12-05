import type { Expense, Subscription } from '../types/finance';
import { getDateInMonth, parseISO, toISODate } from './date-helpers';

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
