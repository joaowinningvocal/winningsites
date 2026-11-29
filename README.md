# Winning Ranch

Um serviço só (Node + Express, no Railway) com o **web-app** do rancho, o **site**, o **dashboard** e a **API**.

| Endereço | O que é |
|---|---|
| `/` | Web-app do Winning Ranch: login único para donos e equipe |
| `/home.html` | Site: home, comodidades, FAQ |
| `/stalls.html` | Mapa das baias com disponibilidade, preços, fotos e pedido de reserva |
| `/waivers.html`, `/sign.html?doc=…` | Waivers e agreements assinados online |
| `/book.html`, `/contact.html` | Como reservar, formulário de contato |
| `/admin/` | Dashboard completo (office e ranch manager) |
| `/api/ranch/*` | API usada por tudo acima |

Endereços antigos (`/ranch/...`, `/portal/`, `/review/`) redirecionam sozinhos.

## Rodar no computador

```bash
npm install
npm start          # http://localhost:3000
```

## Domínios

- `winningranch.com` e `www.winningranch.com`: o site (a página inicial é a `home.html`). O "Log in" do site leva para o app.
- `app.winningranch.com`: o app (login de donos e equipe).
- `winningranch.up.railway.app`: o mesmo app; é o endereço que os apps das lojas abrem.

O domínio está registrado no **Wix** (renova em julho/2027) e o DNS fica no **Cloudflare** (conta do Randy). Os CNAMEs de `@`, `www` e `app` apontam para o Railway; os 5 MX são do Google Workspace (email) e não podem ser apagados. Se ligar o proxy (nuvem laranja), o SSL/TLS do Cloudflare tem que ficar em **Full**.

## Railway

1. **Volume** montado em `/data` e a variável `DATA_DIR=/data` (sem isso, tudo some a cada deploy).
2. **Conta master:** `ADMIN_EMAIL`, `ADMIN_PASSWORD` e `ADMIN_NAME`. A conta é criada já com essa senha e tem acesso total. Ninguém mais consegue desativar, mudar ou gerar link de login pra ela. Se esquecer a senha, troque o `ADMIN_PASSWORD` no Railway e faça o deploy.
3. **Admins:** `ADMIN_EMAILS` com uma lista separada por vírgula, no formato `email:Nome`. Exemplo: `owner@example.com:Owner Name,manager@example.com:Manager Name`. Cada um vira conta office (acesso total) e recebe o convite por email uma vez. Se o email falhar, o link aparece nos logs do deploy no Railway. 
4. **Email (convites, pedidos de assinatura, relatórios de horas).** Usa o mesmo Gmail do Winning App, com estas variáveis:
   - `GMAIL_USER`: o mesmo valor do Winning App;
   - `GMAIL_APP_PASSWORD`: o mesmo valor do Winning App;
   - `GMAIL_FROM_NAME`: `Winning Ranch`, o nome do remetente (não copie o do Winning App).

   Resend e Gmail API também funcionam (veja `lib/mailer.js`). O Railway só libera Gmail com app password nos planos que permitem SMTP, e como o Winning App já envia assim, o plano de vocês permite.
5. **Assistente das baias:** `ANTHROPIC_API_KEY` com uma chave da API da Anthropic (console.anthropic.com). Sem ela, o Stall board funciona igual, só sem o assistente (fica o "Find stalls").
6. **Opcionais:**
   - `BOOKING_WEBHOOK_URL`, `CONTACT_WEBHOOK_URL` e `REPORT_WEBHOOK_URL`: cópias de reservas, contatos, waivers e relatórios para o integrator.io ou o Zapier.
   - `SEED_DEMO=1`: cria o dono de teste `demo@winningranch.com` / `demo-ranch`. Tire antes de ir ao ar.
