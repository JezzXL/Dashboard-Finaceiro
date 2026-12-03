export const addMonths = (date: Date, months: number): Date => {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
};

export const subMonths = (date: Date, months: number): Date => {
  return addMonths(date, -months);
};

export const isSameMonth = (date1: Date, date2: Date): boolean => {
  return date1.getFullYear() === date2.getFullYear() && 
         date1.getMonth() === date2.getMonth();
};

/**
 * Converte "AAAA-MM-DD" em uma Date à meia-noite do horário LOCAL.
 * Evita o problema de new Date("AAAA-MM-DD"), que interpreta a string como UTC
 * e, no Brasil (UTC-3), cai no dia anterior às 21h.
 */
export const parseISO = (dateString: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateString ?? '');

  if (!match) {
    return new Date(dateString);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);

  // Rejeita datas inexistentes (ex.: 2026-02-31, que o JS empurraria para março)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return new Date(NaN);
  }

  return date;
};

/**
 * Converte uma Date em "AAAA-MM-DD" usando o horário LOCAL
 * (toISOString usaria UTC e poderia mudar o dia).
 */
export const toISODate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/** Data de hoje no formato "AAAA-MM-DD", no horário local. */
export const getTodayISO = (): string => toISODate(new Date());

export const formatMonth = (date: Date): string => {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) {
    return 'Data inválida';
  }
  
  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  
  return `${months[date.getMonth()]} de ${date.getFullYear()}`;
};

export const formatDate = (dateString: string): string => {
  const date = parseISO(dateString);
  
  if (isNaN(date.getTime())) {
    return 'Data inválida';
  }
  
  const day = date.getDate().toString().padStart(2, '0');
  const months = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
  ];
  
  return `${day} de ${months[date.getMonth()]}`;
};