export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat('pt-BR', { 
    style: 'currency', 
    currency: 'BRL' 
  }).format(value);
};


/**
 * Lê o valor digitado em um campo numérico e devolve reais com 2 casas decimais.
 * Devolve null se for inválido: vazio, não numérico, zero ou negativo (inclusive quando
 * arredondar para centavos resulta em zero).
 */
export const parseMoneyInput = (raw: string): number | null => {
  const text = raw.trim();
  if (text === '') return null;

  const value = Number(text);
  if (!Number.isFinite(value)) return null;

  const rounded = Math.round(value * 100) / 100;
  return rounded > 0 ? rounded : null;
};
