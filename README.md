# Dev English Gym

Inglês de trabalho para desenvolvedores brasileiros: aulas curtas, treino de frases, conversa com IA (texto ou voz) e revisão dos próprios erros.

- **Frontend:** React 19 + Vite (`src/`). O app em si é um motor em DOM puro (`src/gym/engine.ts`) montado por `src/App.tsx`.
- **Backend e banco:** Convex (`convex/`).
- **Login:** código de 6 dígitos por e-mail, com Convex Auth + Resend.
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
| `AUTH_EMAIL_FROM` | Remetente, ex.: `Dev English <login@seudominio.com>` |
| `OPENAI_API_KEY` | Chave do provedor principal de IA |
| `OPENAI_MODEL` | Opcional. Padrão: `gpt-4.1-mini` |
| `GEMINI_API_KEY` | Chave do Google AI Studio para a IA de reserva |
| `GEMINI_MODEL` | Opcional. Padrão: `gemini-3.1-flash-lite` |
| `AI_GLOBAL_DAILY_LIMIT` | Opcional. Cota de chamadas para o app inteiro. Padrão: 450; as cotas por patente ficam em `convex/perks.ts` |
| `DATA_KEY` | Chave existente de 32 bytes em base64 para os textos criptografados. Preserve a chave já configurada |
| `SITE_URL` | Endereço do site publicado, ex.: `https://devenglish.vercel.app` |

> **Resend:** sem domínio verificado, o Resend só envia para o e-mail da sua própria conta (remetente `onboarding@resend.dev`). Para enviar para qualquer usuário, verifique um domínio em resend.com → Domains e use-o em `AUTH_EMAIL_FROM`.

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

## Jornada de inglês no trabalho

- **21 missões revisadas**, organizadas em seis habilidades: daily, pedir ajuda, code review, incidentes, carreira e planejamento. O objetivo escolhido no onboarding ou no Perfil orienta as sugestões. Missões mais complexas respeitam o mundo liberado pelo nivelamento.
- **Missão diária em três etapas:** recuperar uma frase sem consultar, aprender uma estrutura e escrever uma resposta aplicada. O andamento sincroniza entre dispositivos e a troca do dia segue Brasília.
- **Prática sem IA:** visitantes e alunos sem cota podem comparar sua resposta com um exemplo comentado. Cada missão concluída dá 5 XP uma vez por dia e conta para a ofensiva. A autoavaliação não comprova domínio de uma habilidade.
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
- **Planos:** `/app/planos` mostra a cota atual, a renovação e o plano gratuito. A cota gratuita existente por patente é preservada (10 a 40 por dia, mais bônus). Premium está em preparação, com registro de interesse autenticado e sem checkout, preço publicado ou cobrança automática.
- **Preparação para Premium:** o acesso é verificado no servidor por `users.premiumUntil`, e a cota maior é configurável por `AI_PREMIUM_DAILY_LIMIT` (padrão interno: 100/dia). Só a mutation **interna** `ai.setPremium` pode atribuir esse acesso; antes de vender, configure o meio de pagamento, os preços e um webhook verificado. Expiração retorna automaticamente à cota gratuita e o limite global continua valendo.

Os testes incluem a interface real do ensaio com serviços simulados: contexto entre chamadas, ajuda sem envio automático, recuperação de rascunho, falta de cota, erro ao salvar e nova tentativa. Os testes de contrato rejeitam trechos inventados pelo modelo e verificam a expiração do acesso Premium.

## Custos

- **Convex, Vercel e Resend:** planos gratuitos atendem bem o começo.
- **IA:** o consumo depende dos modelos configurados. As cotas por patente e `AI_GLOBAL_DAILY_LIMIT` controlam o número de chamadas.
- **Voz:** áudio e transcrição pelo provedor têm custo conforme o uso; a síntese do navegador é usada como reserva.
