import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

await mkdir(new URL('../test-results/',import.meta.url),{recursive:true})
const dir=await mkdtemp(new URL('../test-results/help-assistant-',import.meta.url))
const bundle=await build({entryPoints:['shared/helpAssistant.ts'],bundle:true,platform:'node',format:'esm',write:false})
const path=dir+'/faq.mjs'
await writeFile(path,bundle.outputFiles[0].text)
const help=await import(pathToFileURL(path))
after(()=>rm(dir,{recursive:true,force:true}))

test('all suggested questions get useful replies and fixed navigation',()=>{
  for(const question of help.HELP_SUGGESTIONS) {
    const reply=help.answerHelpQuestion(question)
    assert.ok(reply?.text)
    assert.ok(reply.actions?.length)
    for(const action of reply.actions) assert.ok(help.HELP_ACTIONS[action]?.href)
  }
})
test('classifies payment and password before generic account or plan intents',()=>{
  assert.ok(help.answerHelpQuestion('Quero reembolso do Premium').actions.includes('payment'))
  assert.match(help.answerHelpQuestion('Esqueci a senha da minha conta').text,/8 dígitos/)
  assert.ok(help.answerHelpQuestion('Como cancelar a assinatura?').actions.includes('plans'))
  assert.ok(help.answerHelpQuestion('Como montar um plano de estudos?').actions.includes('study'))
  assert.equal(help.HELP_ACTIONS.payment.href,'/app/planos#pagamentos-ajuda')
})
test('recognizes Portuguese accents, avoids matching fragments and does not invent unknown answers',()=>{
  assert.ok(help.answerHelpQuestion('   QUANTO CUSTA O PREMIUM?  ').actions.includes('plans'))
  assert.equal(help.answerHelpQuestion('Qual é a capital de Marte?'),null)
  assert.equal(help.answerHelpQuestion('o cachorro foi embora'),null)
})
test('obvious personal data and secrets are blocked from model fallback',()=>{
  for(const value of ['meu email user@example.test','senha: abc123','sk-abcdef123456','12345678','11999999999','4111 1111 1111 1111']) assert.equal(help.hasSensitiveHelpText(value),true,value)
  for(const value of ['esqueci minha senha','quanto custa?','o código não chegou','como treinar uma daily?']) assert.equal(help.hasSensitiveHelpText(value),false,value)
})
test('only a bounded and valid non-sensitive JSON answer is accepted',()=>{
  assert.equal(help.parseHelpAiAnswer('{"answer":"  Veja seu plano.  "}'),'Veja seu plano.')
  assert.equal(help.parseHelpAiAnswer('Not JSON'),null)
  assert.equal(help.parseHelpAiAnswer('{"answer":42}'),null)
  assert.equal(help.parseHelpAiAnswer(JSON.stringify({answer:'x'.repeat(1101)})),null)
  assert.equal(help.parseHelpAiAnswer(JSON.stringify({answer:'Fale com user@example.test'})),null)
})
