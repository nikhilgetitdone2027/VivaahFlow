import test from 'node:test'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { application } from './http.ts'
import type { State, Plan } from '../domain/types.ts'
import type { disruption } from '../domain/scoring.ts'

async function open(db:string,password?:string,seedDemo=true) {
  const server=application({db,password,seedDemo})
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+(server.address() as AddressInfo).port
  return {origin,close:()=>new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()))}
}
type Envelope<T>={data:T;error?:{message:string;details:unknown}}
const guest={name:'Test Guest',rsvp:'pending',category:'Adult',accessible:false,groupId:''}
test('live HTTP workflow, persistent SQLite reopen, privacy, versions and safeguarded mutations', async()=>{
  const temp=mkdtempSync(join(tmpdir(),'shaadi-check-'))
  const db=join(temp,'check.sqlite')
  let host=await open(db)
  async function request<T>(path:string,body?:object,method=body?'POST':'GET',code=200) {
    const response=await fetch(host.origin+'/api'+path,{method,
      headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined})
    const result=await response.json() as Envelope<T>
    assert.equal(response.status,code,JSON.stringify(result.error))
    return result
  }
  try {
    let state=(await request<State>('/state')).data
    assert.equal(state.guests.length,400)
    assert.equal(state.current,null)
    state=(await request<State>('/records/groups',{revision:0,record:{name:'Test group',kind:'Friends'}})).data
    const groupId=state.groups.at(-1)!.id
    state=(await request<State>('/records/guests',{revision:state.revision,record:{...guest,groupId}})).data
    const added=state.guests.at(-1)!
    state=(await request<State>('/records/guests/'+added.id,{revision:state.revision,record:{...guest,groupId,name:'Edited Guest'}},'PUT')).data
    assert.equal(state.guests.at(-1)?.name,'Edited Guest')
    state=(await request<State>('/records/guests/'+added.id,{revision:state.revision},'DELETE')).data
    assert.equal(state.guests.at(-1)?.archived,true)
    const header='name,rsvp,category,group,contact,dietary,accessible\n'
    await request('/import',{revision:state.revision,csv:header+'Invalid,unknown,Adult,,,,false'},'POST',400)
    assert.equal((await request<State>('/state')).data.revision,state.revision)
    state=(await request<{count:number;state:State}>('/import',{revision:state.revision,
      csv:header+'"Rao, Test",pending,Adult,"Test group",,Vegetarian,false'})).data.state
    assert.equal(state.guests.at(-1)?.name,'Rao, Test')
    const graph=(await request<{links:{note:string}[]}>('/graph/g5')).data
    assert.ok(graph.links.some(r=>r.note.includes('organizer-only')))
    state=(await request<State>('/records/relationships',{revision:state.revision,record:{
      from:'g10',to:'g12',type:'Friend',directed:false,weight:3,note:'Confidential'
    }})).data
    state=(await request<State>('/records/rules',{revision:state.revision,record:{
      type:'near',mode:'soft',guests:['g9','g10'],target:'',active:true,weight:3,label:'Test companions'
    }})).data
    const generated=(await request<{state:State;plan:Plan}>('/generate',{revision:state.revision,seed:42})).data
    state=generated.state
    assert.equal(generated.plan.status,'valid')
    assert.equal(generated.plan.assignments.length,392)
    const first=state.current!.id
    assert.equal((await request<Plan>('/validate',{})).data.status,'valid')
    assert.equal((await request<Plan>('/validate',{assignments:[null,{}]})).data.status,'infeasible')
    const g5=generated.plan.assignments.find(a=>a.guestId==='g5')!
    const blocked=await request('/manual',{revision:state.revision,action:'move',guestId:'g6',tableId:g5.tableId,seat:g5.seat},'POST',409)
    assert.ok(JSON.stringify(blocked.error?.details).includes('different tables'))
    assert.equal((await request<State>('/state')).data.current?.id,first)
    state=(await request<State>('/manual',{revision:state.revision,action:'lock',guestId:'g5'})).data
    const previewType={type:'close',tableId:g5.tableId,revision:state.revision}
    const blockedClose=(await request<{plan:Plan;token?:string}>('/simulate',previewType)).data
    assert.equal(blockedClose.plan.status,'infeasible')
    assert.equal(blockedClose.token,undefined)
    assert.equal((await request<State>('/state')).data.current?.id,state.current?.id)
    const before=state.current!.id
    const preview=(await request<{plan:Plan;impact:ReturnType<typeof disruption>;token:string}>('/simulate',
      {type:'cancel',guestId:'g6',revision:state.revision})).data
    assert.equal(preview.plan.status,'valid')
    assert.equal(preview.impact.moved.length,0)
    assert.deepEqual(preview.impact.removed,['g6'])
    state=(await request<State>('/accept',{token:preview.token})).data
    assert.equal(state.guests.find(g=>g.id==='g6')?.rsvp,'declined')
    assert.equal(state.current?.plan.assignments.length,391)
    await request('/accept',{token:preview.token},'POST',409)
    await request('/restore',{id:first,revision:state.revision},'POST',409)
    const compare=(await request<ReturnType<typeof disruption>>('/compare/'+before+'/'+state.current!.id)).data
    assert.deepEqual(compare.removed,['g6'])
    const code=state.guests.find(g=>g.id==='g5')!.token
    const lookup=(await request<Record<string,unknown>>('/lookup',{token:code})).data
    assert.deepEqual(Object.keys(lookup).sort(),['directions','name','seat','table'])
    await request('/lookup',{token:'Rajesh Sharma'},'POST',404)
    const report=await (await fetch(host.origin+'/api/report/tables')).text()
    assert.equal(report.split('\r\n').length,393)
    assert.doesNotMatch(report,/organizer-only|Confidential/)
    const proposal=(await request<{token:string}>('/assistant',{message:'Generate a new plan'})).data
    assert.equal((await request<State>('/state')).data.revision,state.revision)
    const confirmed=(await request<{plan:Plan;state:State}>('/confirm',{token:proposal.token})).data
    assert.equal(confirmed.plan.status,'valid')
    state=confirmed.state
    const saved=(await request<State>('/version',{revision:state.revision,name:'Verified reception'})).data
    const restored=(await request<State>('/restore',{id:state.current!.id,revision:saved.revision})).data
    assert.notEqual(restored.current!.id,state.current!.id)
    await host.close()
    host=await open(db,'test-password')
    assert.equal((await fetch(host.origin+'/api/state')).status,401)
    const auth=await fetch(host.origin+'/api/state',{headers:{authorization:'Basic '+Buffer.from('organizer:test-password').toString('base64')}})
    const reopened=(await auth.json() as Envelope<State>).data
    assert.equal(reopened.current?.id,restored.current?.id)
    assert.deepEqual((await request('/lookup',{token:code})).data,lookup)
    assert.equal((await fetch(host.origin+'/api/lookup',{method:'POST',headers:{origin:'https://example.test','Content-Type':'application/json'},body:'{}'})).status,403)
  } finally {
    await host.close()
    rmSync(temp,{recursive:true})
  }
})

