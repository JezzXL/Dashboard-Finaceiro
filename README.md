# 💸 FamilyCash — Dashboard Financeiro Familiar

Aplicação web para controlar os **gastos do dia a dia da família**. Registre despesas, parcelamentos e assinaturas, e acompanhe tudo por mês, por membro e por categoria em gráficos e listas.

Todos os dados ficam salvos **no seu próprio navegador** (`localStorage`). Não há servidor, login nem conta.

---

## ✨ Funcionalidades

- **Resumo mensal:** gasto total da família e total individual de cada membro (Davyd, Adriana e Denis).
- **Navegação por mês:** avance e volte entre os meses; todo o dashboard se atualiza.
- **Gráficos:** gastos por membro (barras) e distribuição por categoria (pizza).
- **Lançamento de gastos:** descrição, valor, quem gastou, data e categoria.
- **Parcelamentos:** ao marcar um gasto como parcelado, as parcelas futuras são geradas automaticamente, uma por mês, no formato `Parcela 2/6`.
- **Assinaturas recorrentes:** cadastre Netflix, Spotify etc. e o app gera o gasto mensal sozinho. Dá para pausar/reativar ou excluir a assinatura.
- **Importação da fatura do Nubank (CSV):** envie o arquivo exportado pelo app do banco e confira tudo antes de gravar.
  - Ignora os "Pagamento recebido" (não são gastos) e reconhece parcelas como `Parcela 3/12` e `NuPay - 1/2`, lançando só a parcela que veio na fatura.
  - Sugere a categoria pelo nome do estabelecimento e **lembra as correções que você fizer** para as próximas faturas.
  - Mostra o total para você comparar com a fatura e marca os gastos que já estavam lançados, para não duplicar.
  - Cobranças que já estão cobertas por uma assinatura (mesmo nome, no mesmo mês) vêm desmarcadas como "Já coberto por uma assinatura", para não contar em dobro.
- **Backup e restauração (JSON):** baixe um arquivo com todos os seus dados e restaure em outro navegador, computador ou celular.
  - O arquivo é validado por inteiro antes de qualquer mudança: se algo estiver errado, **nada é alterado**.
  - Restaurar substitui os dados atuais, e o app oferece baixar antes uma cópia do que será substituído.
- **Transformar lançamento em assinatura:** no "Editar lançamento", marque "Transformar em assinatura" (só em lançamentos comuns). O app cria a assinatura com os dados do formulário, cobra no dia do lançamento e passa a lançar os próximos meses sozinho. Lançamentos com o mesmo nome em outros meses (como os de faturas anteriores) podem ser vinculados juntos, sem duplicar.
- **Lista de transações** com:
  - filtro por membro ou por categoria;
  - visão geral e visão detalhada;
  - edição e exclusão de gastos (em parcelados, você escolhe excluir só uma parcela ou todo o grupo).
- **Categorias personalizadas:** 10 categorias padrão e possibilidade de criar novas, com emoji e cor, ao lançar um gasto.
- **Menu lateral:** Dashboard, Transações e Assinaturas rolam a página até a seção e o item da seção que está à vista fica destacado. Um cartão lembra que os dados ficam só neste navegador e abre o backup.
- **Gerenciador de categorias:** o botão de etiquetas no cabeçalho lista cada categoria com quantos gastos e assinaturas a usam e permite excluir as que não estão em uso. Sempre sobra pelo menos uma categoria.

---

## 🛠️ Tecnologias

