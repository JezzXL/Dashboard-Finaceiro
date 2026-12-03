import type { LucideIcon } from 'lucide-react';

export type Member = 'Davyd' | 'Adriana' | 'Denis';

export interface Expense {
  id: string;
  description: string;
  amount: number;
  category: string;
  member: Member;
  date: string;
  isInstallment: boolean;
  totalInstallments?: number;
  currentInstallment?: number;
  groupId?: string;
  isSubscription?: boolean;
  subscriptionId?: string;
}

export interface Subscription {
  id: string;
  description: string;
  amount: number;
  category: string;
  member: Member;
  startDate: string;
  isActive: boolean;
  dayOfMonth: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  createdAt: string;
}

/** Resultado de tentar excluir uma categoria. */
export type DeleteCategoryResult =
  | { ok: true }
  | { ok: false; reason: 'not_found' | 'last_category' }
  | { ok: false; reason: 'in_use'; expenseCount: number; subscriptionCount: number };

/** Tudo o que o app guarda e que entra no backup. */
export interface BackupData {
  expenses: Expense[];
  subscriptions: Subscription[];
  categories: Category[];
  /** Categorias aprendidas na importação de fatura: estabelecimento -> categoria. */
  categoryRules: Record<string, string>;
}

export interface FamilyMemberConfig {
  name: Member;
  color: string;
  icon: LucideIcon;
}