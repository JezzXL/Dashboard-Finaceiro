import type { Expense, Subscription } from '../types/finance';

export interface CategoryUsage {
  expenses: number;
  subscriptions: number;
}

/** Quantos gastos e assinaturas usam a categoria (gastos e assinaturas guardam o NOME da categoria). */
export const getCategoryUsage = (
  categoryName: string,
  expenses: Expense[],
  subscriptions: Subscription[],
): CategoryUsage => ({
  expenses: expenses.filter((expense) => expense.category === categoryName).length,
  subscriptions: subscriptions.filter((subscription) => subscription.category === categoryName).length,
});
