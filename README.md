# Dev English Gym

Inglês de trabalho para desenvolvedores brasileiros: aulas curtas, treino de frases, conversa com IA (texto ou voz) e revisão dos próprios erros.

- **Frontend:** React 19 + Vite (`src/`). O app em si é um motor em DOM puro (`src/gym/engine.ts`) montado por `src/App.tsx`.
- **Backend e banco:** Convex (`convex/`).
- **Login:** e-mail e senha com confirmação por código de 8 dígitos e recuperação de senha (Convex Auth + Resend); Google e LinkedIn quando configurados.
- **IA:** OpenAI, com Gemini de reserva, chamados só pelo backend, com limites por usuário e para o app.
- **Voz:** gravação no navegador, transcrição e áudio pelo backend; síntese do navegador como reserva. O uso dos provedores tem custo e limites próprios.

## Estrutura

```
convex/
  schema.ts       tabelas: users, progress, mistakes, aiUsage
  progress.ts     XP, sequência e estrelas por usuário
  mistakes.ts     erros corrigidos pela IA + revisão espaçada
  ai.ts           conversa e correção de texto (Gemini) com limite diário
  gymPrompts.ts   papéis da IA e tarefas de escrita (ficam no servidor)
  ResendOTP.ts    envio do código de login por e-mail
  auth.ts, auth.config.ts, http.ts   Convex Auth
src/
  App.tsx         login, sincronização de progresso e ligação com o backend
  gym/engine.ts   telas, exercícios, chat, modo voz e revisão
  gym/data.ts     conteúdo: aulas, treinos e frases
  gym/gym.css     visual (cartoon, mascote Bolha)
public/           ícones e manifest (PWA)
```

## Rodar localmente

```bash
npm install
npx convex dev        # na primeira vez: faz login e cria o projeto no Convex
```

O `convex dev` cria o arquivo `.env.local` com `VITE_CONVEX_URL`. Em outro terminal:

```bash
npm run dev:frontend
```

## Configurar o login (uma vez por deployment)

```bash
npx @convex-dev/auth
```

Esse comando gera as chaves `JWT_PRIVATE_KEY` e `JWKS` e configura `SITE_URL` no Convex.

## Variáveis de ambiente no Convex

No painel do Convex, em **Settings → Environment Variables**, ou pelo terminal com `npx convex env set NOME valor`:

| Variável | Para quê |
|---|---|
| `AUTH_RESEND_KEY` | Chave da API do Resend (resend.com → API Keys) |
| `AUTH_EMAIL_FROM` | Remetente verificado: `Dev English <contato@auth.dev-english.com>` |
| `SUPPORT_NOTIFICATION_EMAIL` | Opcional. Destinatário dos avisos de novos chamados; padrão: e-mail de suporte já publicado. |
| `OPENAI_API_KEY` | Chave do provedor principal de IA |
| `OPENAI_MODEL` | Opcional. Padrão: `gpt-4.1-mini` |
| `GEMINI_API_KEY` | Chave do Google AI Studio para a IA de reserva |
| `GEMINI_MODEL` | Opcional. Padrão: `gemini-3.1-flash-lite` |
| `AI_GLOBAL_DAILY_LIMIT` | Opcional. Cota de chamadas para o app inteiro. Padrão: 450; as cotas por patente ficam em `convex/perks.ts` |
| `DATA_KEY` | Chave existente de 32 bytes em base64 para os textos criptografados. Preserve a chave já configurada |
| `SITE_URL` | Endereço do site publicado, ex.: `https://devenglish.vercel.app` |

> **Resend:** configure `AUTH_RESEND_KEY` e `AUTH_EMAIL_FROM` no Convex Production (não na Vercel). Use o subdomínio verificado `auth.dev-english.com`. Cadastros e acessos por senha ainda não confirmados exigem código de 8 dígitos válido por 15 minutos; recuperação usa outro código e invalida sessões anteriores via Convex Auth. O suporte grava o chamado antes de enviar os avisos em segundo plano. O recibo vai somente ao e-mail verificado da conta, não ao contato digitado no formulário. Nenhum dado do chamado vai por e-mail.

