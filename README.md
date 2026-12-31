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
| `android/`, `capacitor.config.json`, `android-web/` | App A Dois para Android (Capacitor): o site publicado dentro de um app, com o leitor das notificações do banco e os avisos pelo Firebase (veja [App Android](#5-app-android-e-gastos-automáticos)). |

### O código em `js/`

Não há build: o `index.html` carrega os arquivos nesta ordem, e todos compartilham o mesmo escopo global. Um arquivo pode usar o que foi definido nos anteriores. O que é usado só depois que o app abre (dentro de funções) pode estar em qualquer um deles.

| Arquivo | Conteúdo |
|---|---|
| `capacitor.js` | Biblioteca do Capacitor (cópia de `@capacitor/core`). No navegador não faz nada; no app Android, liga o site aos plugins nativos. |
| `nucleo.js` | Utilidades, dados fixos, estado (`S`), carga dos dados e modo sem internet. |
| `treino-local.js` | Treino sem internet: cada mudança vale na hora no celular e vai para o banco por trás; superserie, imagens guardadas e mudanças só do treino de hoje. |
| `offline.js` | O app inteiro sem internet: cópia do banco no celular, mudanças na fila e o que fica guardado antes de cair a rede. |
| `telas.js` | Desenho das telas principais e ações gerais (`ACT`). |
| `agenda.js` | Calendário, tipos de dia, Nós, cronômetro de descanso, exclusão com "Desfazer". |
| `treino.js` | Navegação, gráficos, treinos, histórico e estatísticas. |
| `dados.js` | Backup, importação e exportação (JSON e CSV). |
| `alimentos.js` | Tabela de alimentos, montar prato e calculadora de meta. |
| `codigo.js` | Leitor de código de barras (câmera, foto ou número) para montar o prato e a lista de compras. |
| `precos.js` | Histórico de preços da lista de compras. |
| `ofx.js` | Leitor de extrato e fatura em OFX (escolhe o que é gasto). |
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
7. **`gastos_detectados.sql`**: gastos reconhecidos pelas notificações do banco (veja [Gastos automáticos](#5-app-android-e-gastos-automáticos)). Precisa dos passos 2, 5 e 6.
8. **`renda_por_mes.sql`**: renda variável. Em Finanças › Orçamento › Renda mensal, o valor de cada renda pode mudar só num mês; os outros continuam com o valor padrão, e a divisão proporcional dos gastos do casal segue a renda do mês do gasto. Precisa dos passos 2 e 5. Sem ele, cada renda tem um valor só.
9. **`metas.sql`**: metas do casal ou separadas (só de uma pessoa). Com prazo, o app calcula quanto guardar por mês (na meta do casal, cada um na proporção da renda) e tira esse valor da sobra do mês no Orçamento. Precisa do passo 2. Sem ele, toda meta é do casal.
10. **`compras_preco.sql`**: preço de cada item da lista de compras, para o casal ver os mesmos preços e o mesmo total. Sem ele, o preço fica só no celular de quem digitou.
11. **`importar_ofx.sql`**: importar extrato da conta e fatura do cartão (veja [Importar extrato e fatura](#importar-extrato-e-fatura-ofx)). Precisa do passo 7. Se rodar de novo o `gastos_detectados.sql`, nada se perde.
12. **`exercicio_imagem.sql`**: imagem de referência escolhida à mão para um exercício do treino (menu ⋯ › Imagem), para o casal ver a mesma. Sem ele, a escolha fica só no celular de quem escolheu. Exercícios do catálogo, e a maioria dos digitados à mão, já têm imagem sem precisar dele.
13. **`superserie.sql`**: superseries (exercícios feitos em sequência, sem descanso entre eles) iguais para o casal. Sem ele, ficam só no celular de quem montou.
14. **`codigo_barras.sql`**: código de barras dos alimentos do casal (veja [Ler código de barras](#ler-código-de-barras)). Precisa do passo 4. Sem ele, o leitor funciona, mas o código de um produto cadastrado ou corrigido à mão fica só no celular de quem cadastrou.
15. **`compras_quantidade.sql`**: quantidade e código de barras de cada item da lista de compras, iguais para o casal. Sem ele, os dois ficam só no celular de quem digitou. O preço do item passa a ser o valor unitário: o total é quantidade × valor.
16. **`historico_precos.sql`**: histórico de preços das compras. O valor unitário de cada item fica guardado com a data ao digitar o preço ou marcar como comprado (um por dia, vale o último). Precisa dos passos 5 e 10. Sem ele, o histórico fica só no celular; na primeira abertura depois dele, o app envia o que estava guardado.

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

#### No app Android (Firebase)

Dentro do app Android, a notificação direta não é Web Push: vai pelo Firebase Cloud Messaging. Sem isto, o app funciona e os avisos pelo ntfy continuam; só a notificação direta fica indisponível nele.

1. Em [console.firebase.google.com](https://console.firebase.google.com), crie um projeto (o Google Analytics pode ficar desligado).
2. **Adicione um app Android** ao projeto com o nome de pacote `app.adois.gastos`. Baixe o `google-services.json`.
3. **Leve o arquivo para o APK:** no GitHub, em Settings → Secrets and variables → Actions, crie o segredo `GOOGLE_SERVICES_JSON` com o conteúdo inteiro do arquivo. (Ou coloque o arquivo em `android/app/google-services.json`.) Depois rode de novo o workflow **App Android**, na aba Actions.
4. **Dê ao Supabase a permissão de enviar:** no Firebase, Configurações do projeto → Contas de serviço → **Gerar nova chave privada**. Isso baixa um JSON. Com a Supabase CLI:
   ```bash
   supabase secrets set FCM_SERVICE_ACCOUNT="$(cat CAMINHO-DO-ARQUIVO.json)"
   ```
   ```bash
   supabase functions deploy push --no-verify-jwt
   ```
   Esse JSON é secreto: não o coloque no repositório. As chaves VAPID continuam servindo para o navegador; quem usa só o app pode ficar sem elas.
5. **No app:** Mais → Ajustes → Avisos no celular → **Ativar neste celular** → permitir notificações → **Enviar teste**. Com o app aberto, o aviso aparece dentro dele; fechado, na barra do Android.

### 5. App Android e gastos automáticos

O **A Dois para Android** (pasta `android/`, feito com [Capacitor](https://capacitorjs.com)) abre o site publicado dentro de um app. As telas são as do site: publicar no `main` atualiza o app sozinho, e sem internet ele funciona como o site (depois da primeira abertura). O que só o app faz:

- **Gastos automáticos:** lê as notificações dos bancos (veja abaixo).
- **Notificação direta pelo Firebase** (veja [No app Android](#no-app-android-firebase)).

O endereço do site está em `capacitor.config.json` (`server.url`). Se o site mudar de endereço, troque lá e gere o APK de novo. O app substitui o antigo **A Dois · Gastos**: tem o mesmo nome de pacote e instala por cima dele (se os dois APKs tiverem a mesma chave, veja abaixo), mantendo o endereço e a permissão de acesso às notificações.

**Gastos automáticos.** Quando o banco ou a carteira avisam no celular que houve uma compra, o gasto aparece em **Finanças › Gastos**, no cartão **Gastos detectados**. Lá, cada um é lançado com um toque ou descartado. Nada entra nas contas sem confirmação, menos as **contas fixas pagas no cartão**: se o nome da conta (Netflix, TotalPass…) aparece no nome da loja, a conta é do casal ou de quem comprou, ainda não foi paga no mês e o valor bate (até 25% ou R$ 5 de diferença), o gasto já é lançado e a conta fica paga, com um aviso no celular. Na primeira vez numa loja, o app abre a folha de lançamento já preenchida. Depois disso, ele lembra a categoria e a divisão escolhidas e oferece **Lançar como sugerido**.

Um site não consegue ler as notificações de outros apps; o app Android consegue. Ele repassa só as notificações dos apps de banco marcados que mostram um valor em R$, e o resto não sai do celular. Quem recebe é a Edge Function `supabase/functions/gasto`, que tira dali o valor e a loja.

1. Rode o `gastos_detectados.sql` (passo 7 da ordem do banco).
2. **Publique a função.** Ela não precisa do `PUSH_SECRET` nem das chaves VAPID. Há dois jeitos:
   - **Pelo painel do Supabase:** Edge Functions → Deploy a new function → Via Editor. Use o nome `gasto` e crie os dois arquivos, `index.ts` e `parse.ts`, com o conteúdo de `supabase/functions/gasto/`. Depois do deploy, desligue **Enforce JWT Verification** nos ajustes da função.
   - **Pela Supabase CLI:**
     ```bash
     supabase functions deploy gasto --no-verify-jwt
     ```

   A verificação de JWT precisa ficar desligada porque quem chama é o app do celular, com o endereço pessoal, e não um usuário logado.
3. **Gere o APK.** O GitHub gera sozinho (`.github/workflows/android.yml`) quando algo em `android/`, `capacitor.config.json` ou `package.json` muda. Na `main`, o APK é publicado em Releases, num endereço fixo que o A Dois já conhece. Em outras branches, ele fica nos artefatos da execução, na aba Actions. Mudanças só no site (`index.html`, `js/`…) não precisam de APK novo.
4. **No celular de cada um:**
   - No navegador, abra A Dois → Mais → Ajustes → **Gastos automáticos**, toque em **Baixar o app** e instale. O Android pede para permitir instalar apps baixados pelo navegador.
   - Abra o app **A Dois**, entre na conta e vá de novo em Ajustes › **Gastos automáticos**. O endereço vai sozinho para o leitor.
   - Toque em **Permitir** e ligue **A Dois** no acesso às notificações. Se o Android disser que é uma "configuração restrita", toque em **Informações do app** → menu ⋮ → **Permitir configurações restritas** e tente de novo. Se aparecer, toque em **Liberar a bateria**.
   - Toque em **Enviar teste**. Um gasto de R$ 1,xx deve aparecer em Finanças › Gastos. Descarte-o por lá.

Para mexer no app Android no computador: `npm install`, `npx cap sync android` e abra a pasta `android/` no Android Studio (precisa do JDK 21). O código nativo está em `android/app/src/main/java/app/adois/gastos/`: `Leitor.java` (lê as notificações), `Envio.java` (envia, fila sem internet e histórico), `Reenvio.java` e `GastosPlugin.java` (a ponte com a tela, usada em `js/captura.js`).

**Atualizar o app sem desinstalar (opcional).** Sem configurar nada, cada APK sai com uma chave de depuração diferente. Nesse caso, para instalar uma versão nova, é preciso desinstalar a anterior, e aí o endereço e a permissão precisam ser refeitos. Para que todo APK saia com a mesma chave, faça isto uma vez, num computador com Java:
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

### Importar extrato e fatura (.ofx)

Em Finanças › Gastos, no card **Gastos detectados**, o botão **Importar extrato ou fatura (.ofx)** lê o arquivo OFX que o banco exporta (no Nubank: extrato da conta ou fatura do cartão › exportar › OFX). Funciona no navegador e no app Android, e precisa do `importar_ofx.sql`. O seletor mostra todos os arquivos (o Android não reconhece o tipo .ofx e esconderia o extrato); se o arquivo não for OFX, o app avisa.

- **O que entra:** tudo que saiu. Do extrato: compras no débito, Pix enviados e boletos. Da fatura: as compras, as parcelas do mês, juros e IOF.
- **O que fica de fora:** entradas, pagamento da fatura (as compras já vêm na fatura), limite convertido em saldo, aplicações e resgates. O estorno desfaz a compra que ele devolveu.
- **Sem repetir:** importar o mesmo arquivo de novo não duplica nada. Um gasto com o mesmo valor, da mesma pessoa e a até 1 dia de distância, que já veio pela notificação ou foi lançado à mão, também não entra.
- **Revisão:** os gastos vão para a caixa de quem está selecionado, como os das notificações, e só viram gasto quando você lança (com a sugestão da loja, se houver). Conta fixa reconhecida já fica paga, como no cartão. Importar não manda aviso no celular.
- **Outro banco:** o leitor tenta qualquer OFX. Se algo vier errado, acrescente um exemplo (com dados inventados) em `tests/ofx.test.mjs` e ajuste o `js/ofx.js`.

### Ler código de barras

Em Dieta › Registrar › **Ler código de barras**, a câmera lê o código da embalagem e o produto entra no prato, com a porção sugerida. É só ajustar quanto comeu e tocar em **Usar no registro**. Se a câmera não abrir, dá para tirar uma foto do código ou digitar o número.

Em Dieta › Compras, o mesmo botão põe o produto na lista: a leitura preenche o nome e o tamanho, e falta só a quantidade e o valor unitário. Se o item já está na lista, a leitura abre ele para mudar. Produto que não está na base: escreva o nome uma vez, e ele fica guardado com o código.

- **De onde vêm os dados:** primeiro dos alimentos do casal, depois do [Open Food Facts](https://br.openfoodfacts.org), uma base aberta feita por voluntários. Só o número do código é enviado. Os valores podem ter erro: **Corrigir valores** guarda os certos, que passam a valer nas próximas leituras.
- **Produto que não está na base:** copie os valores da embalagem uma vez. Ele fica guardado com o código.
- **Etiqueta da balança do mercado** (código que começa com 2): não identifica o produto. Busque pelo nome.
- **App Android:** a câmera ao vivo precisa do APK gerado depois desta mudança (permissão da câmera). No APK antigo, use a foto ou o número.
- **Leitor:** `zxing-wasm`, baixado do CDN no primeiro uso e guardado no celular. Ao trocar a versão, troque o endereço e o hash em `js/codigo.js` e a versão no `package.json`.

## Sem internet

Depois da primeira abertura com conexão, o app inteiro funciona sem internet:

- **Abre com os últimos dados**: a cada leitura com internet, o celular guarda uma cópia do banco (IndexedDB `a-dois`, `js/offline.js`), e uma vez por dia o histórico inteiro. Sem internet, as telas leem essa cópia, com um aviso da data e hora.
- **Tudo pode ser mudado**: refeições, peso, compras, treino, finanças, dieta, receitas, agenda, ajustes, importações e restauração de backup. A mudança vale na hora no celular e entra numa fila (`dad-queue`). A pílula no topo mostra quantas faltam enviar; toque nela para tentar na hora.
- **Envia sozinho** quando a conexão volta, com o app aberto, na ordem em que foi feito. Um item criado sem internet tem um número provisório, trocado pelo do banco no envio, inclusive no que aponta para ele. Se a resposta de um envio se perder, o app confere antes de repetir, para não duplicar.
- **Se os dois mudarem a mesma coisa**, vale a última que chegar ao banco. Conta paga pelos dois entra uma vez só; categoria criada pelos dois vira uma; gasto de uma categoria apagada entra sem categoria. Se o banco recusar um registro, ele é descartado e o app avisa.
- **Rede que não responde** (Wi-Fi sem internet): depois de alguns segundos, o app usa a cópia.
- **Leitor de código de barras, fontes e imagens dos seus treinos** são guardados enquanto há internet. As imagens dos outros exercícios (cerca de 50 MB) baixam em Ajustes › Este celular.
- **O que só funciona com internet**: o primeiro acesso e o login, criar ou entrar num casal, gerar convite, ver o que a outra pessoa acabou de fazer, os avisos no celular, o endereço dos gastos automáticos e buscar um produto novo pelo código de barras (dá para digitar os dados).
- **Cuidado ao sair**: sair da conta com registros ainda na fila apaga esses registros. O app pede confirmação antes.

## Treino em andamento

- **Compacto:** só o exercício da vez fica aberto, com a série atual em destaque. Os outros ficam em uma linha (séries feitas e repetições); toque para abrir. Ao completar as séries, o próximo que falta abre sozinho. Tocar numa série feita corrige ou apaga.
- **Mudanças só de hoje:** séries, repetições, descanso, ordem, superserie, trocar, incluir e remover, durante o treino, não mexem no treino salvo. Ao finalizar, o app lista o que mudou e pergunta: "Manter nos próximos treinos" ou "Só hoje". Fechar a pergunta continua o treino. Não precisa de script: até a resposta, as mudanças ficam só neste celular (`dad-treino-hoje-…`); um treino nunca finalizado não altera o salvo.
- **Editar treino** continua mudando o treino salvo na hora.

## Superserie e cardio

- **Superserie:** no menu ⋯ do exercício (só hoje, até você escolher manter) ou em Editar treino, toque em "Superserie com…" para ligar ao próximo; repita para juntar três ou mais. Ao registrar uma série, o app vai direto para o próximo do grupo, e o descanso (o maior do grupo) só começa quando a volta termina. Para os dois verem, rode o `superserie.sql`.
- **Cardio:** esteira, bicicleta, corda etc. usam tempo (min) e distância (km, opcional). No banco, o tempo fica em `workout_sets.reps` e a distância em `workout_sets.kg`; não precisa de script. O cardio não entra no volume (kg movidos) nem nas repetições.

## Testes

Os testes abrem o app num Chromium sem interface e trocam o Supabase por um simulador em memória (`tests/helpers.cjs`). Nada é gravado no banco de verdade.

```bash
npm install
npx playwright install chromium
npm test
```

O que é testado no app: todas as abas abrem sem erro; o modo sem internet (cópia local, fila e envio na ordem); o registro rápido de refeições; apagar com "Desfazer" e o segundo toque; contas de dinheiro, CSV, 1RM e os textos dos gráficos; o aviso de versão nova; alimentos e calculadora no banco; a lista de compras pela dieta; o relatório mensal; ativar, testar e desativar a notificação direta; a abertura rápida com a cópia local; o leitor de código de barras; e, simulando o app Android, os gastos automáticos e a notificação pelo Firebase.

O `npm test` também roda a Edge Function `push` no Node (`tests/push-function.test.mjs`), com um serviço de push falso. O teste confere que a notificação chega criptografada e legível, que o envio pelo Firebase usa a conta de serviço assinada, e que inscrições expiradas são apagadas. A função `gasto` e o leitor de notificações dos bancos têm testes próprios: `tests/gasto-function.test.mjs` e `tests/gasto-parse.test.mjs`.

Os scripts SQL têm um teste à parte, que precisa de um PostgreSQL. Ele simula o Supabase (`tests/sql/supabase-simulado.sql`), roda todos os scripts na ordem e confere quem recebe cada aviso e por qual canal:

```bash
PGHOST=localhost PGUSER=postgres bash tests/sql/run.sh
```

Tudo roda no GitHub a cada push (`.github/workflows/testes.yml`).

Ao trocar a versão do Supabase no `index.html`, troque também em `package.json`: os testes usam a versão do npm.

## Atualizando o app

Os arquivos do app ficam guardados no celular pelo service worker. Ao publicar uma versão nova, aumente o número em `CACHE` no `sw.js` (ex.: `dieta-a-dois-v16` → `v17`) e o `APP_VERSION` no `js/nucleo.js` para o mesmo número (um teste confere). A versão aparece em Ajustes › Este celular. Assim os celulares descartam a cópia antiga, e quem está com o app aberto vê o aviso **"Saiu uma versão nova do app"**, com o botão Atualizar. O app procura versões novas ao voltar para a tela e a cada hora.

A biblioteca do Supabase é carregada com a versão fixa no `index.html` (`@supabase/supabase-js@2.119.1`). Para atualizar, troque o número, teste e aumente o `CACHE`.

O app Android carrega o site publicado, então recebe as versões novas do mesmo jeito. Só é preciso um APK novo quando muda algo nativo (`android/`, `capacitor.config.json` ou a versão do Capacitor no `package.json`). Ao atualizar o Capacitor, copie de novo `node_modules/@capacitor/core/dist/capacitor.js` para `js/capacitor.js` e aumente o `CACHE`.
