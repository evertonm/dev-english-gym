import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
await mkdir(new URL('../test-results/',import.meta.url),{recursive:true})
const dir=await mkdtemp(new URL('../test-results/help-handler-',import.meta.url))
const compiled=await build({entryPoints:['convex/ai.ts'],bundle:true,packages:'external',platform:'node',format:'esm',write:false})
const path=dir+'/ai.mjs'
await writeFile(path,compiled.outputFiles[0].text)
const ai=await import(pathToFileURL(path))
const realFetch=globalThis.fetch
const savedKey=process.env.OPENAI_API_KEY
process.env.OPENAI_API_KEY='mock-not-a-real-key'
after(async()=>{globalThis.fetch=realFetch;if(savedKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=savedKey;await rm(dir,{recursive:true,force:true})})
const call=(ctx,question)=>ai.helpAssistant._handler(ctx,{question})
const ctx=(user='learner',gate='OK')=>{
  const mutations=[]
  return {mutations,runQuery:async()=>user,runMutation:async(ref,args)=>{mutations.push(args);return gate}}
}
const question='What is the difference between since and for?'
test('known and sensitive inputs never reserve quota or call a provider',async()=>{
  const c=ctx()
  globalThis.fetch=async()=>assert.fail('unexpected provider request')
  assert.equal((await call(c,'Quanto custa o Premium?')).ok,true)
  assert.equal((await call(c,'senha: abc123456')).code,'BAD_INPUT')
  assert.equal(c.mutations.length,0)
})
test('unanswered questions require login and available quota',async()=>{
  globalThis.fetch=async()=>assert.fail('unexpected provider request')
  const guest=ctx(null)
  assert.equal((await call(guest,question)).code,'UNAUTHENTICATED')
  assert.equal(guest.mutations.length,0)
  const limited=ctx('learner','LIMIT')
  assert.equal((await call(limited,question)).code,'LIMIT')
  assert.equal(limited.mutations.length,1)
})
test('fallback sends just the selected question and consumes one shared message',async()=>{
  const c=ctx()
  let body
  globalThis.fetch=async(url,options)=>{
    assert.equal(String(url),'https://api.openai.com/v1/chat/completions')
    body=JSON.parse(options.body)
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({answer:'Since indica o ponto inicial; for indica a duração.'})}}]}),{status:200})
  }
  const result=await call(c,question)
  assert.equal(result.ok,true)
  assert.match(result.text,/Since/)
  assert.equal(c.mutations.length,1)
  assert.equal(body.store,false)
  assert.deepEqual(body.messages.slice(1),[{role:'user',content:question}])
})
test('invalid model output returns the reserved quota',async()=>{
  const c=ctx()
  globalThis.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:'invalid JSON'}}]}),{status:200})
  assert.equal((await call(c,question)).code,'ERROR')
  assert.equal(c.mutations.length,2)
  assert.equal(c.mutations[1].userId,c.mutations[0].userId)
  assert.equal(c.mutations[1].day,c.mutations[0].day)
})