## Publicar

### 1. Backend (Convex de produção)

```bash
npx convex deploy
```

Rode `npx @convex-dev/auth --prod` e configure as variáveis acima também no deployment **Production**.

### 2. Frontend (Vercel)

1. Suba o projeto para o seu GitHub.
2. Na Vercel: **Add New → Project**, escolha o repositório. O framework é detectado como Vite.
3. Em **Settings → Environment Variables**, adicione `CONVEX_DEPLOY_KEY` (Convex → Settings → Deploy Key, de Production).
4. Troque o **Build Command** para:
   ```
   npx convex deploy --cmd 'npm run build'
   ```
   Assim, a cada push, o backend e o site são publicados juntos e a `VITE_CONVEX_URL` é preenchida automaticamente.
5. Depois do primeiro deploy, coloque o endereço da Vercel em `SITE_URL` no Convex.

## Sessão e progresso da conta

O login passa por `/api/session`. A função da Vercel usa o mesmo projeto Convex do frontend. Para outro deployment configure `VITE_CONVEX_URL` tanto na função quanto no build e revise os domínios permitidos em `api/session.js` e `convex/auth.ts`. Para desenvolver, use o servidor do Vite com a URL do Convex de desenvolvimento.

A renovação da sessão e o verificador OAuth usam cookies HttpOnly, Secure e SameSite=Lax em produção. O token de acesso fica em memória. A primeira visita após a atualização remove as credenciais antigas do armazenamento local e exige login. Essa limpeza não invalida uma cópia antiga fora do aparelho. Em caso de exposição, revogue as sessões no servidor.

O Convex calcula os ganhos, o dia de prática e os desbloqueios. Só uma rodada fica aberta por conta, por até 90 minutos e dentro do dia de Brasília. Uma nova rodada substitui a anterior. O visitante tem três demonstrações fixas sem transferência de XP. Aulas exigem 60% de acerto e treinos de frases, 70%. Autoavaliações e revisões manuais não dão XP de liga.

O nivelamento abre mundos para estudar. Para emitir um novo certificado, conclua a trilha e vença o chefão conectado. Certificados já emitidos continuam disponíveis. O histórico de XP anterior foi mantido. Os exercícios comuns têm material didático no navegador e não são uma prova supervisionada.

## Jornada de inglês no trabalho

- **21 missões revisadas**, organizadas em seis habilidades: daily, pedir ajuda, code review, incidentes, carreira e planejamento. O objetivo escolhido no onboarding ou no Perfil orienta as sugestões. Missões mais complexas respeitam o mundo liberado pelo nivelamento.
- **Missão diária em três etapas:** recuperar uma frase sem consultar, aprender uma estrutura e escrever uma resposta aplicada. O andamento sincroniza entre dispositivos e a troca do dia segue Brasília.
- **Prática sem IA:** visitantes e alunos sem cota podem comparar sua resposta com um exemplo comentado. Na conta, a missão dá 5 XP uma vez por dia com acerto na questão ou avaliação aprovada pelo servidor. A autoavaliação não comprova domínio de uma habilidade.
- **Feedback de escrita e conversação:** usa os provedores já configurados no backend. São avaliados clareza, inglês e objetivo da tarefa, com até duas sugestões de melhoria. Encerrar uma conversa com feedback requer ao menos duas respostas do aluno e usa uma mensagem da cota. Não é feita avaliação de pronúncia a partir de transcrição.
- **Progresso por habilidade:** uma habilidade fica demonstrada após resultados de pelo menos 70/100 em duas atividades diferentes e em dias diferentes. As avaliações são gravadas exclusivamente por uma mutation interna após validar a resposta do modelo; o cliente não pode enviá-las pelo salvamento de progresso.
- **Vila em restauração:** Biblioteca, Oficina e Praça refletem essas habilidades e dão acesso a frases, missões e conversa. O dado concede apenas bônus; não libera habilidades ou pula conteúdo.
- **Evolução na escrita:** o Perfil compara a primeira e a última tentativa de uma missão. São guardadas só essas duas amostras, criptografadas com a mesma `DATA_KEY` usada pelos erros de revisão. Os textos não entram no cache local nem nos eventos de analytics. Conversas completas e áudios continuam sem ser armazenados.
- **Revisão dos erros:** novas correções podem trazer uma tarefa em outro contexto. A revisão alterna essa tarefa com a frase original; erros recorrentes voltam para a fila.