7. A variável `REVIEW_PASSWORD` não é mais usada e pode ser apagada.
8. **API de operações (pro Claude, como a debug API do Winning App):** `OPS_API_KEY`, uma chave de 24+ caracteres. A cópia local fica em `~/.winningranch-ops-key` e o `tools/ranch-ops.mjs` lê de lá sem imprimir. Uma chamada com o header `X-Ops-Key` age como a conta master (ou como o email em `OPS_ACT_AS`). Com isso valem todas as rotas do dashboard e dos chats, além de `/ops/ping` (quem, email, versão), `/ops/people` (último login e convites) e `/ops/logs` (últimas linhas do log, com links escondidos). Cada chamada fica no log e a resposta nunca traz senha, token ou link de convite. Sem a variável, a chave não faz nada e `/ops` dá 404. Pra trocar a chave, gere outra nos dois lugares.

   ```
   node tools/ranch-ops.mjs /ops/ping
   node tools/ranch-ops.mjs POST /admin/users/bulk '{"lines":"Nome, email, telefone, ranch hand"}'
   ```
   No Git Bash, use `MSYS_NO_PATHCONV=1` (senão `/admin/...` vira caminho do Windows) ou escreva o caminho sem a barra inicial.

## O app (`/`)

O app segue o modelo do Winning App: top bar com sino e chip da função, Home conforme a função, Messages na barra de baixo e, para a equipe, o botão de câmera no meio.

**Dono:**
- Os cavalos dele, com foto, baia, último update e "N new".
- O feed de fotos e vídeos de cada cavalo.
- "Message the ranch": um chat privado com a equipe.
- Atalhos para reservar, assinar waivers, ver o mapa, ligar e abrir a rota.

**Ranch hand e ranch manager:**
- Ponto na Home: clock in conferindo a localização, intervalo e clock out.
- O checklist do turno.
- O botão de câmera para postar no feed do dono.
- O chat da equipe e um chat por dono.

**Manager e office:**
- Reservas esperando, waivers para contra-assinar, quem está no relógio.
- Atalhos para o dashboard.

**Lesson program (Shelby):** não entra nos chats. Na Home tem **Send waivers**: nome, email e telefone do cliente, e o cliente recebe um email com um botão pra cada documento (ou a equipe manda os links por SMS). O formulário já abre preenchido com o nome dele, e **Waivers you sent** mostra quem já assinou.

**Chats como no Winning App:**
- **Barn Management**: Jenna, Randy e Gabi. Começa com quem é office ou ranch manager, e quem está no chat adiciona ou tira pessoas pelo nome do chat;
- **Winning Ranch - Workers**: toda a equipe (ranch hands e managers) mais o Barn Management. É o antigo chat da equipe, com o histórico;
- **Winning Ranch - Boarders**: todos os donos de cavalo mais o Barn Management. Cada dono novo entra sozinho;
- um chat por dono;
- **grupos**, que qualquer pessoa da equipe cria pelo "+ New" (podem incluir donos, e o criador ou um manager renomeia, adiciona e remove);
- **mensagens diretas** entre pessoas da equipe.

**Pessoas em cada chat** (botão **People** ou o nome do chat no topo): mostra quem está e, para managers, office, o Barn Management (no chat deles) e o criador de um grupo, **Add** e **Remove** em qualquer chat. No Workers e no Boarders a lista automática continua e quem foi adicionado ou removido à mão fica marcado; no chat de um dono dá pra incluir um co-owner ou um trainer (o dono nunca sai); adicionar alguém numa mensagem direta transforma ela em grupo. Cada mudança aparece no chat ("Jenna added …").

**Mensagens** (igual ao Winning App): segurar a mensagem (ou botão direito) abre o menu com reações (❤️ 😆 😮 😢 😠 👍 🔥), Reply, Copy, Edit, Report, Block, Remove for everyone (a própria, ou qualquer uma para managers e office) e Remove for me. Dois toques = ❤️, arrastar pra direita = responder. Fotos, vídeos e documentos (PDF, Word, Excel, CSV, texto; PDF abre dentro do app), links clicáveis, separação por dia e "Seen by". A conversa busca as últimas 300 mensagens a cada 5 segundos e na hora que o celular volta pro app; a mensagem aparece com "Sending…" na hora e, se a internet cair, fica "Not sent · tap to try again" em vez de sumir.

