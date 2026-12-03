import type { Category, Expense, Member } from '../types/finance';
import { parseISO, toISODate } from './date-helpers';

/* -------------------------------------------------------------------------- */
/*  Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type StatementRowKind = 'expense' | 'payment' | 'credit' | 'invalid';

export interface StatementRow {
  /** Linha no arquivo (1 = cabeçalho). */
  line: number;
  /** Texto original da coluna de título. */
  title: string;
  /** Título sem o sufixo de parcela ("... - Parcela 3/12"). */
  description: string;
  /** Data no formato AAAA-MM-DD. Vazio se a linha for inválida. */
  date: string;
  /** Valor absoluto, em reais. */
  amount: number;
  kind: StatementRowKind;
  installment?: { current: number; total: number };
  error?: string;
}

export type ParseStatementResult =
  | { ok: true; rows: StatementRow[] }
  | { ok: false; error: string };

export type SuggestionSource = 'learned' | 'rule' | 'none';

export interface CategorySuggestion {
  category: string;
  source: SuggestionSource;
}

/* -------------------------------------------------------------------------- */
/*  Texto                                                                      */
/* -------------------------------------------------------------------------- */

/** Minúsculas, sem acentos e sem pontuação: "Dl*99 Ride" -> "dl 99 ride". */
export const normalizeText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/* -------------------------------------------------------------------------- */
/*  CSV                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Lê um CSV respeitando aspas ("34,50"), aspas escapadas (""), quebras de linha
 * CRLF/LF e BOM. O separador (vírgula ou ponto e vírgula) é detectado na primeira linha.
 */
export function parseCSV(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, '');
  const firstLine = input.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const endRow = () => {
    row.push(field);
    field = '';
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      endRow();
    } else {
      field += char;
    }
  }

  endRow();
  return rows;
}

/* -------------------------------------------------------------------------- */
/*  Valores e datas                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Converte valores no padrão brasileiro: "34,50", "1.234,56", "- 1.178,00", "R$ 12,30".
 * Devolve null quando não dá para ter certeza (ex.: "1.234" é ambíguo).
 */
export function parseAmount(raw: string): number | null {
  let text = raw.replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!text) return null;

  let negative = false;
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }

  if (text.includes(',')) {
    text = text.replace(/\./g, '').replace(',', '.');
  } else if (/\.\d{3}$/.test(text)) {
    return null;
  }

  if (!/^\d+(\.\d+)?$/.test(text)) return null;

  const value = Math.round(parseFloat(text) * 100) / 100;
  return negative ? -value : value;
}

/** Aceita AAAA-MM-DD e DD/MM/AAAA. Devolve AAAA-MM-DD ou null se a data não existir. */
export function parseStatementDate(raw: string): string | null {
  const text = raw.trim();
  let iso = text;

  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (br) iso = `${br[3]}-${br[2]}-${br[1]}`;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;

  const date = parseISO(iso);
  return isNaN(date.getTime()) ? null : toISODate(date);
}

/* -------------------------------------------------------------------------- */
/*  Parcelas                                                                   */
/* -------------------------------------------------------------------------- */

const INSTALLMENT_PATTERNS = [
  /\s*-?\s*parcela\s+(\d+)\s*\/\s*(\d+)\s*$/i, // "... - Parcela 3/12"
  /\s+-\s+(\d+)\s*\/\s*(\d+)\s*$/, // "iFood - NuPay - 1/2"
];

export function parseInstallment(title: string): {
  baseTitle: string;
  installment?: { current: number; total: number };
} {
  const text = title.trim();

  for (const pattern of INSTALLMENT_PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;

    const current = Number(match[1]);
    const total = Number(match[2]);

    if (total >= 2 && current >= 1 && current <= total) {
      return { baseTitle: text.slice(0, match.index).trim(), installment: { current, total } };
    }
  }

  return { baseTitle: text };
}

/* -------------------------------------------------------------------------- */
/*  Leitura da fatura                                                          */
/* -------------------------------------------------------------------------- */

const COLUMN_ALIASES = {
  date: ['date', 'data'],
  title: ['title', 'titulo', 'descricao', 'description', 'estabelecimento'],
  amount: ['amount', 'valor'],
};

const findColumn = (header: string[], aliases: string[]): number =>
  header.findIndex((name) => aliases.includes(normalizeText(name)));

export function parseStatement(text: string): ParseStatementResult {
  const table = parseCSV(text);

  if (table.length === 0) {
    return { ok: false, error: 'O arquivo está vazio.' };
  }

  const [header, ...body] = table;
  const dateCol = findColumn(header, COLUMN_ALIASES.date);
  const titleCol = findColumn(header, COLUMN_ALIASES.title);
  const amountCol = findColumn(header, COLUMN_ALIASES.amount);

  if (dateCol < 0 || titleCol < 0 || amountCol < 0) {
    return {
      ok: false,
      error:
        'Formato não reconhecido. A primeira linha precisa ter as colunas "date", "title" e "amount" (fatura do cartão do Nubank).',
    };
  }

  if (body.length === 0) {
    return { ok: false, error: 'O arquivo tem só o cabeçalho, sem nenhum lançamento.' };
  }

  const rows: StatementRow[] = body.map((cells, index) => {
    const line = index + 2;
    const title = (cells[titleCol] ?? '').replace(/\s+/g, ' ').trim();
    const date = parseStatementDate(cells[dateCol] ?? '');
    const signedAmount = parseAmount(cells[amountCol] ?? '');
    const { baseTitle, installment } = parseInstallment(title);

    const invalid = (error: string): StatementRow => ({
      line,
      title,
      description: baseTitle || title,
      date: date ?? '',
      amount: signedAmount === null ? 0 : Math.abs(signedAmount),
      kind: 'invalid',
      error,
    });

    if (!title) return invalid('Sem descrição.');
    if (!date) return invalid('Data inválida.');
    if (signedAmount === null) return invalid('Valor inválido.');
    if (signedAmount === 0) return invalid('Valor zero.');

    const kind: StatementRowKind =
      signedAmount > 0
        ? 'expense'
        : /pagamento|payment/.test(normalizeText(title))
          ? 'payment'
          : 'credit';

    return {
      line,
      title,
      description: baseTitle,
      date,
      amount: Math.abs(signedAmount),
      kind,
      ...(kind === 'expense' && installment ? { installment } : {}),
    };
  });

  return { ok: true, rows };
}

