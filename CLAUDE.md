# A Dois

PWA para casais (dieta, treino, compras, finanças). HTML, CSS e JS puros, sem build e sem framework. Banco no Supabase.
O app Android (Capacitor) só abre o site publicado.
O README tem 290 linhas: leia só a seção de que precisar.

## Comandos
- Instalar: `npm ci && npx playwright install chromium`
- Um assunto: `node --test --test-reporter=spec --test-name-pattern="código de barras" tests/app.test.cjs`
- Tudo (cerca de 2 min): `npm test`
- SQL (precisa de PostgreSQL): `PGHOST=localhost PGUSER=postgres bash tests/sql/run.sh`
- Ver o app: `python3 -m http.server 8000`

Enquanto trabalha, rode só os testes do assunto. Rode `npm test` uma vez, antes de terminar. Mudança só de texto não precisa de teste.

## Onde mexer
- `js/nucleo.js`: estado `S`, `load()`, `mut()`, fila sem internet, `APP_VERSION`
- `js/offline.js`: cópia do banco no celular e gravação sem internet, entre o `S.sb` e a rede
- `js/telas.js`: telas principais e ações (`ACT`). `js/folha.js`: folha do botão +
- `js/gestos.js`: arrastar e puxar. `js/voltar.js`: botão voltar do celular
- `js/treino.js` e `js/treino-local.js`: treino. O treino tem sincronização própria, diferente da fila do resto
- `js/alimentos.js`, `js/codigo.js`: montar prato, código de barras
- `js/financas.js`, `js/ofx.js`, `js/captura.js`: finanças, extrato, gastos automáticos
- `js/dados.js`: backup, CSV, importar receitas
- `supabase/functions/`: `gasto` (notificação do banco) e `push`

## Regras do código
- Todos os arquivos de `js/` dividem o escopo global. Nada de `import`/`export`. `js/inicio.js` é sempre o último.
- Arquivo novo em `js/`: incluir no `index.html`, no `SHELL` do `sw.js` e na tabela do README.
- Texto vindo do usuário ou do banco passa por `esc()` antes de ir para `innerHTML`.
- Telas precisam caber em 360 px de largura.
- Textos do app em português do Brasil, curtos e sem jargão.

## Banco
- Mudança no banco é um `.sql` novo na raiz, que possa rodar duas vezes sem erro. Incluir no README (ordem) e em `tests/sql/run.sh`.
- O script é rodado à mão no Supabase. O app tem que continuar funcionando antes disso (guarda no celular), e há teste desse caso.
- Tabela nova também entra em `TLOAD` (`js/offline.js`), para funcionar sem internet. Se tiver valor padrão ou ligação com outra, também em `OFF_DEF`, `OFF_CASC` e `OFF_NULL`.
- Tabela nova precisa de `couple_scope_table('nome')`, senão um casal vê os dados do outro.
- Nunca colocar chave secreta em `config.js` nem em `js/`: o repositório é público.

## Versão
- Os dois números são iguais: `CACHE` no `sw.js` e `APP_VERSION` no `js/nucleo.js`.
- Em branch, NÃO aumentar a versão. Aumentar uma vez só, no commit que entra na `main`.
- Publicar na `main` atualiza o app de quem usa.
- Trocar o supabase-js: `index.html`, `sw.js` (`LIB`), `package.json` e as duas Edge Functions.

## Cuidado
- `exercises.js` tem 47 KB em 4 linhas, e `js/capacitor.js` é biblioteca copiada. Não abrir inteiros; em buscas, usar `grep -o` ou excluir os dois.
- Sem acesso ao Google Fonts, o teste "abas: Corpo fica no Treino…" pode falhar pela fonte substituta. Confira isso antes de mexer no layout.
