# SuperPiggy nativo (experimento)

Experimento para levar o SuperPiggy para React Native. O app web (`../index.html`) continua sendo o app de verdade e não é tocado.

## Estado atual

A **lógica de cálculo e as regras que mudam os dados**, em TypeScript puro (`src/logic/`), sem telas:

| Arquivo | O que tem |
|---|---|
| `calc.ts` | cálculo do plano mês a mês (mesada, bônus, juros, gastos, presentes) |
| `state.ts` | valores iniciais, limpeza e migração dos dados salvos, regras de meses passados |
| `vault.ts` | cofre agora, mês em andamento, previsões, gastos sem dinheiro por trás |
| `dreams.ts` | divisão do cofre entre os sonhos (por ordem ou por porcentagem) |
| `planning.ts` | teto do bônus, projeção em anos, «quanto tempo leva» |
| `badges.ts` | conquistas e registro das já vistas |
| `actions.ts` | ações que mudam dados: confirmar/desfazer mês, gasto, presente, tarefa, sonhos (comprar, porcentagens, ordem), virar o ano, filhos, Ajustes do plano, desfazer |
| `clock.ts` | relógio injetável (os testes fixam a data) |

## Testes de paridade

```
node --test test/logic.test.ts test/actions.test.ts
```

Os dois testes rodam o **código do próprio `index.html`** e conferem se a versão em TypeScript dá o mesmo resultado
(números com tolerância de 1e-9):

- `logic.test.ts`: o cálculo. O gabarito (`tools/oracle.mjs`) carrega as funções de cálculo do `index.html` num sandbox do
  Node; `tools/cases.mjs` sorteia 183 planos com semente fixa (vários filhos, meses confirmados, gastos, presentes, sonhos
  por porcentagem, três datas e entradas hostis).
- `actions.test.ts`: as ações. `tools/appdriver.mjs` executa o `<script>` inteiro do app com uma página de mentira e
  dispara os mesmos cliques e envios de formulário do navegador. `tools/actioncases.mjs` sorteia 360 sequências de
  1 a 6 ações (com valores nas bordas: dinheiro por um triz, mês exatamente no limite do plano, criança tentando o que só
  o adulto pode). A cada passo comparam-se os avisos mostrados e o estado que ficou.

Se alguém mudar a regra no `index.html`, os testes acusam. Para provar que pegam erros, estrague de propósito uma regra em
`src/logic` e rode: deve falhar.

O gabarito lê trechos do `index.html` por número de linha (só o de cálculo) e confere o texto da primeira linha de cada
trecho. Se o `index.html` mudar de lugar, falha dizendo qual trecho se moveu: ajuste `SEGMENTS` em `tools/oracle.mjs`.

Precisa do Node 22.18 ou mais novo (roda TypeScript sem instalar nada).

## Como a tela deve usar as ações

Cada ação altera o estado no lugar e devolve `{toasts, alerts}` (chaves do dicionário de textos). Depois de cada ação a
tela faz o que o app web faz: `syncKid(S)`, salvar, redesenhar, e `afterRender(S)` (papel do adulto sem filho e
conquistas novas). Perguntas «tem certeza?» e o desfazer (`snapshot`/`restoreSnapshot`) são da tela.

## Ainda não feito

Telas, armazenamento no aparelho, textos em três idiomas, backup em arquivo (.xlsx e .json), simuladores e a lógica do «Aprender», notificações, build para iPhone.
O projeto Expo mora fora do OneDrive (`C:\dev\superpiggy-native`) e recebe esta pasta com `npm run sync-logic`.