**Menções:** ao digitar `@` aparecem sugestões com as pessoas do chat (`@Primeironome`, ou nome e sobrenome quando dois têm o mesmo primeiro nome), `@everyone` (todo mundo do chat) e `@barnmanager` (quem tem a posição ranch manager, hoje a Gabi). A menção fica destacada, a mensagem que te menciona ganha borda vermelha e o chat mostra "@you" na lista até você abrir. Ainda não tem notificação push.

**Visitantes** veem na tela de login os atalhos para reservar, assinar waivers e conhecer o rancho.

**Documentos no app:** a tela **Documents** mostra o que a pessoa já assinou (com a cópia), o que a ranch pediu e o que ainda pode assinar. A assinatura abre dentro do app, com nome, email, telefone e cavalo já preenchidos, e fica ligada à conta. Manager e office pedem assinatura de dois jeitos:
- pelo botão **Request signature** no chat do dono, que vira um cartão com botão "Sign";
- pela aba **People** do dashboard, que também mostra o status dos documentos de cada pessoa.

**Ranch hands entram com a senha temporária `Winning!`** (dá pra trocar pela variável `HAND_TEMP_PASSWORD` no Railway). No primeiro acesso o app pede uma senha própria antes de abrir qualquer coisa. Quem já tinha criado senha continua com a sua.

Não tem cadastro aberto. A equipe cria a pessoa em **People** (no dashboard) e o convite vai sozinho por email. Em **Add several at once** dá pra colar várias pessoas, uma por linha, no formato "nome, email, telefone, posição". Se o email não estiver configurado, o link aparece pra mandar por SMS. A pessoa abre, cria a senha e entra no app.

O app instala no celular pelo "Adicionar à tela de início" e tem modo escuro. A versão nas lojas sai embrulhando o mesmo endereço com Capacitor, como o Winning App.

## Dashboard (`/admin/`)

| Aba | Função |
|---|---|
| My shift | Ponto e checklist (hand e manager) |
| Post update | Postar fotos e vídeos de um cavalo |
| Bookings | Pedidos de reserva do site: confirmar, recusar, concluir, cancelar |
| Stall board | Quem está em cada baia por dia, as próximas duas semanas, adicionar cavalos (mensal, por noite ou nosso), "Find stalls" e o assistente |
| Schedule | Escala da semana: turno AM e PM de cada dia, arrastar e soltar, semana padrão, pedidos de troca (todos da equipe veem) |
| Hours | Turnos do dia, correções, semana de pagamento, CSV, configurações do ponto |
| Horses | Os cavalos do Stall board: dono (com ou sem conta no app) e baia |
| People | Donos e equipe, posição (ranch hand, ranch manager, office) e links de acesso |
| Pricing | Pricing board: mapa colorido por preço, seleção múltipla, ajuste em $ ou %, planilha, histórico com desfazer, faixa mensal do site |
| Stalls | Fotos, tamanho, status e descrição de cada baia |
| Waivers | Documentos assinados, cópia para imprimir, countersign, apagar e restaurar, links para assinar |

Ranch hands só veem **My shift**, **Post update** e **Schedule**.

## Escala (Schedule)

Managers e office também podem **tocar num turno** e marcar quem trabalha numa lista, sem arrastar. Ao arrastar, a tela rola sozinha perto da borda, então dá pra chegar no domingo pelo celular. O Stall board rola do mesmo jeito.

Em `/admin/#/schedule` (e no atalho **Schedule** da Home do app).

