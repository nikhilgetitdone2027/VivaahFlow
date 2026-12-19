import { randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import type { Assignment, Model, Plan, State } from '../domain/types.ts'
import { disruption } from '../domain/scoring.ts'
import { evaluate } from '../domain/solver.ts'
import { bool, choice, find, importGuests, integer, kinds, record, RequestError, requireValue, string } from './input.ts'
import { manual, scenario, validated } from './planning.ts'
import { interpret } from './assistant.ts'
import type { Intent } from './assistant.ts'
import type { openStore } from './store.ts'

function optimize(model: Model, previous: Assignment[], locks: Assignment[], seed: number): Promise<Plan> {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./solver-worker.ts',import.meta.url),{workerData:{model,previous,locks,seed}})
    const timeout=setTimeout(()=>{
      void worker.terminate()
      reject(new RequestError('The optimizer exceeded 10 seconds. Try simplifying seating rules.',503))
    },10000)
    worker.once('message',(result:Plan)=>{clearTimeout(timeout);resolve(result)})
    worker.once('error',error=>{clearTimeout(timeout);reject(error)})
    worker.once('exit',()=>{clearTimeout(timeout);reject(new Error('Optimizer stopped before returning a plan.'))})
  })
}

function tokenCache<T>() {
  const items=new Map<string,{value:T;expires:number}>()
  return {
    issue(value: T) {
      while (items.size>=30) items.delete(items.keys().next().value!)
      const token=randomUUID()
      items.set(token,{value,expires:Date.now()+10*60*1000})
      return token
    },
    take(token: string) {
      const item=items.get(token)
      items.delete(token)
      requireValue(item && Date.now()<item.expires,'This proposal expired or was already used. Generate a fresh preview.',409)
      return item.value
    }
  }
}

