# Confirmação de e-mail — ativação

Não publicar antes de verificar o domínio de envio e confirmar entrega real de e-mails. A implementação usa Password({verify: ResendOTP}) do @convex-dev/auth 0.0.98; nenhuma sessão nova por senha é emitida para uma conta sem e-mail verificado. O cadastro pode criar um registro pendente.

1. No Resend, adicionar e verificar auth.dev-english.com (envio transacional); copiar exatamente os registros SPF/DKIM/MX de envio fornecidos pelo painel para GoDaddy. Não substituir os registros A/CNAME do site. Não contratar caixa postal.
2. Gerar chave com permissão de envio e escopo do domínio. No Convex de produção, configurar AUTH_RESEND_KEY diretamente no painel (não compartilhar no chat ou GitHub) e AUTH_EMAIL_FROM = Dev English <no-reply@auth.dev-english.com>. Verificar condições contratuais e retenção do Resend.
3. Testar o envio para uma caixa de teste autorizada; não utilizar onboarding@resend.dev em produção. Validar também o redirecionamento do Convex Auth para https://dev-english.com antes da publicação.
4. Validar em ambiente isolado: cadastro sem sessão antes do OTP; código de oito dígitos, expiração em 15 min, incorreto e reutilizado rejeitados, código de outro e-mail rejeitado; reenvio pela tela de login com senha; indisponibilidade do provedor não libera sessão; login de conta verificada sem novo código; primeiro login de conta antiga não verificada exige código e mantém progresso; OAuth sem criar duplicatas para contas já verificadas; conflito com conta não verificada não é vinculado automaticamente. Conferir limite de tentativas do Convex Auth e controle de frequência de envio, proteção contra cadastros automatizados e limpeza de cadastros pendentes antes de lançamento público. Não há migração de sessões antigas nesta alteração: elas precisam de avaliação e estratégia de revogação separada, para evitar interromper usuários legítimos.
5. Validar TypeScript, build e testes de regressão; somente então publicar e monitorar erros de autenticação e entregabilidade.

Referência para a versão fixada: https://labs.convex.dev/auth/config/passwords