- **Semana padrão (Usual week):** manager e office montam uma vez quem trabalha no AM e no PM de cada dia da semana. Toda semana nova começa dela.
- **Esta semana (This week):** arrastar muda só aquele dia (segure o nome no celular e arraste). Solte num turno para mover, num nome para trocar os dois, ou arraste da lista **Team** para adicionar. O × tira a pessoa do turno. **Set this week back to the usual week** desfaz as mudanças da semana.
- **Trocas:** o ranch hand toca no turno de um colega e pede para **pegar** o turno ou **trocar** por um dos seus. O pedido aparece no topo da escala e no sino do manager, que aprova ou recusa. Só muda a escala depois de aprovado.
- Horários do AM e do PM em **Shift times** (padrão 6:00 às 12:00 e 12:00 às 18:00). A escala não trava o ponto: quem não está escalado ainda consegue bater o ponto.

## Ponto e relatórios

**Alerta de 6 horas:** quem fica 6 horas no relógio sem bater a saída gera, uma vez por turno, um aviso no chat Barn Management e um email para os endereços do relatório de horas (`alertHours` em `settings.timeclock` muda as horas).

Configurar uma vez em **Hours → Time clock settings**:
1. Em pé no celeiro, toque **Use where I am now** (raio padrão de 150 m).
2. Coloque o email da Jenna em **Send reports to**.
3. Ajuste o horário do relatório diário (padrão 7:00) e o dia em que começa a semana de pagamento (padrão segunda).
4. O checklist é editado ali mesmo: `#` abre uma seção e cada linha é uma tarefa.

Todo dia vai por email o relatório do dia anterior. No primeiro dia da semana de pagamento vai o semanal, com o CSV para a folha.

**Ligar o email:**
1. Crie uma conta em resend.com.
2. Verifique o domínio winningranch.com (registros DNS).
3. Coloque `RESEND_API_KEY` e `REPORT_FROM` no Railway.

O sistema não calcula hora extra nem salário: só marca dias acima de 8 h e semanas acima de 40 h.

## Stall board

Em `/admin/#/board` (e no atalho **Stall board** da Home do app, para manager e office).

- **A baia como na planilha da Jenna:** 1 a 10 do lado direito (1 embaixo, perto da porta), 11 a 20 do lado esquerdo, então a n fica de frente para a n + 10. A 1 não está em uso, a 10 é só pra pônei e a 20 é a curta (12' x 22'). Pônei e tamanho se mudam em **Stalls**.
- **Bloquear uma baia:** toque na baia, **Add a horse to this stall**, e escolha **Monthly boarder** (sem data de saída) ou **Nightly** (chegada e saída). Dá pra pôr vários cavalos de uma vez, cada um na sua baia.
- **Nossos cavalos** (marcados como "one of our own horses"): seguram a baia, mas o site continua oferecendo ela e uma reserva pode ir por cima. Aí o board avisa "Move our horse out".
- **Saída:** **Moves out** fecha a estadia naquele dia. **Remove** é pra engano.
- **Telefones:** até 3 por estadia (**+ Phone number**).
- **Trocar de baia:** segure o cavalo (no computador, só arraste) e solte em outra baia. Soltou em cima de outro cavalo, os dois trocam. O aviso que aparece tem **Undo**.
- **Aba Horses:** são os mesmos cavalos do board. Cavalo com nome no board aparece em Horses (com o dono digitado, mesmo sem conta no app), e a baia escolhida em Horses move o cavalo no board. **Left the ranch** libera a baia.
- Uma estadia nova numa baia que ainda tem um dos cavalos sem nome da planilha da Jenna substitui ele.
- **Find stalls:** quantos cavalos, quantos pôneis e as datas. Mostra as melhores baias livres, juntas (lado a lado, depois de frente pelo corredor), e reserva com um toque.
- **Assistente:** "I have 5 horses coming in Nov 15 - Nov 17, what stalls can I put them in?". Ele escolhe as baias com o mesmo cálculo do Find stalls, reserva na hora e mostra **Undo**. Grupos diferentes ("3 do Smith e 2 do Jones") ficam cada um junto. Usa o Claude Opus 5.5 (`lib/stall-ai.js`).
- Na primeira vez, o board já vem com a planilha da Jenna: boarders nas baias 2 a 9 e 12, nossos cavalos de 13 a 19, todos sem nome. É só tocar e pôr o nome.
- Reservas do site (pendentes e confirmadas) também aparecem e bloqueiam. A aba **Bookings** mostra só os pedidos do site.

