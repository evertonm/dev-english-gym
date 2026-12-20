import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

await mkdir(new URL('../test-results/', import.meta.url), { recursive: true })
const dir = await mkdtemp(new URL('../test-results/email-', import.meta.url))
const output = await build({entryPoints:['convex/ResendOTP.ts'],bundle:true,packages:'external',platform:'node',format:'esm',write:false})
const path = dir + '/mail.mjs'
await writeFile(path, output.outputFiles[0].text)
const mail = await import(pathToFileURL(path))
const savedFetch = globalThis.fetch
const original = Object.fromEntries(['AUTH_RESEND_KEY','AUTH_EMAIL_FROM'].map(key=>[key,process.env[key]]))
after(async () => {
  globalThis.fetch = savedFetch
  for (const [key,value] of Object.entries(original)) if (value === undefined) delete process.env[key]; else process.env[key] = value
  await rm(dir,{recursive:true,force:true})
})

test('verification and reset use different IDs and eight digit codes', () => {
  assert.notEqual(mail.ResendOTP.options.id,mail.ResendPasswordReset.options.id)
  for (let i=0;i<100;i++) assert.match(mail.generateOTP(), /^\d{8}$/)
})
test('requires both server environment variables and fails without sending', async () => {
  delete process.env.AUTH_RESEND_KEY
  delete process.env.AUTH_EMAIL_FROM
  globalThis.fetch = async () => { throw new Error('Unexpected request') }
  assert.equal(mail.emailConfigured(),false)
  await assert.rejects(mail.sendTransactionalEmail('test@example.test','Test','Body'),/EMAIL_NOT_CONFIGURED/)
})
test('sends through Resend with the configured sender and idempotency key', async () => {
  process.env.AUTH_RESEND_KEY='fake_key'
  process.env.AUTH_EMAIL_FROM='Dev English <contato@auth.dev-english.com>'
  let seen
  globalThis.fetch = async (url,options) => { seen = {url,options}; return new Response('{}',{status:200}) }
  await mail.sendTransactionalEmail('test@example.test','Test','Body','test-key')
  assert.equal(seen.url,'https://api.resend.com/emails')
  assert.equal(seen.options.headers.Authorization,'Bearer fake_key')
  assert.equal(seen.options.headers['Idempotency-Key'],'test-key')
  assert.deepEqual(JSON.parse(seen.options.body),{from:process.env.AUTH_EMAIL_FROM,to:['test@example.test'],subject:'Test',text:'Body'})
})
test('provider errors are sanitized and never include response body', async () => {
  globalThis.fetch = async () => new Response('secret response body',{status:429})
  await assert.rejects(mail.sendTransactionalEmail('test@example.test','Test','Body'),{message:'EMAIL_SEND_FAILED (429)'})
})
