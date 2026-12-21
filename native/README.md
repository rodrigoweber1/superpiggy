# SuperPiggy nativo (experimento)

Experimento para levar o SuperPiggy para React Native. O app web (`../index.html`) continua sendo o app de verdade e não é tocado.

## Estado atual

Só a **lógica de cálculo**, em TypeScript puro (`src/logic/`), sem telas:

| Arquivo | O que tem |
|---|---|
| `calc.ts` | cálculo do plano mês a mês (mesada, bônus, juros, gastos, presentes) |
| `state.ts` | valores iniciais, limpeza e migração dos dados salvos, regras de meses passados |
| `vault.ts` | cofre agora, mês em andamento, previsões, gastos sem dinheiro por trás |
| `dreams.ts` | divisão do cofre entre os sonhos (por ordem ou por porcentagem) |
| `planning.ts` | teto do bônus, projeção em anos, «quanto tempo leva» |
| `badges.ts` | conquistas |
| `clock.ts` | relógio injetável (os testes fixam a data) |

## Teste de paridade

```
node --test test/logic.test.ts
```

O teste roda o código **do próprio `index.html`** num sandbox do Node (`tools/oracle.mjs`), sobre 183 planos
sorteados com semente fixa (`tools/cases.mjs`: vários filhos, meses confirmados, gastos, presentes, sonhos por
porcentagem, três datas diferentes e entradas hostis), e confere se a versão em TypeScript dá os mesmos números
(tolerância de 1e-9). Se alguém mudar a regra no `index.html`, o teste acusa.

O gabarito lê trechos do `index.html` por número de linha e confere o texto da primeira linha de cada trecho.
Se o `index.html` mudar de lugar, ele falha com a mensagem dizendo qual trecho se moveu: ajuste `SEGMENTS` em `tools/oracle.mjs`.

Precisa do Node 22.18 ou mais novo (roda TypeScript sem instalar nada).

## Ainda não feito

Projeto Expo, telas, armazenamento no aparelho, textos em três idiomas, backup em arquivo, notificações, build para iPhone.