test('manual drafts remain inactive until every guest has been assigned a valid seat',async()=>{
  const host=await open(':memory:',undefined,false)
  async function json<T>(path:string,body?:object,status=200) {
    const response=await fetch(host.origin+'/api'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined)
    const result=await response.json() as Envelope<T>
    assert.equal(response.status,status,JSON.stringify(result.error))
    return result.data
  }
  try {
    let state=await json<State>('/state')
    for (const name of ['Test 1','Test 2'])
      state=await json<State>('/records/guests',{revision:state.revision,record:{...guest,name,rsvp:'confirmed'}})
    state=await json<State>('/records/tables',{revision:state.revision,
      record:{name:'Test table',capacity:2,available:true,accessible:true,zone:'Stage',x:0,y:0}})
    const common={action:'move',revision:state.revision,tableId:state.tables[0].id}
    const first=await json<{plan:Plan;state:State}>('/manual',{...common,guestId:state.guests[0].id,seat:1,draft:[]})
    assert.equal(first.plan.status,'partial')
    assert.equal((await json<State>('/state')).current,null)
    await json('/manual',{...common,guestId:state.guests[1].id,seat:1,draft:first.plan.assignments},409)
    const final=await json<{plan:Plan;state:State}>('/manual',
      {...common,guestId:state.guests[1].id,seat:2,draft:first.plan.assignments})
    assert.equal(final.plan.status,'valid')
    assert.deepEqual((await json<State>('/state')).current?.plan.assignments,final.plan.assignments)
  } finally {await host.close()}
})