O bônus de avaliação é de até 20 XP por atividade por dia, além do bônus de meta quando aplicável, respeitando o teto diário já existente. Repetir uma tentativa melhora a evidência sem repetir esse bônus no mesmo dia. Falhas de provedor ou de validação do feedback devolvem a mensagem da cota.

### Publicação desta atualização

Publique o backend e o frontend juntos pelo fluxo Convex/Vercel descrito acima. Os novos campos do schema são opcionais e preservam os saves antigos; não há migração destrutiva. A atualização usa as chaves de IA existentes e a `DATA_KEY` do ambiente Convex. **Preserve a `DATA_KEY` já configurada**: trocar a chave impede a leitura dos textos antigos criptografados.

### Testes

```bash
npm ci
npm test
npm run typecheck
npx playwright install chromium
npm run test:e2e
npm run build
```

Os testes de navegador exercitam o motor real com um backend simulado, sem consumir cota de IA. Cobrem visitante, retomada da missão, falta de cota, revisão contextual, comparação de tentativas, recompensas, conversa e layout mobile nos temas. Para usar um Chromium já instalado, defina `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. Chamadas reais de IA, sincronização Convex em produção e microfone em aparelhos físicos dependem do ambiente publicado.

## Ensaios personalizados e planos

- **Ensaiar uma reunião:** em Conversa, abra “Ensaie sua próxima reunião” ou use `/app/ensaio`. Escolha o tipo de conversa, descreva a situação, defina seu objetivo e receba frases de preparação. O contexto acompanha a conversa por texto ou voz e o feedback final.
- **Como digo isso?:** disponível no ensaio e nas conversas existentes. O aluno explica sua intenção em português e recebe uma opção em inglês, tradução e explicação. “Usar no rascunho” preenche o campo; a mensagem só é enviada pelo próprio aluno.
- **Revisar uma frase:** o feedback pode oferecer uma correção de uma fala real do aluno. “Guardar frase para treinar amanhã” guarda apenas esse trecho e um exercício em outro contexto, criptografados com a `DATA_KEY` existente. A revisão fica disponível em 24 horas. O histórico completo e o contexto pessoal do ensaio não são persistidos.
- **Cota única:** preparação, ajuda, resposta e feedback usam a mesma cota de IA. Os novos recursos validam a resposta do modelo antes de confirmar o consumo e devolvem a mensagem em falhas. Ensaios pessoais não concedem evidências de domínio, porque os objetivos têm dificuldades diferentes.
- **Planos e Stripe:** `/app/planos` apresenta a oferta validada no Stripe, abre o checkout hospedado e o portal do cliente. A cota gratuita por patente é preservada. A cobrança fica desativada até concluir a configuração abaixo.
- **Acesso Premium:** usa a assinatura sincronizada pelo componente oficial `@convex-dev/stripe`, o preço aprovado no servidor e o período realmente coberto por uma fatura paga. A URL de retorno não libera acesso. Faturas não pagas, assinaturas incompletas e períodos vencidos não liberam a cota. A regra de acesso interno por `users.premiumUntil` continua disponível para pilotos; clientes não podem atribuí-la.
- **Cota:** `AI_PREMIUM_DAILY_LIMIT` controla o limite de IA do Premium (padrão do lançamento: 50/dia). O limite global do app e os limites de voz continuam valendo; o plano não promete uso ilimitado. Defina os limites comerciais após medir o consumo real.

### Configurar o Stripe

A integração está pronta no código e permanece sem cobrança enquanto faltarem a conta autorizada, o preço e as chaves. Use primeiro um ambiente de teste do Stripe.

1. Cadastre um produto Dev English Premium e um preço **recorrente mensal de R$ 14,99 em BRL** (1499 centavos), aprovado para o lançamento. A oferta inicial inclui 50 mensagens de IA por dia. O checkout rejeita preços com valor, moeda ou periodicidade diferentes da oferta aprovada em `shared/billing.ts`. O aplicativo não recebe preço, cliente ou URL de retorno enviados pelo navegador.
2. No **Convex**, configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` e `STRIPE_PRICE_ID`. Configure `STRIPE_CHECKOUT_ENABLED=false` durante a preparação. Nunca coloque a chave secreta ou o segredo do webhook em variáveis `VITE_*` nem em arquivos versionados.
3. Cadastre o endpoint **`https://shiny-emu-443.convex.site/stripe/webhook`**, com API **`2026-11-18.endive`**, e os eventos: `customer.created`, `customer.updated`, `customer.deleted`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `invoice.created`, `invoice.finalized`, `invoice.updated`, `invoice.paid`, `invoice.payment_failed`, `payment_intent.succeeded`, `charge.refunded` e `refund.failed`. Copie o segredo de assinatura desse endpoint para `STRIPE_WEBHOOK_SECRET` no mesmo ambiente.
4. Configure o portal do cliente com atualização de cartão, histórico de faturas e cancelamento **ao fim do período**. Planos alternativos, trocas e períodos de teste não são oferecidos por esta integração. Se usar uma configuração específica do portal, informe `STRIPE_PORTAL_CONFIG_ID`.
5. Sincronize o catálogo com `npx convex run billing:syncCatalog --prod` usando credencial de deploy, ou abra Planos com uma conta autenticada depois de configurar as variáveis. A oferta é validada no servidor e o preço exibido vem do Stripe.
6. Depois de testar checkout, webhook de pagamento, falha de pagamento e cancelamento no ambiente de teste, configure as chaves e o endpoint de produção e altere `STRIPE_CHECKOUT_ENABLED=true`. O preço e o endpoint precisam pertencer ao mesmo ambiente da chave. O indicador de teste aparece no app quando o catálogo pertence ao ambiente de teste.

