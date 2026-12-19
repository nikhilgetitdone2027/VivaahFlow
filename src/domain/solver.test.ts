import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../server/seed.ts'
import { solve } from './solver.ts'
import { validate } from './validator.ts'
import { disruption } from './scoring.ts'

test('400 guests, 40 tables, all guests eligible; reproducible validated plan with real scoring', t=>{
  const model=demo()
  for (const g of model.guests) g.rsvp='confirmed'
  const result=solve(model)
  t.diagnostic('400 guest solve: '+result.meta.runtimeMs+' ms')
  assert.equal(result.status,'valid', JSON.stringify(result.violations))
  assert.equal(result.assignments.length,400)
  assert.equal(validate(model,result.assignments).valid,true)
  assert.ok(result.score.earned>0)
  assert.deepEqual(solve(model).assignments,result.assignments)
})
test('capacity, absent guests, unknown IDs, duplicate guest/seat, inaccessible table, locks and unassigned accounting', ()=>{
  const model=demo()
  model.tables[0].available=false
  const assignments=[{guestId:'g5',tableId:'t1',seat:11},{guestId:'g5',tableId:'t2',seat:1},
    {guestId:'g400',tableId:'t2',seat:1},{guestId:'unknown',tableId:'bad',seat:2}]
  const violations=validate(model,assignments,[{guestId:'g5',tableId:'t1',seat:1}])
  for(const code of ['unavailable','capacity','duplicate_guest','duplicate_seat','ineligible','unknown_guest','unknown_table','accessibility','lock'])
    assert.ok(violations.violations.some(v=>v.code===code),code)
  assert.ok(violations.unassigned.includes('g1'))
})
test('contradictory hard rules and insufficient seats are explicit', ()=>{
  const model=demo()
  const reference=solve(model)
  const low=structuredClone(model)
  low.tables[1].available=false
  const failed=solve(low,reference.assignments)
  assert.equal(failed.status,'infeasible')
  assert.ok(failed.violations.some(v=>v.code==='insufficient_capacity'))
  assert.ok(failed.unassigned.length)
  model.rules.push({...model.rules[0],id:'bad',type:'together'})
  assert.ok(solve(model).violations.some(v=>v.code==='contradiction'))
})
test('cancellation preserves remaining seats, a late arrival uses slack, and locked closure fails', ()=>{
  const model=demo()
  const before=solve(model)
  assert.equal(before.status,'valid')
  const lock=before.assignments.find(a=>a.guestId==='g5')!
  model.guests.find(g=>g.id==='g100')!.rsvp='declined'
  const after=solve(model,before.assignments,[lock])
  assert.equal(after.status,'valid')
  assert.equal(disruption(model,before.assignments,after.assignments).moved.length,0)
  model.guests.find(g=>g.id==='g400')!.rsvp='confirmed'
  const arrival=solve(model,after.assignments,[lock])
  assert.equal(arrival.status,'valid')
  assert.equal(disruption(model,after.assignments,arrival.assignments).moved.length,0)
  model.tables.find(t=>t.id===lock.tableId)!.available=false
  assert.equal(solve(model,arrival.assignments,[lock]).status,'infeasible')
})

test('a feasible closure evacuates occupied seats and preserves an unaffected lock', ()=>{
  const model=demo()
  for (const id of ['g380','g379','g378','g377','g376'])
    model.guests.find(g=>g.id===id)!.rsvp='declined'
  const before=solve(model)
  assert.equal(before.status,'valid')
  const closed=before.assignments.find(a=>a.guestId==='g5')!.tableId
  const lock=before.assignments.find(a=>a.tableId!==closed)!
  model.tables.find(t=>t.id===closed)!.available=false
  const after=solve(model,before.assignments,[lock])
  assert.equal(after.status,'valid',JSON.stringify(after.violations))
  assert.ok(disruption(model,before.assignments,after.assignments).tableMoves>0)
  assert.deepEqual(after.assignments.find(a=>a.guestId===lock.guestId),lock)
  assert.ok(after.assignments.every(a=>a.tableId!==closed))
})

test('small exhausted search proves impossible packing and large bounded search reports partial', ()=>{
  const model=demo()
  model.guests=model.guests.slice(0,21)
  model.groups=[]
  model.relationships=[]
  model.tables=model.tables.slice(0,3)
  const target=model.tables[0]
  model.rules=[{id:'fixed',label:'Both guests require one specific table',type:'table',mode:'hard',
    guests:['g1','g2'],target:target.id,active:true,source:'manual',weight:1}]
  target.capacity=1
  const result=solve(model)
  assert.equal(result.status,'partial')
  assert.ok(result.unassigned.length>0)
  model.guests=model.guests.slice(0,2)
  const impossible=solve(model)
  assert.equal(impossible.status,'infeasible')
  assert.ok(impossible.violations.some(v=>v.code==='no_feasible_layout'))
})
