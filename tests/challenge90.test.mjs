import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
await mkdir(new URL('../test-results/',import.meta.url),{recursive:true})
const dir=await mkdtemp(new URL('../test-results/challenge90-',import.meta.url))
const compiled=await build({entryPoints:['shared/challenge90.ts'],bundle:true,platform:'node',format:'esm',write:false})
const path=dir+'/challenge.mjs'
await writeFile(path,compiled.outputFiles[0].text)
const c=await import(pathToFileURL(path))
after(()=>rm(dir,{recursive:true,force:true}))
const start='2026-12-20'
test('calendar uses Brasília and remains correct across year and month boundaries',()=>{
  assert.equal(c.journeyDay(Date.parse('2026-12-21T02:59:59Z')),start)
  assert.equal(c.journeyDay(Date.parse('2026-12-21T03:00:00Z')),'2026-12-21')
  assert.equal(c.offsetDay(start,'2027-01-01'),12)
  const state=c.newChallenge(start)
  assert.equal(c.journeyWeek(state,c.addDays(start,6)),1)
  assert.equal(c.journeyWeek(state,c.addDays(start,7)),2)
  assert.equal(c.journeyWeek(state,c.addDays(start,84)),13)
  assert.equal(c.journeyStats(state,c.addDays(start,120)).elapsed,90)
  assert.equal(c.journeyStats(state,start).weeks[12].last,90)
})
test('only one practice per distinct day, no pre-enrollment or after day 90',()=>{
  const state=c.newChallenge(start)
  assert.equal(c.markPractice(state,c.addDays(start,-1)),state)
  const day1=c.markPractice(state,start)
  assert.equal(c.markPractice(day1,start),day1)
  assert.equal(c.markPractice(day1,c.addDays(start,90)),day1)
  assert.equal(c.markPractice(day1,c.addDays(start,89)).practiceDays.length,2)
})
test('90 practice days are retained, all weekly goals count correctly',()=>{
  let s=c.newChallenge(start)
  for(let i=0;i<90;i++)s=c.markPractice(s,c.addDays(start,i))
  for(let i=1;i<=13;i++){const id='week-'+i;s.results[id]=c.gradeAssessment(id,[0,1,2],start)}
  const stats=c.journeyStats(s,c.addDays(start,90))
  assert.equal(stats.days,90);assert.equal(stats.goals,13);assert.equal(stats.checkpoints,13)
  assert.equal(stats.weeks[12].days,6)
})
test('diagnostic is required, future weeks stay locked, final unlocks on day 90',()=>{
  const s=c.newChallenge(start)
  assert.equal(c.assessmentOpen(s,'baseline',start),true)
  assert.equal(c.assessmentOpen(s,'week-1',start),false)
  s.results.baseline=c.gradeAssessment('baseline',[0,0,0,0,0,0],start)
  assert.equal(c.assessmentOpen(s,'baseline',start),false)
  assert.equal(c.assessmentOpen(s,'week-1',start),true)
  assert.equal(c.assessmentOpen(s,'week-2',start),false)
  assert.equal(c.assessmentOpen(s,'week-2',c.addDays(start,7)),true)
  assert.equal(c.assessmentOpen(s,'final',c.addDays(start,88)),false)
  assert.equal(c.assessmentOpen(s,'final',c.addDays(start,89)),true)
  assert.equal(c.assessmentOpen(s,'week-14',c.addDays(start,90)),false)
  assert.equal(c.assessmentOpen(s,'__proto__',start),false)
})
test('grade is calculated from valid options; every checkpoint has distinct valid answers',()=>{
  for(const id of ['baseline','final',...Array.from({length:13},(_,i)=>'week-'+(i+1))]){
    const qs=c.assessmentQuestions(id)
    assert.equal(qs.length,id.startsWith('week')?3:6)
    for(const q of qs){assert.equal(q.options.length,3);assert.equal(new Set(q.options).size,3);assert.ok(q.options[q.correct]);assert.ok(q.explanation)}
    assert.equal(c.gradeAssessment(id,qs.map(q=>q.correct),start).correct,qs.length)
    assert.equal(c.gradeAssessment(id,qs.map(()=>-1),start),null)
    assert.equal(c.gradeAssessment(id,[],start),null)
    assert.equal(c.gradeAssessment(id,qs.map(()=>1.5),start),null)
  }
})
test('a checkpoint alone does not complete weekly goal',()=>{
  let s=c.newChallenge(start);s.results['week-1']=c.gradeAssessment('week-1',[0,1,2],start)
  for(let i=0;i<4;i++)s=c.markPractice(s,c.addDays(start,i))
  assert.equal(c.journeyStats(s,c.addDays(start,4)).goals,0)
  s=c.markPractice(s,c.addDays(start,4))
  assert.equal(c.journeyStats(s,c.addDays(start,4)).goals,1)
})