| Tecnologia | Uso |
| --- | --- |
| [React 19](https://react.dev/) | Interface |
| [TypeScript](https://www.typescriptlang.org/) | Tipagem |
| [Vite 7](https://vite.dev/) | Servidor de desenvolvimento e build |
| [Tailwind CSS 4](https://tailwindcss.com/) | Estilização |
| [Recharts](https://recharts.org/) | Gráficos |
| [Lucide React](https://lucide.dev/) | Ícones |
| `clsx` + `tailwind-merge` | Composição de classes CSS |
| ESLint | Qualidade de código |

---

## 🚀 Como rodar o projeto

**Pré-requisitos:** [Node.js](https://nodejs.org/) 18 ou superior e npm.

```bash
# 1. Instale as dependências
npm install

# 2. Inicie o servidor de desenvolvimento
npm run dev
```

Depois abra o endereço mostrado no terminal (normalmente `http://localhost:5173`).

### Scripts disponíveis

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Inicia o ambiente de desenvolvimento |
| `npm run build` | Checa os tipos (`tsc -b`) e gera a build de produção em `dist/` |
| `npm run preview` | Serve localmente a build de produção |
| `npm run lint` | Roda o ESLint no projeto |

---

## 📁 Estrutura do projeto

```
src/
├── components/
│   ├── dashboard/
│   │   ├── Summary.tsx            # Cards de total da família e por membro
│   │   ├── Charts.tsx             # Gráficos de barras e pizza
│   │   ├── SubscriptionList.tsx   # Lista e controle de assinaturas
│   │   └── TransactionList.tsx    # Lista de gastos com filtros
│   ├── forms/
│   │   ├── AddExpenseForm.tsx     # Novo gasto (com parcelamento)
│   │   ├── EditExpenseForm.tsx    # Edição de gasto
│   │   ├── AddSubscriptionForm.tsx# Nova assinatura
│   │   ├── ImportStatementForm.tsx# Importação da fatura do Nubank (CSV)
│   │   └── CategorySelector.tsx   # Escolha/criação de categoria
│   └── settings/
│       ├── BackupManager.tsx      # Baixar e restaurar backup
│       └── CategoryManager.tsx    # Uso de cada categoria e exclusão
├── context/
│   ├── FinanceContext.tsx         # Definição do contexto e seus tipos
│   └── FinanceProvider.tsx        # Estado global + persistência no localStorage
├── hooks/
│   ├── useActiveSection.ts        # Seção da página à vista (destaca o item do menu)
│   └── useFinance.ts              # Hook para acessar o contexto
├── types/
│   └── finance.ts                 # Expense, Subscription, Category, Member...
├── utils/
│   ├── backup-helpers.ts          # Formato do backup, validação e download
│   ├── category-helpers.ts        # Uso de cada categoria (gastos e assinaturas)
│   ├── constants.ts               # Membros da família (nome, cor, ícone)
│   ├── currency-helpers.ts        # Formatação em Real (BRL)
│   ├── date-helpers.ts            # Datas no horário local, soma de meses sem estourar o fim do mês e formatação pt-BR
│   ├── default-categories.ts      # Categorias iniciais
│   ├── expense-helpers.ts         # Geração das parcelas
│   ├── statement-import.ts        # Leitura do CSV, valores, parcelas, categorias e duplicados
│   └── subscription-helpers.ts    # Gastos que faltam para cada assinatura e limpeza de cópias
├── App.tsx                        # Layout principal, sidebar e modais
├── main.tsx                       # Ponto de entrada
└── index.css                      # Tailwind e tema de cores
```

---

## 🧠 Como funciona

### Estado global
Todo o estado vive no `FinanceProvider` e é acessado em qualquer componente pelo hook `useFinance()`. Ele expõe:

- **Dados:** `expenses`, `subscriptions`, `categories` e `selectedMonth`.
- **Ações:** `addExpense`, `importExpenses`, `saveCategoryRules`, `replaceAllData`, `updateExpense`, `deleteExpense`, `addSubscription`, `toggleSubscription`, `deleteSubscription`, `convertExpenseToSubscription`, `addCategory`, `deleteCategory` (recusa categorias em uso) e `setSelectedMonth`.

### Persistência
Os dados são salvos automaticamente no `localStorage` com estas chaves:

| Chave | Conteúdo |
| --- | --- |
| `@FamilyFinance:expenses` | Gastos |
| `@FamilyFinance:subscriptions` | Assinaturas |
| `@FamilyFinance:categories` | Categorias |
| `@FamilyFinance:categoryRules` | Categorias aprendidas na importação |

### Modelo de dados

```ts
type Member = 'Davyd' | 'Adriana' | 'Denis';

interface Expense {
  id: string;
  description: string;
  amount: number;
  category: string;
  member: Member;
  date: string;                 // AAAA-MM-DD
  isInstallment: boolean;
  totalInstallments?: number;
  currentInstallment?: number;
  groupId?: string;             // liga todas as parcelas de uma compra
  isSubscription?: boolean;
  subscriptionId?: string;      // liga o gasto à assinatura
  adopted?: boolean;            // lançamento real ligado a uma assinatura depois de existir
}

interface Subscription {
  id: string;
  description: string;
  amount: number;
  category: string;
  member: Member;
  startDate: string;
  isActive: boolean;
  dayOfMonth: number;
  aliases?: string[];           // nomes com que a cobrança aparece na fatura
}

interface Category {
  id: string;
  name: string;
  icon: string;                 // emoji
  color: string;
  createdAt: string;
}
```

**Valores em reais.** Os valores são guardados em reais (`number`) e exibidos com 2 casas. Os formulários exigem valor de pelo menos R$ 0,01 e arredondam para centavos. Não foi feita a migração para centavos inteiros: em um teste com 300 mil somas aleatórias (até 400 gastos de R$ 0,01 a R$ 8.000,00) o valor exibido nunca diferiu do cálculo exato.

### Parcelamentos
`generateInstallments` (em `utils/expense-helpers.ts`) recebe o gasto base e cria uma despesa por mês, todas com o mesmo `groupId`. Isso permite excluir o grupo inteiro de uma vez.

### Importação da fatura
`utils/statement-import.ts` lê o CSV do Nubank (`date,title,amount`), converte valores no padrão brasileiro (`"1.234,56"`) e separa cada linha em gasto, pagamento da fatura, crédito ou linha inválida. Parcelas da mesma compra recebem o mesmo `groupId`, mesmo vindas em faturas diferentes, para poder excluí-las juntas. Um gasto é considerado duplicado quando já existe outro com a mesma data, nome e valor.

### Backup
O arquivo `familycash-backup-AAAA-MM-DD.json` tem `app`, `version`, `exportedAt` e `data` (gastos, assinaturas, categorias e regras de categoria). Ao restaurar, `utils/backup-helpers.ts` valida cada registro (datas reais, valores positivos, membros conhecidos, identificadores únicos, dias do mês de 1 a 31) e recusa o arquivo inteiro se houver qualquer problema. O campo `version` permite migrar backups antigos quando o formato dos dados mudar. O botão de baixar confere o arquivo com o mesmo validador antes de entregá-lo: se algum dado não puder ser restaurado depois (por exemplo, um gasto com valor zero), ele não baixa e explica qual item corrigir.

### Assinaturas
Para cada assinatura ativa, o app mantém os gastos mensais correspondentes numa janela de **12 meses para trás até 3 meses à frente**, respeitando a data de início. Em meses mais curtos, a cobrança cai no último dia (dia 31 vira 28/29 em fevereiro e 30 em abril, por exemplo).

Cada assinatura tem **no máximo um gasto por mês**: se já existe algum gasto dela naquele mês (mesmo em outro dia, como um lançamento real da fatura), o app não gera outro. Os gastos que faltam são completados em **três momentos, sem usar `useEffect`**: ao abrir o app (na inicialização do estado), ao adicionar ou reativar uma assinatura e ao restaurar um backup. Como a checagem de "já existe" sempre roda sobre a lista atual, o modo estrito do React (que repete efeitos em desenvolvimento) não consegue duplicar gastos. Cópias **idênticas** deixadas por versões antigas são removidas; cópias que você editou e gastos lançados à mão nunca são tocados.

Ao **excluir uma assinatura**, os gastos que ela gerou saem, mas os lançamentos reais ligados a ela (`adopted`) continuam, só que sem o vínculo.

**Transformar um lançamento em assinatura:** `convertExpenseToSubscription` grava as edições do formulário, liga o lançamento (e os vinculados, que o provider confere de novo) à nova assinatura como `adopted`, e gera os meses seguintes. A assinatura começa no lançamento mais antigo vinculado e guarda os nomes originais da fatura em `aliases`, que a importação usa para reconhecer a cobrança do mês seguinte.

---

## ⚠️ Limitações conhecidas

- **Os dados ficam só no navegador.** Limpar os dados do site ou trocar de navegador/computador apaga ou esconde tudo. O backup é **manual**: guarde o arquivo em um lugar seguro e gere um novo de tempos em tempos.
- **Sem sincronização entre dispositivos.**
- **Importação só da fatura de cartão do Nubank (CSV).** O extrato da conta tem outras colunas e ainda não é lido. Créditos e estornos (valores negativos que não são pagamento) são ignorados, porque o app ainda não lança valores negativos.
- **Categorias por palavra-chave:** estabelecimentos sem regra (Mercado Livre, Amazon etc.) vão para "Outros" até você corrigir uma vez.
- **Assinaturas não podem ser editadas** (valor, dia ou nome) depois de criadas: para mudar, exclua e crie de novo. Lançamentos reais vinculados são preservados ao excluir.
- **Gastos de assinatura apagados voltam:** como os gastos são gerados a partir da assinatura, um gasto apagado reaparece quando o app é aberto de novo. Para parar de gerar, pause ou exclua a assinatura.
- **Menu lateral só no desktop:** a sidebar aparece em telas largas (a partir de 1024 px); no celular os atalhos ficam no cabeçalho.
- **Valores em `number`:** os cálculos usam ponto flutuante, o que pode gerar diferenças de centavos em somas grandes.

---

## 🗺️ Ideias para o futuro

- [x] Backup e restauração (JSON)
- [ ] Exportar para CSV/Excel
- [ ] Importar o extrato da conta do Nubank
- [ ] Testes automatizados para `currency-helpers`, `date-helpers` e `expense-helpers`
- [ ] Metas e limites de gasto por categoria ou membro
- [ ] Comparativo entre meses
- [x] Gerenciador de categorias (ver uso e excluir)
- [ ] Editar assinatura (valor, dia e nome)
- [ ] Renomear categorias (gastos, assinaturas e regras guardam o nome da categoria)
- [ ] Receitas e saldo do mês
- [ ] Modo escuro

---

## 📄 Licença

Projeto de uso pessoal. Defina aqui a licença, caso queira publicá-lo.