export function createService(store: ReturnType<typeof openStore>) {
  const previews=tokenCache<{revision:number; model:Model; plan:Plan; label:string}>()
  const proposals=tokenCache<{revision:number;intent:Intent}>()
  let busy=false
  async function run(model:Model, former:State,seed:number) {
    requireValue(!busy,'A seating calculation is already running. Try again shortly.',409)
    busy=true
    try {
      return await optimize(model,former.current?.plan.assignments??[],former.locks,seed)
    } finally { busy=false }
  }
  function checkRevision(state:State,input:Record<string,unknown>) {
    requireValue(input.revision===state.revision,'The wedding changed. Refresh and try again.',409)
  }
  function commit(state:State,model:Model,reason:string,plan?:Plan,locks=state.locks,name?:string) {
    if (plan) validated(model,plan.assignments,locks)
    requireValue(store.commit(state.revision,model,locks,reason,plan,name),'The wedding changed. Refresh and try again.',409)
    return store.state()
  }
  function update(state:State,model:Model,reason:string) {
    const active=state.current?.plan
    let checked: Plan | undefined
    if (active) {
      try { checked=validated(model,active.assignments,state.locks) }
      catch (error) {
        if (error instanceof RequestError) throw new RequestError(error.message+' Preview the change in What-if, or adjust seating first.',409,error.details)
        throw error
      }
    }
    return commit(state,model,reason,checked)
  }
  function lookup(raw:unknown) {
    const token=string(raw,'Lookup code',true,64)
    const state=store.state()
    const guest=state.guests.find(g=>!g.archived && g.token===token)
    const seat=guest && state.current?.plan.assignments.find(a=>a.guestId===guest.id)
    const table=seat && state.tables.find(t=>t.id===seat.tableId)
    requireValue(guest && seat && table,'No active seat found for that code.',404)
    return { name:guest.name, table:table.name, seat:seat.seat, directions:'Follow the main aisle to the '+table.zone+' zone.' }
  }
  async function dispatch(method:string,parts:string[],input:Record<string,unknown>) {
    const [route,first,second]=parts
    if (route==='lookup'&&method==='POST') return lookup(input.token)
    const state=store.state()
    if (method==='GET') {
      if (route==='state') return state
      if (route==='compare') {
        const from=store.version(first),to=store.version(second)
        requireValue(from&&to,'Version not found.',404)
        return disruption(state,from.plan.assignments,to.plan.assignments)
      }
      if (route==='graph') {
        const guest=find(state.guests,first)
        return {guest,links:state.relationships.filter(r=>r.from===guest.id||r.to===guest.id).map(r=>({...r,
          person:find(state.guests,r.from===guest.id?r.to:r.from)}))}
      }
      if (route==='explain') {
        const guest=find(state.guests,first)
        const assignment=state.current?.plan.assignments.find(a=>a.guestId===guest.id)
        requireValue(assignment&&state.current,'This guest has no active assignment.',404)
        const table=find(state.tables,assignment.tableId)
        const scoped=state.rules.filter(r=>r.active&&r.mode==='hard'&&r.guests.includes(guest.id))
        const hard=[{label:'Eligible and assigned to one available seat',status:'Satisfied'},
          ...scoped.map(r=>({label:r.label,status:'Satisfied'}))]
        if (guest.accessible) hard.push({label:'The assigned table meets the accessibility requirement',status:'Satisfied'})
        if (state.locks.some(a=>a.guestId===guest.id)) hard.push({label:'Locked seat retained',status:'Satisfied'})
        return {guest:guest.name,assignment,table,hard,preferences:state.current.plan.score.items.filter(item=>item.guests.includes(guest.id))}
      }
    }
    if (route==='validate'&&method==='POST') {
      const assignments=input.assignments??state.current?.plan.assignments??[]
      requireValue(Array.isArray(assignments)&&assignments.length<=5000,'Expected at most 5,000 assignments.')
      return evaluate(state,assignments,state.locks)
    }
    if (route==='assistant'&&method==='POST') {
      const {message,intent}=interpret(state,input.message)
      return intent?{message,intent,token:proposals.issue({revision:state.revision,intent})}:{message}
    }
    if (route==='confirm'&&method==='POST') {
      const {revision,intent}=proposals.take(string(input.token,'Proposal token'))
      checkRevision(state,{revision})
      const model=structuredClone(state)
      if (intent.type==='rule') record(model,'rules',intent.rule,undefined,'assistant')
      const plan=await run(model,state,42)
      return {plan,state:plan.status==='valid'?commit(state,model,'Assistant · '+intent.type,plan):state}
    }
    if (route==='accept'&&method==='POST') {
      const preview=previews.take(string(input.token,'Preview token'))
      checkRevision(state,preview)
      return commit(state,preview.model,'What-if · '+preview.label,preview.plan)
    }
    if (route==='state'||!['wedding','records','import','generate','manual','simulate','version','restore'].includes(route))
      throw new RequestError('Endpoint not found.',404)
    checkRevision(state,input)
    if (route==='wedding'&&method==='PUT') {
      const name=string(input.name,'Wedding name')
      const date=string(input.date,'Date')
      requireValue(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&
        new Date(date).toISOString().slice(0,10)===date,'Enter a valid wedding date.')
      return update(state,{...state,wedding:{...state.wedding,name,date,includePending:bool(input.includePending,'Include pending')}},'Update wedding')
    }
    if (route==='records'&&['POST','PUT','DELETE'].includes(method)) {
      const model=structuredClone(state)
      const kind=choice(first,kinds,'Record kind')
      if (method==='DELETE') {
        requireValue(second,'Record ID is required.')
        const item=find(model[kind] as {id:string}[],second)
        if (kind==='guests') find(model.guests,item.id).archived=true
        else if (kind==='tables') find(model.tables,item.id).available=false
        else {
          if (kind==='groups') for (const g of model.guests) if (g.groupId===item.id) g.groupId=''
          const list=model[kind] as {id:string}[]
          list.splice(list.indexOf(item),1)
        }
      } else {
        requireValue(method==='POST'?!second:second,'Record path and method do not match.')
        record(model,kind,input.record,second)
      }
      return update(state,model,method+' '+kind)
    }
    if (route==='import'&&method==='POST') {
      const model=structuredClone(state)
      const count=importGuests(model,input.csv)
      return {count,state:update(state,model,'Import guests')}
    }
    if (route==='generate'&&method==='POST') {
      const seed=integer(input.seed??42,0,4294967295,'Seed')
      const plan=await run(state,state,seed)
      return {plan,state:plan.status==='valid'?commit(state,state,'Generated seating plan',plan):state}
    }
    if (route==='manual'&&method==='POST') {
      if (input.draft!==undefined) {
        requireValue(!state.current,'Manual drafts are available before the first active plan.',409)
        requireValue(Array.isArray(input.draft)&&input.draft.length<=5000,'Expected a draft assignment list.')
        const checked=evaluate(state,input.draft,state.locks)
        requireValue(!checked.violations.length,'The draft contains invalid assignments.',409)
        const {plan,locks}=manual(state,input,input.draft)
        return {plan,state:plan.status==='valid'?commit(state,state,'Manual seating plan',plan,locks):state}
      }
      const {plan,locks}=manual(state,input)
      return commit(state,state,'Manual · '+String(input.action),plan,locks)
    }
    if (route==='simulate'&&method==='POST') {
      requireValue(state.current,'Generate a baseline plan before previewing a change.',409)
      const {model,label}=scenario(state,input)
      const plan=await run(model,state,42)
      const impact=disruption(model,state.current.plan.assignments,plan.assignments)
      const impactDetails=impact.moved.map(move=>{
        const before=state.guests.find(guest=>guest.id===move.guestId)!
        const after=model.guests.find(guest=>guest.id===move.guestId)!
        const formerTable=model.tables.find(table=>table.id===move.from.tableId)!
        const hard=model.rules.filter(rule=>rule.active&&rule.mode==='hard'&&rule.guests.includes(move.guestId)&&
          !state.rules.some(old=>old.id===rule.id))
        const reason=!formerTable.available?'Previous table closed.':
          !formerTable.accessible&&after.accessible?'Previous table cannot meet the updated accessibility requirement.':
          hard.length?hard.map(rule=>rule.label).join('. '):
          before.groupId!==after.groupId?'Guest group changed.':
          'Seat changed during reseating under the current capacity and rules.'
        return {...move,reason}
      })
      const token=plan.status==='valid'?previews.issue({revision:state.revision,model,plan,label}):undefined
      return {plan,impact:{...impact,moved:impactDetails},label,token,names:Object.fromEntries(
        model.guests.filter(guest=>impact.added.includes(guest.id)).map(guest=>[guest.id,guest.name]))}
    }
    if (route==='version'&&method==='POST') {
      requireValue(state.current,'Generate a plan first.',409)
      return commit(state,state,'Saved version',state.current.plan,state.locks,string(input.name,'Version name'))
    }
    if (route==='restore'&&method==='POST') {
      const version=store.version(string(input.id,'Version ID'))
      requireValue(version,'Version not found.',404)
      const plan=validated(state,version.plan.assignments,state.locks)
      return commit(state,state,'Restore · '+version.name,plan,state.locks)
    }
    throw new RequestError('Endpoint not found.',404)
  }
  return {dispatch,state:store.state}
}
