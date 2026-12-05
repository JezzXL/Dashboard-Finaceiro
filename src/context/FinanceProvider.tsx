import { useState, useEffect, useMemo, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { Expense, Subscription, Category, BackupData, DeleteCategoryResult } from '../types/finance';
import { generateInstallments } from '../utils/expense-helpers';
import { parseISO } from '../utils/date-helpers';
import { DEFAULT_CATEGORIES } from '../utils/default-categories';
import { getCategoryUsage } from '../utils/category-helpers';
import {
  buildSubscriptionFromExpense,
  findRelatedExpenses,
  linkToSubscription,
  reconcileSubscriptionExpenses,
  unlinkFromSubscription,
} from '../utils/subscription-helpers';
import { FinanceContext } from './FinanceContext';
import type { FinanceContextData } from './FinanceContext';

/** Lê os gastos salvos no navegador (descartando registros com data inválida). */
const loadStoredExpenses = (): Expense[] => {
  if (typeof window === 'undefined') return [];
  
  try {
    const storageData = localStorage.getItem('@FamilyFinance:expenses');
    if (!storageData) return [];
    
    const parsed = JSON.parse(storageData);
    
    return Array.isArray(parsed) 
      ? parsed.filter(e => e && e.date && !isNaN(parseISO(e.date).getTime())) 
      : [];
  } catch (err) {
    console.error("Erro ao carregar LocalStorage:", err);
    return [];
  }
};

export const FinanceProvider = ({ children }: { children: ReactNode }) => {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(() => {
    if (typeof window === 'undefined') return [];
    
    try {
      const storageData = localStorage.getItem('@FamilyFinance:subscriptions');
      if (!storageData) return [];
      
      const parsed = JSON.parse(storageData);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      console.error("Erro ao carregar assinaturas:", err);
      return [];
    }
  });

  // As assinaturas são carregadas ANTES dos gastos: ao abrir o app, os gastos já saem em dia com elas.
  // A reconciliação roda aqui, na inicialização, e não em um efeito: assim não há lista desatualizada
  // e o StrictMode (que repete efeitos em desenvolvimento) não consegue duplicar nada.
  const [expenses, setExpenses] = useState<Expense[]>(() =>
    reconcileSubscriptionExpenses(loadStoredExpenses(), subscriptions),
  );

  const [categories, setCategories] = useState<Category[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_CATEGORIES;
    
    try {
      const storageData = localStorage.getItem('@FamilyFinance:categories');
      if (!storageData) return DEFAULT_CATEGORIES;
      
      const parsed = JSON.parse(storageData);
      return Array.isArray(parsed) ? parsed : DEFAULT_CATEGORIES;
    } catch (err) {
      console.error("Erro ao carregar categorias:", err);
      return DEFAULT_CATEGORIES;
    }
  });

  const [categoryRules, setCategoryRules] = useState<Record<string, string>>(() => {
    if (typeof window === 'undefined') return {};

    try {
      const storageData = localStorage.getItem('@FamilyFinance:categoryRules');
      if (!storageData) return {};

      const parsed = JSON.parse(storageData);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (err) {
      console.error("Erro ao carregar regras de categoria:", err);
      return {};
    }
  });

  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());

  // Persist expenses
  useEffect(() => {
    try {
      localStorage.setItem('@FamilyFinance:expenses', JSON.stringify(expenses));
    } catch (err) {
      console.error("Erro ao salvar no LocalStorage:", err);
    }
  }, [expenses]);

  // Persist subscriptions
  useEffect(() => {
    try {
      localStorage.setItem('@FamilyFinance:subscriptions', JSON.stringify(subscriptions));
    } catch (err) {
      console.error("Erro ao salvar assinaturas:", err);
    }
  }, [subscriptions]);

  // Persist categories
  useEffect(() => {
    try {
      localStorage.setItem('@FamilyFinance:categories', JSON.stringify(categories));
    } catch (err) {
      console.error("Erro ao salvar categorias:", err);
    }
  }, [categories]);

  // Persist category rules
  useEffect(() => {
    try {
      localStorage.setItem('@FamilyFinance:categoryRules', JSON.stringify(categoryRules));
    } catch (err) {
      console.error("Erro ao salvar regras de categoria:", err);
    }
  }, [categoryRules]);

  // Memoized functions with useCallback
  const addExpense = useCallback((expense: Expense) => {
    try {
      const expensesToAdd = generateInstallments(expense);
      setExpenses((prev) => [...prev, ...expensesToAdd]);
    } catch (err) {
      console.error("Erro ao adicionar despesa:", err);
    }
  }, []);

  const importExpenses = useCallback((expensesToImport: Expense[]) => {
    if (expensesToImport.length === 0) return;
    setExpenses((prev) => [...prev, ...expensesToImport]);
  }, []);

  const saveCategoryRules = useCallback((rules: Record<string, string>) => {
    if (Object.keys(rules).length === 0) return;
    setCategoryRules((prev) => ({ ...prev, ...rules }));
  }, []);

  const replaceAllData = useCallback((data: BackupData) => {
    setExpenses(reconcileSubscriptionExpenses(data.expenses, data.subscriptions));
    setSubscriptions(data.subscriptions);
    setCategories(data.categories);
    setCategoryRules(data.categoryRules);
  }, []);

  const updateExpense = useCallback((id: string, updatedExpense: Expense) => {
    try {
      setExpenses((prev) =>
        prev.map((expense) =>
          expense.id === id ? { ...updatedExpense, id } : expense
        )
      );
    } catch (err) {
      console.error("Erro ao atualizar despesa:", err);
    }
  }, []);

  const deleteExpense = useCallback((id: string, deleteAllFromGroup = false) => {
    try {
      setExpenses((prev) => {
        if (deleteAllFromGroup) {
          const expenseToDelete = prev.find(e => e.id === id);
          if (expenseToDelete?.groupId) {
            return prev.filter(e => e.groupId !== expenseToDelete.groupId);
          }
        }
        return prev.filter(e => e.id !== id);
      });
    } catch (err) {
      console.error("Erro ao deletar despesa:", err);
    }
  }, []);

  const addSubscription = useCallback((subscription: Subscription) => {
    try {
      setSubscriptions(prev => [...prev, subscription]);
      setExpenses(prev => reconcileSubscriptionExpenses(prev, [subscription]));
    } catch (err) {
      console.error("Erro ao adicionar assinatura:", err);
    }
  }, []);

  const deleteSubscription = useCallback((id: string) => {
    try {
      setSubscriptions(prev => prev.filter(sub => sub.id !== id));
      // Os gastos GERADOS pela assinatura saem; os lançamentos reais ligados a ela (adopted) ficam,
      // só que sem o vínculo.
      setExpenses(prev =>
        prev
          .filter(exp => exp.subscriptionId !== id || exp.adopted)
          .map(exp => (exp.subscriptionId === id ? unlinkFromSubscription(exp) : exp)),
      );
    } catch (err) {
      console.error("Erro ao deletar assinatura:", err);
    }
  }, []);

  const convertExpenseToSubscription = useCallback((expenseId: string, edited: Expense, relatedIds: string[]): boolean => {
    const original = expenses.find(exp => exp.id === expenseId);
    if (!original || original.isInstallment || original.isSubscription || original.subscriptionId) return false;
    if (!(edited.amount > 0) || !edited.date) return false;

    // Só vincula o que realmente parece a mesma cobrança, mesmo que a tela mande outros ids.
    const allowed = new Set(findRelatedExpenses(original, expenses).map(exp => exp.id));
    const related = expenses.filter(exp => relatedIds.includes(exp.id) && allowed.has(exp.id));

    const subscription = buildSubscriptionFromExpense(edited, original, related);
    const linkedIds = new Set(related.map(exp => exp.id));

    setSubscriptions(prev => [...prev, subscription]);
    setExpenses(prev => {
      const linked = prev.map(exp => {
        if (exp.id === expenseId) return linkToSubscription(edited, subscription.id);
        if (linkedIds.has(exp.id)) return linkToSubscription(exp, subscription.id);
        return exp;
      });
      return reconcileSubscriptionExpenses(linked, [subscription]);
    });

    return true;
  }, [expenses]);

  const toggleSubscription = useCallback((id: string) => {
    try {
      const target = subscriptions.find(sub => sub.id === id);
      if (!target) return;

      setSubscriptions(prev =>
        prev.map(sub =>
          sub.id === id ? { ...sub, isActive: !sub.isActive } : sub
        )
      );

      // Ao reativar, completa os meses que ficaram sem gasto enquanto estava pausada.
      if (!target.isActive) {
        setExpenses(prev => reconcileSubscriptionExpenses(prev, [{ ...target, isActive: true }]));
      }
    } catch (err) {
      console.error("Erro ao alternar assinatura:", err);
    }
  }, [subscriptions]);

  const addCategory = useCallback((category: Category) => {
    try {
      setCategories(prev => [...prev, category]);
    } catch (err) {
      console.error("Erro ao adicionar categoria:", err);
    }
  }, []);

  const deleteCategory = useCallback((id: string): DeleteCategoryResult => {
    const category = categories.find(cat => cat.id === id);
    if (!category) return { ok: false, reason: 'not_found' };

    if (categories.length <= 1) return { ok: false, reason: 'last_category' };

    const usage = getCategoryUsage(category.name, expenses, subscriptions);
    if (usage.expenses > 0 || usage.subscriptions > 0) {
      return {
        ok: false,
        reason: 'in_use',
        expenseCount: usage.expenses,
        subscriptionCount: usage.subscriptions,
      };
    }

    setCategories(prev => prev.filter(cat => cat.id !== id));

    // As correções aprendidas na importação que apontavam para ela perdem o sentido.
    setCategoryRules(prev =>
      Object.fromEntries(Object.entries(prev).filter(([, categoryName]) => categoryName !== category.name)),
    );

    return { ok: true };
  }, [categories, expenses, subscriptions]);

  // Memoized context value with all dependencies
  const contextValue: FinanceContextData = useMemo(
    () => ({
      expenses,
      subscriptions,
      categories,
      categoryRules,
      addExpense,
      importExpenses,
      saveCategoryRules,
      replaceAllData,
      updateExpense,
      deleteExpense,
      addSubscription,
      convertExpenseToSubscription,
      deleteSubscription,
      toggleSubscription,
      addCategory,
      deleteCategory,
      selectedMonth,
      setSelectedMonth,
    }),
    [
      expenses,
      subscriptions,
      categories,
      categoryRules,
      selectedMonth,
      addExpense,
      importExpenses,
      saveCategoryRules,
      replaceAllData,
      updateExpense,
      deleteExpense,
      addSubscription,
      convertExpenseToSubscription,
      deleteSubscription,
      toggleSubscription,
      addCategory,
      deleteCategory,
    ]
  );

  return (
    <FinanceContext.Provider value={contextValue}>
      {children}
    </FinanceContext.Provider>
  );
};