`SITE_URL` determina as URLs fixas de retorno. O frontend não recebe a chave secreta. Checkout exige login, reutiliza a sessão aberta, bloqueia criação duplicada e usa chave de idempotência. O portal sempre usa o cliente vinculado à conta autenticada. Webhooks são verificados, deduplicados e sincronizados pelo componente oficial; o app só registra cobertura de acesso a partir de `invoice.paid` e das linhas do preço aprovado. Renovação fora de ordem não reutiliza o pagamento anterior para conceder outro mês.

Para mudar o preço para novos clientes, preserve os IDs antigos em `STRIPE_PREMIUM_PRICE_IDS` (separados por vírgula), além do novo `STRIPE_PRICE_ID`, para que assinantes anteriores mantenham seu acesso. Não altere uma assinatura existente para outro preço sem uma decisão comercial explícita.

Excluir a conta remove o cliente vinculado no Stripe, cancelando suas assinaturas antes de apagar o usuário local. Se o Stripe estiver indisponível, a conta é preservada e a interface explica o erro. Reembolsos são tratados pelo suporte no Stripe; o aplicativo não executa reembolsos automáticos.

Os testes incluem a interface real do ensaio com serviços simulados: contexto entre chamadas, ajuda sem envio automático, recuperação de rascunho, falta de cota, erro ao salvar e nova tentativa. Os testes de contrato rejeitam trechos inventados pelo modelo e verificam a expiração do acesso Premium.

## Custos

- **Convex, Vercel e Resend:** planos gratuitos atendem bem o começo.
- **IA:** o consumo depende dos modelos configurados. As cotas por patente e `AI_GLOBAL_DAILY_LIMIT` controlam o número de chamadas.
- **Voz:** áudio e transcrição pelo provedor têm custo conforme o uso; a síntese do navegador é usada como reserva.
