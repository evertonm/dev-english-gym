import { APP_HOME, APP_PANELS, APP_TABS } from './routes'
import { formatBillingPrice, PREMIUM_OFFER } from './billing'

export const HELP_ACTIONS = {
  start: { label: 'Abrir tabuleiro', href: APP_HOME },
  challenge: { label: 'Abrir desafio de 90 dias', href: APP_PANELS.challenge },
  study: { label: 'Montar meu plano', href: APP_PANELS.help },
  worlds: { label: 'Ver mundos', href: APP_TABS.learn },
  conversation: { label: 'Praticar conversa', href: APP_TABS.chat },
  phrases: { label: 'Ver frases e revisão', href: APP_TABS.book },
  profile: { label: 'Ver meu perfil', href: APP_TABS.me },
  plans: { label: 'Consultar planos', href: APP_PANELS.plans },
  payment: { label: 'Abrir suporte de pagamentos', href: APP_PANELS.plans + '#pagamentos-ajuda' },
  login: { label: 'Entrar ou criar conta', href: APP_HOME + '?entrar=1' },
  rehearse: { label: 'Ensaiar uma reunião', href: APP_PANELS.rehearsal },
  interview: { label: 'Treinar entrevista', href: APP_PANELS.interview },
  tools: { label: 'Abrir corretor', href: APP_PANELS.tools },
  certs: { label: 'Ver certificados', href: APP_PANELS.certs },
  invite: { label: 'Consultar convites', href: APP_PANELS.invite },
  privacy: { label: 'Meus dados e privacidade', href: APP_PANELS.privacy },
  contact: { label: 'Enviar e-mail ao suporte', href: 'mailto:everton.martins1995@gmail.com' },
} as const
export type HelpAction = keyof typeof HELP_ACTIONS
export type HelpReply = { text: string; actions?: HelpAction[] }

export const HELP_QUESTION_MAX = 400
export const HELP_SUGGESTIONS = [
  'Como começar a estudar?', 'Quanto custa o Premium?', 'Não consigo entrar', 'Ajuda com pagamentos',
] as const
export const HELP_WELCOME = 'Oi! Sou o Bolha, seu assistente do Dev English. Posso ajudar você a começar, entender o app ou resolver dúvidas sobre sua conta.'

