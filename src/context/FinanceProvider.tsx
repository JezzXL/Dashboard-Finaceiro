import { useState, useEffect, useMemo, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { Expense, Subscription, Category, BackupData, DeleteCategoryResult } from '../types/finance';
import { generateInstallments } from '../utils/expense-helpers';
import { getDateInMonth, parseISO, toISODate } from '../utils/date-helpers';
import { DEFAULT_CATEGORIES } from '../utils/default-categories';
import { getCategoryUsage } from '../utils/category-helpers';
import { FinanceContext } from './FinanceContext';
import type { FinanceContextData } from './FinanceContext';

export const FinanceProvider = ({ children }: { children: ReactNode }) => {
  const [expenses, setExpenses] = useState<Expense[]>(() => {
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
  });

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

  // Generate subscription expenses
  useEffect(() => {
    const generateSubscriptionExpenses = () => {
      const today = new Date();
      const activeSubscriptions = subscriptions.filter(sub => sub.isActive);

      activeSubscriptions.forEach(subscription => {
        const subStartDate = parseISO(subscription.startDate);
        const monthsToGenerate = [];

        for (let i = -12; i <= 3; i++) {
          const targetDate = getDateInMonth(today.getFullYear(), today.getMonth() + i, subscription.dayOfMonth);
          
          if (targetDate >= subStartDate) {
            monthsToGenerate.push(targetDate);
          }
        }

        monthsToGenerate.forEach(date => {
          const dateStr = toISODate(date);
          
          const alreadyExists = expenses.some(
            exp => exp.subscriptionId === subscription.id && exp.date === dateStr
          );

          if (!alreadyExists) {
            const newExpense: Expense = {
              id: crypto.randomUUID(),
              description: `${subscription.description} (Assinatura)`,
              amount: subscription.amount,
              category: subscription.category,
              member: subscription.member,
              date: dateStr,
              isInstallment: false,
              isSubscription: true,
              subscriptionId: subscription.id,
            };

            setExpenses(prev => [...prev, newExpense]);
          }
        });
      });
    };

    if (subscriptions.length > 0) {
      generateSubscriptionExpenses();
    }
  }, [subscriptions]);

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
    setExpenses(data.expenses);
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
    } catch (err) {
      console.error("Erro ao adicionar assinatura:", err);
    }
  }, []);

  const deleteSubscription = useCallback((id: string) => {
    try {
      setSubscriptions(prev => prev.filter(sub => sub.id !== id));
      setExpenses(prev => prev.filter(exp => exp.subscriptionId !== id));
    } catch (err) {
      console.error("Erro ao deletar assinatura:", err);
    }
  }, []);

  const toggleSubscription = useCallback((id: string) => {
    try {
      setSubscriptions(prev =>
        prev.map(sub =>
          sub.id === id ? { ...sub, isActive: !sub.isActive } : sub
        )
      );
    } catch (err) {
      console.error("Erro ao alternar assinatura:", err);
    }
  }, []);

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