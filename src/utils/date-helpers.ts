/** Quantos dias tem o mês (monthIndex: 0 = janeiro). Aceita índices fora de 0-11. */
export const daysInMonth = (year: number, monthIndex: number): number =>
  new Date(year, monthIndex + 1, 0).getDate();

/**
 * Data no dia pedido do mês pedido, limitada ao último dia do mês.
 * Ex.: dia 31 em fevereiro vira 28 (ou 29), em vez de estourar para março.
 * Aceita monthIndex fora de 0-11 (ex.: 13 = fevereiro do ano seguinte).
 */
export const getDateInMonth = (year: number, monthIndex: number, day: number): Date => {
  const first = new Date(year, monthIndex, 1);
  const lastDay = daysInMonth(first.getFullYear(), first.getMonth());
  return new Date(first.getFullYear(), first.getMonth(), Math.min(day, lastDay));
};

/**
 * Soma (ou subtrai) meses mantendo o dia, e limita ao último dia do mês de destino:
 * 31/01 + 1 mês = 28/02 (e não 03/03). O dia original sempre vem da data de partida,
 * então 31/01 + 2 meses = 31/03.
 */
export const addMonths = (date: Date, months: number): Date => {
  if (isNaN(date.getTime())) return new Date(NaN);

  const target = getDateInMonth(date.getFullYear(), date.getMonth() + months, date.getDate());
  const result = new Date(date);
  result.setFullYear(target.getFullYear(), target.getMonth(), target.getDate());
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