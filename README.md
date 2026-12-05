# A Dois

App de celular (PWA) para casais: dieta, treino, lista de compras e finanças, cada pessoa no seu espaço e o casal compartilhando o que é dos dois. Os dados ficam no [Supabase](https://supabase.com) e os avisos chegam pelo app [ntfy](https://ntfy.sh).

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | A estrutura das telas. |
| `styles.css` | Os estilos. |
| `js/*.js` | O código, em partes (veja abaixo). |
| `config.js` | Endereço e chave pública do Supabase. |
| `exercises.js` | Catálogo de exercícios com imagens. |
| `sw.js` | Service worker: guarda os arquivos do app para abrir mais rápido. |
| `manifest.webmanifest`, `icon-*.png` | Instalação na tela inicial do celular. |
| `*.sql` | Scripts do banco de dados (veja a ordem abaixo). |
| `android/` | App Android "A Dois · Gastos", que repassa as notificações do banco (veja Gastos automáticos). |

### O código em `js/`

Não há build: o `index.html` carrega os arquivos nesta ordem, e todos compartilham o mesmo escopo global. Um arquivo pode usar o que foi definido nos anteriores. O que é usado só depois que o app abre (dentro de funções) pode estar em qualquer um deles.

| Arquivo | Conteúdo |
|---|---|
| `nucleo.js` | Utilidades, dados fixos, estado (`S`), carga dos dados e modo sem internet. |
| `telas.js` | Desenho das telas principais e ações gerais (`ACT`). |
| `agenda.js` | Calendário, tipos de dia, Nós, cronômetro de descanso, exclusão com "Desfazer". |
| `treino.js` | Navegação, gráficos, treinos, histórico e estatísticas. |
| `dados.js` | Backup, importação e exportação (JSON e CSV). |
| `alimentos.js` | Tabela de alimentos, montar prato e calculadora de meta. |
| `financas.js` | Finanças do casal. |
| `relatorio.js` | Relatório mensal do casal (aba Nós). |
| `push.js` | Notificação direta no celular (Web Push). |
| `captura.js` | Gastos automáticos: o endereço pessoal que recebe as notificações do banco. |
| `inicio.js` | Login, casal, tempo real e início do app. Precisa ser o último. |

Ao criar um arquivo novo, inclua-o no `index.html` e na lista `SHELL` do `sw.js`.

## Instalação

### 1. Banco de dados (Supabase)

Crie um projeto no Supabase. No **SQL Editor** (New query → cole o script inteiro → Run), rode os scripts **nesta ordem**:

1. **Script base do guia de instalação**: cria as tabelas principais (`people`, `weights`, `meals`, `meal_log`, `shopping`, treinos etc.). Ele não está neste repositório.
2. **`financas.sql`**: tabelas de finanças e lembretes de contas.
3. **`dieta_padrao.sql`**: tabela da dieta padrão.
4. **`alimentos_e_meta.sql`**: alimentos criados em "Montar prato" e respostas da calculadora da meta no banco. Sem ele, os dois ficam só no celular. Na primeira abertura depois dele, o app envia o que estava guardado no celular.
5. **`casais.sql`**: separa os dados por casal. Cada conta só vê o próprio casal. Ele precisa que as tabelas dos passos 1 a 3 já existam.
6. **`avisos_por_casal.sql`**: avisos (compras, refeições, treinos e contas) só para o próprio casal, pelo ntfy e pela notificação direta. Se rodar de novo o `financas.sql` ou o `casais.sql`, rode este depois.
7. **`gastos_detectados.sql`**: gastos reconhecidos pelas notificações do banco (veja [Gastos automáticos](#5-gastos-automáticos-android)). Precisa dos passos 2, 5 e 6.
8. **`renda_por_mes.sql`**: renda variável. Em Finanças › Orçamento › Renda mensal, o valor de cada renda pode mudar só num mês; os outros continuam com o valor padrão, e a divisão proporcional dos gastos do casal segue a renda do mês do gasto. Precisa dos passos 2 e 5. Sem ele, cada renda tem um valor só.
9. **`metas.sql`**: metas do casal ou separadas (só de uma pessoa). Com prazo, o app calcula quanto guardar por mês (na meta do casal, cada um na proporção da renda) e tira esse valor da sobra do mês no Orçamento. Precisa do passo 2. Sem ele, toda meta é do casal.

Quem já tem o app funcionando só precisa rodar os scripts novos. O `alimentos_e_meta.sql` funciona antes ou depois do `casais.sql`.

Todos podem ser rodados de novo sem apagar nada.

> **Atenção à segurança.** Antes do `casais.sql`, as tabelas usam uma regra que deixa qualquer conta logada ver tudo. Isso só serve enquanto existe um único casal. Se você rodar de novo o script base do guia, rode o `casais.sql` logo depois.
>
> Para conferir se está tudo fechado, rode no SQL Editor:
>
> ```sql
> select tablename, policyname, qual
> from pg_policies
> where schemaname = 'public' and (qual = 'true' or with_check = 'true');
> ```
>
> Se o resultado vier **vazio**, nenhuma tabela está aberta para todos.

### 2. `config.js`

Em **Project Settings → API** do Supabase, copie a URL do projeto e a chave **publishable/anon** para o `config.js`:

```js
window.APP_CONFIG = {
  SUPABASE_URL: "https://SEU-PROJETO.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_..."
};
```

Essa chave pode ficar no repositório: ela é pública por natureza. Quem protege os dados são as regras de acesso (RLS) criadas pelo `casais.sql`. **Nunca** coloque aqui a chave `service_role` ou `secret`.

### 3. Publicar

É um site estático, sem build. Qualquer hospedagem serve (GitHub Pages, Netlify, Vercel…). Para testar no computador:

```bash
python3 -m http.server 8000
```

Depois abra `http://localhost:8000`.

### 4. Avisos no celular

Cada celular escolhe como receber os lembretes de refeição e treino, as compras feitas pela outra pessoa e as contas a pagar: pela **notificação direta** (sem instalar nada), pelo **ntfy** ou pelos dois. Os avisos são enviados pelo próprio banco, com as extensões `pg_cron` e `pg_net` (os scripts SQL já ativam as duas).

#### Pelo ntfy

1. Instale o app **ntfy** no celular.
2. No A Dois, vá em **Mais → Ajustes → Avisos no celular** e copie o código.
3. No ntfy, toque em **+** e cole o código.

Os tópicos do ntfy são públicos: quem souber o código consegue ler os avisos. Por isso, não compartilhe o código.

#### Notificação direta (Web Push)

Configura-se uma vez para o app todo. Depois, cada pessoa ativa no próprio celular.

1. **Gere o par de chaves** (em qualquer computador com Node):
   ```bash
   npx web-push generate-vapid-keys
   ```
2. **Chave pública no app:** cole a *Public Key* em `VAPID_PUBLIC_KEY`, no `config.js`, e publique o app de novo. Essa pode ficar no repositório; a *Private Key* não.
3. **Publique a Edge Function** `supabase/functions/push` com a [Supabase CLI](https://supabase.com/docs/guides/cli). Use as duas chaves geradas, um e-mail seu de contato e um segredo novo (por exemplo, o resultado de `openssl rand -hex 32`):
   ```bash
   supabase login
   ```
   ```bash
   supabase link --project-ref SEU-PROJETO
   ```
   ```bash
   supabase secrets set VAPID_PUBLIC_KEY=CHAVE-PUBLICA VAPID_PRIVATE_KEY=CHAVE-PRIVADA VAPID_SUBJECT=mailto:SEU-EMAIL PUSH_SECRET=SEGREDO
   ```
   ```bash
   supabase functions deploy push --no-verify-jwt
   ```
   O `--no-verify-jwt` é necessário porque quem chama a função é o banco, com o `PUSH_SECRET`, e não um usuário logado.
4. **Diga ao banco onde está a função:** rode o `avisos_por_casal.sql` e depois, no SQL Editor, com o mesmo segredo do passo 3:
   ```sql
   insert into public.app_secrets (key, value) values
     ('push_url', 'https://SEU-PROJETO.supabase.co/functions/v1/push'),
     ('push_secret', 'SEGREDO')
   on conflict (key) do update set value = excluded.value;
   ```
   A tabela `app_secrets` não aparece para o app: só o banco lê.
5. **No celular:** Mais → Ajustes → Avisos no celular → **Ativar neste celular**, e depois **Enviar teste**. No iPhone (iOS 16.4 ou mais novo), antes instale o app na Tela de Início e abra por ela.

Se um celular for trocado ou desativar as notificações, a inscrição antiga é apagada sozinha no próximo envio.

### 5. Gastos automáticos (Android)

Quando o banco ou a carteira avisam no celular que houve uma compra, o gasto aparece em **Finanças › Gastos**, no cartão **Gastos detectados**. Lá, cada um é lançado com um toque ou descartado. Nada entra nas contas sem confirmação, menos as **contas fixas pagas no cartão**: se o nome da conta (Netflix, TotalPass…) aparece no nome da loja, a conta é do casal ou de quem comprou, ainda não foi paga no mês e o valor bate (até 25% ou R$ 5 de diferença), o gasto já é lançado e a conta fica paga, com um aviso no celular. Na primeira vez numa loja, o app abre a folha de lançamento já preenchida. Depois disso, ele lembra a categoria e a divisão escolhidas e oferece **Lançar como sugerido**.

Um site (PWA) não consegue ler as notificações de outros apps. Por isso, quem lê é um app Android pequeno, o **A Dois · Gastos** (pasta `android/`). Ele não tem anúncios nem dependências. Repassa só as notificações dos apps de banco marcados que mostram um valor em R$, e o resto não sai do celular. Quem recebe é a Edge Function `supabase/functions/gasto`, que tira dali o valor e a loja.

1. Rode o `gastos_detectados.sql` (passo 7 da ordem do banco).
2. **Publique a função.** Ela não precisa do `PUSH_SECRET` nem das chaves VAPID. Há dois jeitos:
   - **Pelo painel do Supabase:** Edge Functions → Deploy a new function → Via Editor. Use o nome `gasto` e crie os dois arquivos, `index.ts` e `parse.ts`, com o conteúdo de `supabase/functions/gasto/`. Depois do deploy, desligue **Enforce JWT Verification** nos ajustes da função.
   - **Pela Supabase CLI:**
     ```bash
     supabase functions deploy gasto --no-verify-jwt
     ```

   A verificação de JWT precisa ficar desligada porque quem chama é o app do celular, com o endereço pessoal, e não um usuário logado.
3. **Gere o APK.** O GitHub gera sozinho (`.github/workflows/android.yml`) quando algo em `android/` muda. Na `main`, o APK é publicado em Releases, num endereço fixo que o A Dois já conhece. Em outras branches, ele fica nos artefatos da execução, na aba Actions.
4. **No celular de cada um:** abra A Dois → Mais → Ajustes → **Gastos automáticos** e siga os passos da tela:
   - Toque em **Baixar o app** e instale. O Android pede para permitir instalar apps baixados pelo navegador.
   - Toque em **Abrir no app de gastos**: o endereço vai sozinho.
   - No app de gastos, toque em **Permitir** e ligue o acesso às notificações. Se o Android disser que é uma "configuração restrita", abra Informações do app → menu ⋮ → **Permitir configurações restritas** e tente de novo.
   - Toque em **Enviar um gasto de teste**. Um gasto de R$ 1,xx deve aparecer em Finanças › Gastos. Descarte-o por lá.

**Atualizar o app de gastos sem desinstalar (opcional).** Sem configurar nada, cada APK sai com uma chave de depuração diferente. Nesse caso, para instalar uma versão nova, é preciso desinstalar a anterior, e aí o endereço e a permissão precisam ser refeitos. Para que todo APK saia com a mesma chave, faça isto uma vez, num computador com Java:
1. Gere a chave:
   ```bash
   keytool -genkeypair -v -keystore gastos.jks -alias gastos -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Converta para texto:
   ```bash
   base64 -w0 gastos.jks
   ```
3. No GitHub, em Settings → Secrets and variables → Actions, crie os segredos:
   - `GASTOS_KEYSTORE_BASE64`: o texto gerado no passo 2.
   - `GASTOS_KEYSTORE_PASSWORD` e `GASTOS_KEY_PASSWORD`: as senhas escolhidas no passo 1.
   - `GASTOS_KEY_ALIAS`: `gastos`.

Guarde o `gastos.jks` fora do repositório.

Outro app de automação (Tasker, MacroDroid…) também serve: basta fazer um POST para o endereço pessoal com o corpo JSON `{"app": …, "title": …, "text": …}`. O modelo está em Ajustes › Gastos automáticos.

Detalhes:

- **Bancos reconhecidos:** Nubank, Itaú, Bradesco, Santander, Inter, C6, PicPay, Mercado Pago, Google Wallet e Samsung Wallet. Para os outros, há um leitor genérico ("R$ 0,00" e a loja depois de "em" ou "para").
- **O que é ignorado:** Pix e transferências recebidas, estornos, cashback, fatura e limite, compras negadas, agendamentos e rendimentos.
- **Avisos repetidos:** o mesmo valor da mesma pessoa em até 5 minutos conta uma vez só. Isso cobre o banco e a carteira avisando a mesma compra.
- **Endereço:** o endereço de cada pessoa funciona como uma senha. Se vazar, use **Trocar endereço**, e o antigo para de funcionar.
- **Quando um aviso não é reconhecido:** os bancos mudam o texto das notificações de tempos em tempos. Acrescente o texto real em `tests/gasto-parse.test.mjs` e ajuste o `supabase/functions/gasto/parse.ts`.

## Sem internet

O app continua funcionando sem conexão:

- **Abre com os últimos dados**: a cada carga completa, guarda uma cópia no celular. Sem internet, mostra essa cópia com um aviso da data e hora.
- **Guarda os registros principais numa fila**: peso, refeições, séries e início e fim de treino, e marcar ou desmarcar itens da lista de compras. Eles aparecem na hora, com a marca "aguardando envio". A pílula no topo mostra quantos faltam enviar; toque nela para tentar na hora.
- **Envia sozinho** quando a conexão volta, na ordem em que foram feitos. Se o servidor recusar algum registro (por exemplo, porque já existia), ele é descartado e o app avisa.
- **O resto exige internet**: finanças, ajustes, receitas e itens novos na lista mostram "Sem internet: isto só pode ser salvo com conexão."
- **Cuidado ao sair**: sair da conta com registros ainda na fila apaga esses registros. O app pede confirmação antes.

## Testes

Os testes abrem o app num Chromium sem interface e trocam o Supabase por um simulador em memória (`tests/helpers.cjs`). Nada é gravado no banco de verdade.

```bash
npm install
npx playwright install chromium
npm test
```

O que é testado no app: todas as abas abrem sem erro; o modo sem internet (cópia local, fila e envio na ordem); o registro rápido de refeições; apagar com "Desfazer" e o segundo toque; contas de dinheiro, CSV, 1RM e os textos dos gráficos; o aviso de versão nova; alimentos e calculadora no banco; a lista de compras pela dieta; o relatório mensal; e ativar, testar e desativar a notificação direta.

O `npm test` também roda a Edge Function `push` no Node (`tests/push-function.test.mjs`), com um serviço de push falso. O teste confere que a notificação chega criptografada e legível, e que inscrições expiradas são apagadas. A função `gasto` e o leitor de notificações dos bancos têm testes próprios: `tests/gasto-function.test.mjs` e `tests/gasto-parse.test.mjs`.

Os scripts SQL têm um teste à parte, que precisa de um PostgreSQL. Ele simula o Supabase (`tests/sql/supabase-simulado.sql`), roda todos os scripts na ordem e confere quem recebe cada aviso e por qual canal:

```bash
PGHOST=localhost PGUSER=postgres bash tests/sql/run.sh
```

Tudo roda no GitHub a cada push (`.github/workflows/testes.yml`).

Ao trocar a versão do Supabase no `index.html`, troque também em `package.json`: os testes usam a versão do npm.

## Atualizando o app

Os arquivos do app ficam guardados no celular pelo service worker. Ao publicar uma versão nova, aumente o número em `CACHE` no `sw.js` (ex.: `dieta-a-dois-v16` → `v17`) e o `APP_VERSION` no `js/nucleo.js` para o mesmo número (um teste confere). A versão aparece em Ajustes › Este celular. Assim os celulares descartam a cópia antiga, e quem está com o app aberto vê o aviso **"Saiu uma versão nova do app"**, com o botão Atualizar. O app procura versões novas ao voltar para a tela e a cada hora.

A biblioteca do Supabase é carregada com a versão fixa no `index.html` (`@supabase/supabase-js@2.119.1`). Para atualizar, troque o número, teste e aumente o `CACHE`.