**Mudar por algumas datas (NFR):** ao tocar numa baia, cada estadia tem **Move for some dates**. Escolhe o dia da saída, o dia da volta e, pra cada cavalo, outra baia ou **Off the property**. A estadia vira até três partes (antes, durante e depois), e todas levam junto dono, telefones, notas e nome do cavalo. O assistente faz o mesmo (ferramenta `move_for_dates`) e não pede de novo dados que já estão no board. O calendário mostra 2 semanas, 1 mês ou 2 meses, e **+ Block out stalls** bloqueia qualquer data.

## Saúde dos cavalos (aba Health)

Cada cavalo tem as abas **Updates** e **Health**. Na Health ficam o último vet, o último ferrador, a próxima visita e o histórico.

- **Problemas:** a equipe toca em **Report a problem** (atalhos como Limping, Not eating, Colic signs; gravidade Keep an eye / Soon / Urgent; fotos). O Barn Management recebe no chat e no celular. O que um ranch hand sinaliza **só aparece pro dono quando um manager ou o office toca em Tell the owner**; manager e office podem compartilhar na hora. Cada problema tem notas de acompanhamento até alguém tocar em **Resolve**.
- **Pedidos do dono:** **Request a service** (vet, ferrador, dentista, quiroprata, outro, com dia preferido). Aparece no chat do dono com o rancho e no Barn Management; a equipe agenda (**Schedule**) e marca como feito (**Mark done**), e o dono recebe cada passo.
- **Registros:** **Add a record** (vet, ferrador, vacina, vermífugo, dentes, nota). O dono sempre vê.
- **Alerta pela foto:** no **Post an update**, a chave **⚠️ Alert: something’s wrong** manda a foto e o texto pra aba Health do cavalo como problema (primeira linha vira o título), com gravidade, em vez de postar pro dono.
- A Home da equipe tem **Horse health**, com tudo o que está aberto, urgente primeiro (`#/health`). Os cartões dos donos mostram problemas compartilhados e a próxima visita.

## Canal App Updates

**Winning Ranch - App Updates** é o canal de novidades do app: toda a equipe (menos as contas de review da loja) e o Barn Management estão nele automaticamente; donos não veem. Só o office, os managers e a conta master postam; o resto lê e reage.

Cada novidade é postada pela API de ops depois que o João aprova o texto, sempre marcando todo mundo (o servidor põe `@everyone` no começo se faltar, então chega no celular de todos como menção):

```
MSYS_NO_PATHCONV=1 node tools/ranch-ops.mjs POST /ops/update '{"text":"..."}'
```

## Adicionar pessoas da equipe

Home do office ou do barn manager → **Add team members** (também em People → **Add team members**; link `/#/add-team`). Um cartão por pessoa com Nome, Telefone, Email e Cargo (Ranch hand, Barn manager, Office, Lesson program) e **+ Add another person**. Confere todo mundo antes de criar (email sem o final, tipo `@gmail`, aparece em vermelho com a sugestão); cada um recebe o convite por email, e a tela tem **Text the invite** e **Copy the invite**.

People → **Paste a list** ainda aceita uma pessoa por linha, em qualquer ordem e sem precisar de vírgula (`Gabi Ruiz gabi@example.com 702-555-0100 barn manager`).

## Convidar um boarder (dono de cavalo)

Home do office ou do barn manager → **Invite a boarder** (também em People → **Invite a boarder** e em Horses → **Invite the owner**, que abre já com o cavalo marcado; o link é `/#/invite-boarder?horse=ID`).

