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
  /**
   * Lançamento real (digitado ou vindo da fatura) que foi ligado a uma assinatura depois de existir.
   * Ao excluir a assinatura ele NÃO é apagado: só perde o vínculo.
   */
  adopted?: boolean;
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
  /** Nomes com que a cobrança aparece na fatura (ex.: "Amazonprimebr"), para reconhecê-la na importação. */
  aliases?: string[];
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