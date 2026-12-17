# Operação de privacidade — Dev English

## Responsabilidade e pendências externas
Controlador: responsável identificado na política pública. Canal: e-mail publicado na política.
Este registro é um plano de adequação, não certificação. Antes de declarar conformidade, documentar e validar para cada fornecedor (Convex, Vercel, Stripe, OpenAI, Resend, Google/LinkedIn quando login escolhido, infraestrutura de push): papel, país, suboperadores, finalidade, retenção/backups, DPA e mecanismo do art. 33. Se forem usadas cláusulas-padrão ANPD, obter a incorporação integral nos contratos conforme Resolução 19/2024. Não presumir que execução do contrato art. 7º, V, por si só autoriza transferência internacional. Não habilitar GEMINI_PRIVACY_APPROVED sem verificar modalidade paga, tratamento, contrato e transferência. Verificar opt-in de compartilhamento/treinamento na OpenAI e controles de retenção; não presumir configuração de conta. Confirmar enquadramento de pequeno porte e eventual necessidade de encarregado com assessoria jurídica.

## Inventário simplificado (registro das operações, art. 37)
| Operação | Dados | Finalidade / base proposta | Retenção app |
|---|---|---|---|
| Conta/login | e-mail, hash/sessões, aceite | serviço / contrato; registro de direitos | vida da conta |
| Aprendizado | progresso, objetivos, respostas selecionadas, correções, notas | contrato | vida da conta |
| IA | texto, áudio, contexto | contrato; segurança/limites em legítimo interesse | trânsito; correções selecionadas; contadores 32 dias |
| Métricas próprias | eventos, identificador pseudônimo, conta quando autenticada | legítimo interesse (documentar teste de balanceamento) | 90 dias |
| Liga e certificados | apelido, pontos, nome do certificado | serviço, legítimo interesse com oposição | até exclusão/revogação |
| Push | endpoint, chaves, hora, fuso, progresso | consentimento opcional | até revogação/invalidade/exclusão |
| Atendimento de pagamentos | e-mail de contato, telefone opcional, assunto, descrição e resposta criptografados | atendimento e exercício de direitos | enquanto necessário; revisar e eliminar após encerramento e prazos legais aplicáveis |
| Cobrança | e-mail e IDs de transação/assinatura | contrato, obrigações legais | conforme necessidade legal/financeira |
| Direitos do titular | solicitação e evidências mínimas | obrigação legal/exercício regular de direitos | definir por finalidade e prescrição |

Revisar minimização, bases e prazos com responsável. Documentar teste de legítimo interesse (finalidade, necessidade, expectativa, impacto, salvaguardas/oposição); revisar dados em backups/logs, registros financeiros e dados dos fornecedores. Verificar criptografia dos registros anteriores com a migração existente (migrations:encryptExisting), sem imprimir conteúdo. Conferir eliminação efetiva do cache legado e execução horária de privacy.retention, acompanhando erros e volumes. A exportação autenticada não inclui senhas, tokens, chaves push ou logs dos terceiros; atender pedidos complementares pelo canal.

## Atendimento aos titulares
Registrar protocolo, data, pedido, identidade verificada de forma proporcional, responsável, prazo e resposta. Não pedir documento ou senha por padrão. Confirmação/acesso simplificado imediato quando possível; declaração completa em até 15 dias (art. 19); outros direitos conforme prazo aplicável. Corrigir e comunicar operadores quando necessário, preservar somente exceções legais, justificar recusas. Permitir acesso aos direitos mesmo sem novo aceite.

## Incidentes (Resolução CD/ANPD nº 15/2024)
1. Registrar hora de conhecimento, sistemas, tipo, escopo, titulares e dados afetados; preservar evidências de acesso restrito.
2. Conter: revogar credenciais afetadas, restringir acesso, interromper transferência insegura, acionar fornecedores. Não apagar evidências.
3. Avaliar risco/dano relevante (sensíveis, crianças, financeiros, autenticação, escala, impacto); documentar decisão e fundamento.
4. Se notificável, comunicar ANPD e titulares em até três dias úteis do conhecimento, salvo prazo legal específico; adotar prazo conservador mesmo se houver hipótese de prazo diferenciado. Descrever natureza, dados, riscos, medidas e contato; complementar informações na forma da regulamentação.
5. Corrigir, testar recuperação, registrar medidas e manter registro de incidentes por ao menos cinco anos, inclusive os não notificados. Revisar acessos, MFA, segredos, backups e controles periodicamente.

Referências oficiais:
- https://planalto.gov.br/ccivil_03/_ato2015-2018/lei/l13709compilado.htm
- https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados
- https://www.gov.br/anpd/pt-br/anpd/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis
- https://developers.openai.com/api/docs/guides/your-data