const premiumPrice = formatBillingPrice(PREMIUM_OFFER)
const topics: ReadonlyArray<{ pattern: RegExp; text: string; actions: HelpAction[] }> = [
  { pattern: /\b(reembolso|estorno|devolu[cç]ao|devolver|arrependimento)\b/, text: 'Você pode solicitar um reembolso pelo formulário de pagamentos e acompanhar o protocolo na mesma página. Se não conseguir entrar, envie um e-mail ao atendimento. A solicitação passa por análise; o envio do formulário não confirma a devolução.', actions: ['payment','contact'] },
  { pattern: /\b(cancel\w*|assinatura.*parar|parar.*assinatura)\b/, text: 'Em Planos, use Gerenciar assinatura para cancelar a próxima renovação no portal do Stripe, quando disponível. Cancelar a renovação não é o mesmo que pedir reembolso. Para dúvidas sobre uma cobrança, abra o atendimento.', actions: ['plans','payment'] },
  { pattern: /\b(pagamento\w*|cobran[cç]\w*|paguei|fatura\w*|cartao|stripe|pix|boleto|checkout)\b/, text: 'Para ver sua assinatura, faturas e formas de pagamento disponíveis, abra Planos. Se pagou e o Premium não foi liberado, aguarde a confirmação do pagamento e não pague de novo. Se precisar, registre um chamado em Ajuda com pagamentos e reembolsos.', actions: ['plans','payment'] },
  { pattern: /\b(esqueci|redefinir|recuper\w*|senha|codigo|confirm\w*|verific\w*)\b/, text: 'Na tela Entrar, use Esqueci minha senha para solicitar um código se sua conta foi criada com e-mail e senha. O código tem 8 dígitos e vale por 15 minutos. Confira a caixa de spam. Se entrou com Google ou LinkedIn, use o mesmo provedor; não há código adicional nesse fluxo. Nunca compartilhe o código ou senha.', actions: ['login','contact'] },
  { pattern: /\b(login|logar|entrar|acesso|cadastro|cadastrar|registr\w*|google|linkedin|criar conta|conta nova)\b/, text: 'Você pode experimentar o Dev English como visitante. Para sincronizar seu progresso, entre ou crie uma conta pelo ícone no topo. Use e-mail e senha com confirmação de e-mail, Google ou LinkedIn. Se já tem uma conta, tente o mesmo método que usou originalmente.', actions: ['login','contact'] },
  { pattern: /\b(excluir|apagar|privacidade|lgpd|dados pessoais|politica|deletar)\b/, text: 'Você pode consultar seus dados, preferências de privacidade e opções de exclusão em Meus dados e privacidade. Não envie informações pessoais, senhas ou cartões pelo chat. Para falar diretamente com o responsável, use o canal de atendimento.', actions: ['privacy','contact'] },
  { pattern: /\b(90 dias|90d|desafio de 90|checkpoint|meta semanal|jornada de 90)\b/, text: 'Abra o Desafio de 90 dias e faça o diagnóstico inicial. A jornada gratuita acompanha seus dias de prática, as 13 metas semanais e avaliações até o dia 90. A IA usa a cota normal; os checkpoints não consomem IA. O prazo é meta de prática, não garantia de fluência.', actions: ['challenge'] },
  { pattern: /\b(plano de estud\w*|plano de aula\w*|cronograma|roteiro de estud\w*)\b/, text: 'Abra Ajuda · Meu plano para escolher seu objetivo, conferir a próxima etapa e iniciar as atividades sugeridas. O plano acompanha o seu progresso no Dev English.', actions: ['study','start'] },
  { pattern: /\b(pre[cç]o|custa|valor|premium|plano\w*|gratuit\w*|gratis|assinatura|mensalidade)\b/, text: `A trilha, os mundos e as missões têm acesso gratuito. O plano Premium tem oferta mensal de ${premiumPrice} e até ${PREMIUM_OFFER.dailyLimit} mensagens de IA por dia, limitado a ${PREMIUM_OFFER.monthlyLimit} por mês. Confira o preço, sua cota e a disponibilidade da assinatura na tela Planos.`, actions: ['plans','start'] },
  { pattern: /\b(cota|limite|credito\w*|mensagen\w*|ia|inteligencia artificial|chatgpt)\b/, text: 'A conta gratuita começa com 10 mensagens de IA por dia; a cota cresce com sua patente, até 40, além dos bônus aplicáveis. Conversas, ensaios, feedback e consultas opcionais do Bolha compartilham a mesma cota. As dúvidas prontas deste assistente não usam IA. Consulte seu limite atual em Planos.', actions: ['plans','conversation'] },
  { pattern: /\b(certificad\w*|diploma)\b/, text: 'O Dev English disponibiliza certificados por mundo concluído. Abra Certificados para ver quais estão disponíveis e acompanhar os requisitos.', actions: ['certs','worlds'] },
  { pattern: /\b(convite\w*|indic\w*|amigo\w*|referral)\b/, text: 'No recurso Convites você pode conferir seu código e as regras dos bônus por indicação. Abra a seção para ver os detalhes da sua conta.', actions: ['invite'] },
  { pattern: /\b(microfone|audio|voz|pronuncia|falar|grav\w*)\b/, text: 'Na área Conversa você pode praticar por texto e, quando disponível, por voz. Autorize o microfone no navegador e verifique se ele está funcionando. Se não puder usar voz, continue por texto.', actions: ['conversation'] },
  { pattern: /\b(entrevista\w*|vaga internacional|emprego|carreira)\b/, text: 'Para praticar inglês em entrevistas de tecnologia, abra Entrevista, escolha a etapa e responda como faria numa seleção. Também vale revisar seu plano de estudos com o objetivo de trabalhar no exterior.', actions: ['interview','study'] },
  { pattern: /\b(daily|reuniao|reuni[õo]es|code review|ensaio|ensaiar|simula\w*|convers\w*)\b/, text: 'Em Conversa você treina situações reais de tecnologia, como daily, code review e pedir ajuda. Para preparar uma reunião específica, use Ensaiar uma reunião e descreva a situação e o objetivo, sem informações confidenciais.', actions: ['conversation','rehearse'] },
  { pattern: /\b(corrig\w*|corretor|traduz\w*|formular|frase\w*|revis\w*)\b/, text: 'Na seção Frases você encontra expressões úteis e revisão. Use o Corretor para melhorar um texto em inglês; durante uma conversa, Como digo isso? ajuda a formular uma resposta sem enviá-la automaticamente.', actions: ['phrases','tools'] },
  { pattern: /\b(xp|patente\w*|ofensiva|sequencia|dado|ba[uú]|estrela\w*|ranking)\b/, text: 'O XP representa sua evolução e aumenta com as atividades. A ofensiva acompanha os dias seguidos de prática. O dado dá um bônus diário, mas não pula conteúdo. Confira seu progresso e sua patente no Perfil.', actions: ['profile','start'] },
  { pattern: /\b(mundo\w*|fase\w*|nivel\w*|bloquead\w*|liberar|tabuleiro|trilha)\b/, text: 'O aprendizado acontece por mundos e casas no tabuleiro. Faça a atividade da casa atual e avance conforme os requisitos da trilha. Se ainda não sabe seu nível, abra o plano de estudos e faça o nivelamento.', actions: ['worlds','study'] },
  { pattern: /\b(come[cç]\w*|estud\w*|aprend\w*|iniciante|miss[aã]o|miss[oõ]es|aula\w*|treino|nivelamento)\b/, text: 'Comece pelo Tabuleiro e pela missão do dia: revise uma frase, aprenda uma estrutura e use-a numa situação de trabalho. Se quiser uma sequência personalizada, abra Ajuda · Meu plano e escolha seu objetivo.', actions: ['start','study'] },
  { pattern: /\b(suporte|atendimento|contato|telefone|whatsapp|falar com|humano|erro|bug|problema|n[aã]o funciona)\b/, text: 'Se algo não está funcionando, tente atualizar a página e confirme que está conectado à conta correta. Se continuar, envie um e-mail ao atendimento descrevendo o que aconteceu, sem senhas ou dados sensíveis. Para pagamentos, use o formulário de chamados.', actions: ['contact','payment'] },
  { pattern: /^(oi+|ola|opa|bom dia|boa tarde|boa noite|e ai|hello|hi|hey)[!.?\s]*$/, text: 'Oi! Tudo bem? Me conta o que você quer fazer no Dev English e eu te ajudo.', actions: ['study','plans'] },
  { pattern: /^(obrigad[oa]|valeu|vlw|thanks|thank you|show|beleza)[!.?\s]*$/, text: 'Imagina! Se pintar outra dúvida durante o treino, é só me chamar.', actions: [] },
]

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ')

