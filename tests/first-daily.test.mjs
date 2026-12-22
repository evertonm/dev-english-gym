import test, {after} from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { dailySource, summarizeDaily, validDailyEvent } from '../shared/firstDaily.ts'

await mkdir('test-results', { recursive: true })
const dir = await mkdtemp('test-results/daily-')
const compiled = await build({entryPoints:['convex/ai.ts'], bundle:true, packages:'external', platform:'node', format:'esm', write:false})
await writeFile(dir+'/ai.mjs', compiled.outputFiles[0].text)
const ai = await import(pathToFileURL(dir+'/ai.mjs'))
const realFetch = globalThis.fetch
const saved = {OPENAI_API_KEY:process.env.OPENAI_API_KEY,DATA_KEY:process.env.DATA_KEY}
process.env.OPENAI_API_KEY='mock'
process.env.DATA_KEY=Buffer.alloc(32, 1).toString('base64')
after(async () => {
  globalThis.fetch = realFetch
  for (const [k,v] of Object.entries(saved)) if(v===undefined) delete process.env[k];else process.env[k]=v
  await rm(dir,{recursive:true,force:true})
})
function mockContext(ip='192.0.2.1') {
  const rows = {aiGlobal:[], dailyTrials:[]}
  const db = {
    query(table) {
      return {withIndex(_key, filter) {
        let day
        filter({eq: (_key,value)=>{day=value}})
        const found=rows[table].filter(r=>r.day===day)
        return {take: n=>found.slice(0,n), unique:()=>found[0]}
      }}
    },
    insert: (table,row)=>rows[table].push({_id:table,...row}),
    patch: (id,patch)=>Object.assign(rows[id][0],patch),
  }
  return { rows, meta:{getRequestMetadata:async()=>({ip})}, runMutation:(_,args)=>ai.reserveDailyTrial._handler({db},args) }
}
const send = (ctx,answer='I fixed the login page.')=>ai.firstDaily._handler(ctx,{answer})

test('first daily reserves both budgets once and never sends the network ID to OpenAI', async()=>{
  const ctx=mockContext()
  const calls=[]
  const result={reply:'Great work!',phrase:'I fixed the login page.',tip:'Use fixed para falar do passado.'}
  globalThis.fetch=async(url,options)=>{
    calls.push(JSON.parse(options.body))
    return Response.json({choices:[{message:{content:JSON.stringify(result)}}],usage:{prompt_tokens:30,completion_tokens:40}})
  }
  assert.deepEqual(await send(ctx),{ok:true,...result})
  assert.equal((await send(ctx,'I reviewed a PR.')).code,'LIMIT')
  assert.equal(calls.length,1)
  assert.equal(calls[0].store,false)
  assert.equal(calls[0].messages.length,2)
  assert.equal(ctx.rows.aiGlobal[0].count,1)
  assert.doesNotMatch(JSON.stringify(calls)+JSON.stringify(ctx.rows),/192\.0\.2\.1/)
  assert.doesNotMatch(JSON.stringify(ctx.rows),/login page/)
})

test('missing metadata, sensitive text and both spending caps block external calls', async()=>{
  let calls=0
  globalThis.fetch=async()=>{calls++;throw Error()}
  const ctx=mockContext()
  const day=new Date().toISOString().slice(0,10)
  assert.equal((await send(mockContext(null))).code,'UNAVAILABLE')
  for(const input of ['   ','a'.repeat(181),'bob@example.com','password: abcdef'])assert.equal((await send(ctx,input)).code,'INVALID')
  assert.equal(ctx.rows.dailyTrials.length,0)
  ctx.rows.aiGlobal.push({day,count:300})
  assert.equal((await send(ctx)).code,'LIMIT')
  ctx.rows.aiGlobal[0].count=0
  ctx.rows.dailyTrials=Array.from({length:30},(_,i)=>({day,network:String(i)}))
  assert.equal((await send(ctx)).code,'LIMIT')
  assert.equal(calls,0)
})

test('bad model output never becomes feedback or triggers another provider call', async()=>{
  const ctx=mockContext()
  let calls=0
  globalThis.fetch=async()=>{calls++;return Response.json({choices:[{message:{content:'{}'}}]})}
  assert.equal((await send(ctx)).code,'UNAVAILABLE')
  assert.equal((await send(ctx)).code,'LIMIT')
  assert.equal(calls,1)
})

test('first daily separates visits, skips and inactivity, even on a shared browser',()=>{
  const day='2026-12-22', prior='2026-12-21'
  const row=(id,stage,ts,d=day)=>({name:'daily_'+stage,day:d,props:String(id).padStart(16,'0')+'.tabnews',ts,anon:'samebrowser'})
  const events=[row(1,'view',1),row(1,'start',2),row(1,'start',3),row(2,'view',4),row(2,'skip',5),
    row(3,'view',6),row(3,'start',7),row(3,'send',8),row(3,'done',9),row(3,'board',10),row(3,'ai',9),
    row(4,'view',999999),row(5,'view',0,prior),row(6,'board',12),
    {name:'daily_landing',anon:'samebrowser',props:'tabnews',ts:1,day}]
  const summary=summarizeDaily(events.reverse(),day,1000000)
  assert.deepEqual(summary.stages.map(r=>r.n),[4,2,1,1,1])
  assert.deepEqual(summary.stages.map(r=>r.stopped),[0,1,0,0,0])
  assert.equal(summary.ai,1)
  assert.equal(summary.landing,1)
  assert.equal(summary.skip,1)
  assert.equal(summary.sources[0].n,4)
  assert.equal(dailySource('https://www.tabnews.com.br/article',null),'tabnews')
  assert.equal(dailySource('https://notreddit.com/',null),'outros')
  assert.equal(validDailyEvent('daily_view','alice@example.com'),false)
  assert.equal(validDailyEvent('daily_board','0000000000000000.direto.surplus'),false)
})