- Os donos que já estão no Stall board (nome e telefone da stay) aparecem como botões: tocar preenche nome, telefone e marca os cavalos deles. Só falta o email.
- Cria a conta de dono (role `owner`) ou reaproveita a que já existe com aquele email; email de alguém da equipe é recusado.
- Liga os cavalos marcados (e cria os que forem digitados) a essa conta. O dono só vê os próprios cavalos.
- Pede o **Boarding agreement** no chat do dono com o rancho (se ainda não assinou nem tem pedido aberto).
- Manda o email com o link pra criar a senha; a tela também tem **Text the invite** e **Copy the invite**. Rodar de novo gera um link novo (o anterior deixa de valer).
- API: `GET /api/ranch/admin/boarders/candidates`, `POST /api/ranch/admin/boarders` `{ name, email, phone, horseIds, newHorses, boarding, sendEmail }`.

## Trocar o mapa

Substitua `public/img/ranch-map.jpg` (e `ranch-map-small.jpg`) e ajuste `lib/ranch-layout.js`: o tamanho da imagem, o retângulo de cada baia e as áreas sem reserva, tudo em pixels da imagem. Preços, fotos e status das baias continuam como estão.

A arte atual tem a numeração antiga pintada (ímpares à esquerda, pares à direita). Por isso o site desenha o número certo por cima de cada placa (o `plate` de cada baia em `lib/ranch-layout.js`). Numa arte nova já com 11 a 20 à esquerda e 1 a 10 à direita, é só apagar os `plate`.

## Documentos para assinar

O texto fica em `public/docs/<id>.html`, convertido dos arquivos originais sem mudar a redação, com o PDF original ao lado.

**Riding (desde nov/2026):** `participant` (Adult Participant Waiver, 18+) e `minor` (Minor Participant Consent, quem preenche e assina é o pai, mãe ou responsável). O quadro "Instructor & insurance information" é preenchido uma vez no app, em **Instructor and insurance** na Home (lesson program, manager e office), e cada assinatura guarda os dados daquele dia. O Adult lesson packet e o Adult liability waiver antigos saíram do site e do app, mas os links e as cópias assinadas continuam funcionando.

 Os campos de cada documento ficam em `lib/docs.js`. Cada assinatura guarda a versão exata que foi assinada. O W-9 abre num visualizador com botão Close (`/doc.html?file=w9`) e por enquanto é só para baixar e entregar no escritório: o site não coleta número de Social Security. Vale o advogado revisar o fluxo antes de aposentar o papel.

## Dados

Tudo fica em `DATA_DIR`:
- `ranch.json`: baias, reservas, pessoas, cavalos, updates, preços, waivers, turnos, chats e contatos.
- `uploads/`: fotos e vídeos. As fotos das baias são públicas; o resto só abre para quem tem acesso.

Atualizações de dados de versões anteriores rodam sozinhas uma vez na inicialização, sem sobrescrever o que a equipe mudou.

## O que ainda falta preencher

- **No site, marcados em vermelho tracejado:**
  - horário de visita (hoje "9 AM to 9 PM, every day", na Home e no Contact);
  - três itens do full care: turnout diário, dar o grão e os suplementos do dono, segurar o cavalo para vet e ferrador.
- **Quadro de instrutor e seguro dos waivers de riding:** telefone, email, seguradora, apólice, período e limites (só o nome da Shelby está preenchido).
- **Email de contato do site:** os links ainda usam `Jenna@WinningRanch.com`.

## Limites

- As mensagens do app atualizam a cada poucos segundos (sem push no celular ainda).
- A localização do ponto vem do celular: inibe bastante, mas GPS falso consegue enganar.
- Os dados ficam num arquivo JSON, o que serve para o tamanho do rancho. Para crescer muito, migrar para Postgres.

## Estrutura

```
server.js            serve o app, o site e a API
routes/ranch.js      baias, reservas, login, cavalos, updates, preços, waivers, contato
routes/shifts.js     ponto, checklist, horas, relatórios
routes/chats.js      chats do app e dados da Home
routes/board.js      stall board: estadias mensais e por noite, find stalls, assistente
lib/                 store JSON, login, layout do mapa, documentos, cálculo de horas, email
public/index.html    o app (public/app/ tem o CSS, o JS e o manifest)
public/admin/        o dashboard
public/*.html        o site
```