/* -------------------------------------------------------------------------- */
/*  Categorias                                                                 */
/* -------------------------------------------------------------------------- */

/** Palavras já normalizadas (sem acento, minúsculas). Procuradas dentro do título. */
const CATEGORY_RULES: { category: string; keywords: string[] }[] = [
  {
    category: 'Transporte',
    keywords: ['99 ride', 'uber', 'cabify', 'estacionamento', 'pedagio', 'sem parar', 'ipiranga'],
  },
  {
    category: 'Streaming',
    keywords: [
      'spotify', 'amazonprime', 'amazon prime', 'crunchyroll', 'google one', 'netflix',
      'disney', 'hbo', 'youtube', 'deezer', 'globoplay', 'paramount',
    ],
  },
  {
    category: 'Contas',
    keywords: ['claro', 'enel', 'sabesp', 'copel', 'cemig', 'energia', 'internet', 'telefon'],
  },
  {
    category: 'Saúde',
    keywords: [
      'droga', 'farmacia', 'ola doutor', 'doutor', 'clinica', 'hospital',
      'laboratorio', 'unimed', 'dentist', 'odonto',
    ],
  },
  {
    category: 'Alimentação',
    keywords: [
      'ifood', 'padaria', 'carne', 'restaurante', 'lanchonete', 'pizza', 'hamburguer',
      'supermercado', 'atacadao', 'assai', 'acougue', 'hortifruti', 'sorvete', 'cafeteria', 'mercadinho',
    ],
  },
  {
    category: 'Lazer',
    keywords: ['steam', 'playstation', 'xbox', 'nintendo', 'cinema', 'ingresso', 'teatro'],
  },
  {
    category: 'Educação',
    keywords: ['udemy', 'alura', 'coursera', 'curso', 'escola', 'faculdade', 'livraria'],
  },
  { category: 'Moradia', keywords: ['aluguel', 'condominio', 'leroy', 'telhanorte'] },
  { category: 'Vestuário', keywords: ['renner', 'riachuelo', 'zara', 'shein', 'hering'] },
];

const FALLBACK_CATEGORY = 'Outros';

/** Chave usada para "lembrar" a categoria escolhida para um estabelecimento. */
export const learnKey = (description: string): string => normalizeText(description);

/**
 * Sugere uma categoria: primeiro o que você já corrigiu antes, depois as regras
 * por palavra, e por fim "Outros". Só sugere categorias que existem na lista atual.
 */
export function suggestCategory(
  description: string,
  learned: Record<string, string>,
  categories: Category[],
): CategorySuggestion {
  const names = new Set(categories.map((category) => category.name));
  const fallback = names.has(FALLBACK_CATEGORY) ? FALLBACK_CATEGORY : (categories[0]?.name ?? '');
  const normalized = normalizeText(description);

  const remembered = learned[learnKey(description)];
  if (remembered && names.has(remembered)) {
    return { category: remembered, source: 'learned' };
  }

  const haystack = ` ${normalized} `;
  for (const rule of CATEGORY_RULES) {
    if (!names.has(rule.category)) continue;
    if (rule.keywords.some((keyword) => haystack.includes(keyword))) {
      return { category: rule.category, source: 'rule' };
    }
  }

  return { category: fallback, source: 'none' };
}

/* -------------------------------------------------------------------------- */
/*  Duplicados e conversão para Expense                                        */
/* -------------------------------------------------------------------------- */

const toCents = (value: number): number => Math.round(value * 100);

/** Mesma data + mesmo nome + mesmo valor = mesmo gasto. */
export const expenseKey = (date: string, description: string, amount: number): string =>
  `${date}|${normalizeText(description)}|${toCents(amount)}`;

/** Soma em centavos para não acumular erro de ponto flutuante. */
export const sumAmounts = (values: number[]): number =>
  values.reduce((total, value) => total + toCents(value), 0) / 100;

/**
 * Parcelas da mesma compra recebem o mesmo groupId, mesmo vindo em faturas
 * diferentes. Isso permite "excluir todas as parcelas" como nos gastos cadastrados à mão.
 */
const installmentGroupId = (row: StatementRow, member: Member): string =>
  `import:${normalizeText(row.description).replace(/ /g, '-')}:${row.installment?.total}:${toCents(row.amount)}:${member}`;

/**
 * Converte uma linha da fatura em Expense. Não gera parcelas extras:
 * a fatura já traz só a parcela do mês.
 */
export function rowToExpense(row: StatementRow, category: string, member: Member): Expense {
  const expense: Expense = {
    id: crypto.randomUUID(),
    description: row.description,
    amount: row.amount,
    category,
    member,
    date: row.date,
    isInstallment: Boolean(row.installment),
  };

  if (row.installment) {
    expense.totalInstallments = row.installment.total;
    expense.currentInstallment = row.installment.current;
    expense.groupId = installmentGroupId(row, member);
  }

  return expense;
}