export function answerHelpQuestion(question: string): HelpReply | null {
  const value = normalize(question)
  const topic = topics.find(topic => topic.pattern.test(value))
  return topic ? { text:topic.text, actions:topic.actions } : null
}

// A conservative filter: don't pass obvious contact details, payment numbers or secrets to AI.
// It is not a substitute for the user's instruction to avoid confidential information.
export function hasSensitiveHelpText(question: string) {
  const text = normalize(question)
  return /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(question)
    || /(?:\+?\d[\s().-]*){10,}/.test(question)
    || /\b(?:sk|rk|pk)_(?:live|test)_[a-z0-9]+|\bsk-[a-z0-9_-]{8,}|\bre_[a-z0-9_-]{10,}|\bBearer\s+[a-z0-9._-]{8,}/i.test(question)
    || /\b(?:senha|password|pin|cvv|codigo de confirmacao|codigo de verificacao|token|api key)\s*(?:[:=]|e\s+)\s*\S+/i.test(text)
    || /\b\d{8}\b/.test(question)
}

export const HELP_SENSITIVE_REPLY: HelpReply = {
  text: 'Parece que a mensagem contém um dado pessoal ou código. Por segurança, não vou encaminhá-la à IA. Reescreva sua dúvida sem e-mail, telefone, senha, código ou número de cartão.',
  actions: ['privacy','contact'],
}

// Use exactly the same approved FAQ facts to ground the optional model fallback.
export const HELP_FACTS = topics.filter(t => t.actions.length > 0).map(t => t.text).join('\n')
export function parseHelpAiAnswer(raw: string): string | null {
  try {
    const value:unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || !('answer' in value) || typeof value.answer !== 'string') return null
    const answer = value.answer.trim()
    return answer.length > 0 && answer.length <= 1100 && !hasSensitiveHelpText(answer) ? answer : null
  } catch { return null }
}
