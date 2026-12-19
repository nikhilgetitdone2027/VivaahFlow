import { eligible } from './types.ts'
import { validate } from './validator.ts'
import { disruption, distance, scorePlan } from './scoring.ts'
import type { Assignment, Guest, Model, Plan, Rule, Table, Violation } from './types.ts'

const algorithm='Component placement, bounded ejection and seeded annealing'
interface Component { id:string; guests:Guest[]; options:Table[]; locked:boolean; rivals:Set<string> }

export function evaluate(model: Model, assignments: Assignment[], locks: Assignment[]): Plan {
  const validation=validate(model,assignments,locks)
  return { assignments, status:validation.valid?'valid':validation.violations.length?'infeasible':'partial',
    violations:validation.violations, unassigned:validation.unassigned, warnings:[],
    score:scorePlan(model,assignments.filter(a=>a && typeof a.guestId==='string' && typeof a.tableId==='string')),
    meta:{seed:0,iterations:0,runtimeMs:0,algorithm:'Independent validation'} }
}

export function solve(model: Model, previous: Assignment[] = [], locks: Assignment[] = [], seed = 42, budget = 120): Plan {
  const started=performance.now()
  let randomState=seed>>>0
  function random() {
    randomState=(Math.imul(randomState,1664525)+1013904223)>>>0
    return randomState/4294967296
  }
  const active=eligible(model)
  const lookup=new Map(active.map(g=>[g.id,g]))
  const tables=model.tables.filter(t=>t.available)
  const tableById=new Map(model.tables.map(t=>[t.id,t]))
  const prior=new Map(previous.map(a=>[a.guestId,a]))
  const lockById=new Map(locks.map(a=>[a.guestId,a]))
  const rules=model.rules.filter(r=>r.active && r.mode==='hard')
  const hardByGuest=new Map<string,Rule[]>()
  const diagnostics: Violation[]=[]
  let iterations=0
  function finish(assignments: Assignment[], failed: boolean, warnings: string[] = []) {
    const result=evaluate(model,assignments,locks)
    if (failed) result.status='infeasible'
    return {...result,violations:[...diagnostics,...result.violations],warnings,
      meta:{seed,iterations,runtimeMs:Math.round((performance.now()-started)*10)/10,algorithm}}
  }

  const parents=new Map(active.map(g=>[g.id,g.id]))
  function root(id: string) {
    let current=id
    while (parents.get(current)!==current) current=parents.get(current)!
    return current
  }
  for (const rule of rules) {
    if (rule.guests.some(id=>!model.guests.some(g=>g.id===id)) || (rule.type==='table'&&!tableById.has(rule.target))) {
      diagnostics.push({code:'rule',message:rule.label+' references a missing record.',guests:rule.guests})
    }
    const ids=rule.guests.filter(id=>lookup.has(id))
    for (const id of ids) {
      const list=hardByGuest.get(id)??[]
      list.push(rule)
      hardByGuest.set(id,list)
    }
    if (rule.type==='together' && ids.length) {
      for (const id of ids.slice(1)) parents.set(root(id),root(ids[0]))
    }
  }
  const components=new Map<string,Component>()
  for (const g of active) {
    const id=root(g.id)
    if (!components.has(id)) components.set(id,{id,guests:[],options:[],locked:false,rivals:new Set()})
    components.get(id)!.guests.push(g)
  }

  for (const rule of rules.filter(r=>r.type==='apart')) {
    const ids=rule.guests.filter(id=>lookup.has(id)).map(root)
    if (new Set(ids).size!==ids.length) diagnostics.push({code:'contradiction',message:rule.label+' conflicts with mandatory together rules.',guests:rule.guests})
    for (const a of ids) for (const b of ids) if (a!==b) components.get(a)!.rivals.add(b)
  }
  for (const lock of locks) {
    if (!lookup.has(lock.guestId)) diagnostics.push({code:'lock',message:'Unlock the absent or ineligible guest before solving.',guests:[lock.guestId]})
    const table=tableById.get(lock.tableId)
    if (!table?.available||lock.seat<1||lock.seat>table.capacity)
      diagnostics.push({code:'lock',message:'A locked seat is unavailable. Unlock it explicitly before solving.',guests:[lock.guestId]})
  }
  for (const component of components.values()) {
    component.locked=component.guests.some(g=>lockById.has(g.id))
    component.options=tables.filter(table=>table.capacity>=component.guests.length && component.guests.every(g=>{
      const lock=lockById.get(g.id)
      return (!lock || lock.tableId===table.id) && (!g.accessible||table.accessible) &&
        (hardByGuest.get(g.id)??[]).every(r=> r.type==='table'?r.target===table.id :
          r.type==='zone'?r.target===table.zone : r.type==='avoidZone'?r.target!==table.zone : true)
    }))
    if (!component.options.length) diagnostics.push({code:'no_table',
      message:component.guests.map(g=>g.name).join(', ')+' have no compatible available table. Review mandatory location rules, accessibility, capacity and locks.',
      guests:component.guests.map(g=>g.id)})
  }
  if (diagnostics.length) return finish([],true)

  const priorCount=(c: Component)=>c.guests.filter(g=>prior.has(g.id)).length
  const order=[...components.values()].sort((a,b)=>Number(b.locked)-Number(a.locked)||
    Number(priorCount(b)>0)-Number(priorCount(a)>0)||
    a.options.length-b.options.length||b.rivals.size-a.rivals.size||b.guests.length-a.guests.length||a.id.localeCompare(b.id,'en'))
  const softZones=new Map<string,Rule[]>()
  for (const r of model.rules.filter(r=>r.active&&r.mode==='soft'&&['zone','table','avoidZone'].includes(r.type))) {
    for (const id of r.guests) softZones.set(id,[...softZones.get(id)??[],r])
  }
  function materialize(locations: Map<string,string>) {
    const seats=new Map<string,Set<number>>()
    const assignments=new Map<string,Assignment>()
    function set(id: string, tableId: string, seat: number) {
      if (!seats.has(tableId)) seats.set(tableId,new Set())
      if (seats.get(tableId)!.has(seat)) return
      seats.get(tableId)!.add(seat)
      assignments.set(id,{guestId:id,tableId,seat})
    }
    for (const lock of locks) if (locations.get(root(lock.guestId))===lock.tableId) set(lock.guestId,lock.tableId,lock.seat)
    for (const g of active) {
      const old=prior.get(g.id), tableId=locations.get(root(g.id))
      if (!assignments.has(g.id)&&old&&tableId===old.tableId&&old.seat>0&&old.seat<=tableById.get(tableId)!.capacity)
        set(g.id,tableId,old.seat)
    }
    for (const g of active) {
      const tableId=locations.get(root(g.id))
      if (!tableId||assignments.has(g.id)) continue
      let seat=1
      while (seats.get(tableId)?.has(seat)) seat++
      set(g.id,tableId,seat)
    }
    return [...assignments.values()].sort((a,b)=>a.guestId.localeCompare(b.guestId,'en'))
  }

  let best=new Map<string,string>()
  for (let attempt=0;attempt<6 && best.size<order.length;attempt++) {
    const placed=new Map<string,string>()
    const occupants=new Map(tables.map(t=>[t.id,new Set<Component>()]))
    const used=new Map(tables.map(t=>[t.id,0]))
    const familyCounts=new Map(tables.map(t=>[t.id,new Map<string,number>()]))
    function place(c:Component, table:Table, direction: 1|-1) {
      if (direction===1) { placed.set(c.id,table.id); occupants.get(table.id)!.add(c) }
      else { placed.delete(c.id); occupants.get(table.id)!.delete(c) }
      used.set(table.id,used.get(table.id)!+direction*c.guests.length)
      for (const g of c.guests) if (g.groupId) {
        const counts=familyCounts.get(table.id)!
        counts.set(g.groupId,(counts.get(g.groupId)??0)+direction)
      }
    }
    function fits(c: Component,t: Table) {
      return used.get(t.id)!+c.guests.length<=t.capacity && ![...c.rivals].some(id=>placed.get(id)===t.id)
    }
    function rank(c: Component,t: Table) {
      let value=used.get(t.id)!*0.15
      for (const g of c.guests) {
        const old=prior.get(g.id)
        if (old) value+=old.tableId===t.id?10000:-distance(tableById.get(old.tableId),t)*10
        value+=(familyCounts.get(t.id)!.get(g.groupId)??0)*2
        for (const rule of softZones.get(g.id)??[]) {
          if (rule.type==='table'?rule.target===t.id:rule.type==='zone'?rule.target===t.zone:rule.target!==t.zone) value+=rule.weight*0.4
        }
      }
      return value+(attempt?random()*5:0)
    }
    function choices(c: Component, except?: string) {
      return c.options.filter(t=>t.id!==except).map(t=>({t,n:rank(c,t)})).sort((a,b)=>b.n-a.n).map(row=>row.t)
    }
    for (const c of order) {
      const options=choices(c)
      const target=options.find(t=>fits(c,t))
      if (target) { place(c,target,1); continue }
      for (const t of options) {
        const candidates=[...occupants.get(t.id)!].filter(other=>!other.locked)
          .sort((a,b)=>Number(c.rivals.has(b.id))-Number(c.rivals.has(a.id))||a.guests.length-b.guests.length)
        const ejected: Component[]=[]
        for (const candidate of candidates.slice(0,8)) {
          if (fits(c,t)) break
          place(candidate,t,-1)
          ejected.push(candidate)
        }
        if (fits(c,t)) {
          place(c,t,1)
          const relocated: [Component,Table][]=[]
          for (const candidate of ejected) {
            const next=choices(candidate,t.id).find(option=>fits(candidate,option))
            if (!next) break
            place(candidate,next,1)
            relocated.push([candidate,next])
          }
          if (relocated.length===ejected.length) break
          for (const [candidate,next] of relocated) place(candidate,next,-1)
          place(c,t,-1)
        }
        for (const candidate of ejected) place(candidate,t,1)
      }
    }
    if (placed.size===order.length || materialize(placed).length>materialize(best).length) best=placed
  }

  // Exhaust small problem instances to distinguish proven infeasibility from a missed heuristic placement.
  let exhausted=false
  if (best.size<order.length && order.length<=20) {
    const placed=new Map<string,string>()
    const used=new Map<string,number>()
    let nodes=0
    function search(index:number): boolean {
      if (index===order.length) return true
      if (++nodes>12000) return false
      const component=order[index]
      for (const table of component.options) {
        const occupied=used.get(table.id)??0
        if (occupied+component.guests.length>table.capacity || [...component.rivals].some(id=>placed.get(id)===table.id)) continue
        placed.set(component.id,table.id)
        used.set(table.id,occupied+component.guests.length)
        if (search(index+1)) return true
        placed.delete(component.id)
        used.set(table.id,occupied)
        if (nodes>12000) return false
      }
      return false
    }
    if (search(0)) best=placed
    else exhausted=nodes<=12000
  }

  let assignments=materialize(best)
  if (best.size<order.length) {
    const capacity=tables.reduce((sum,t)=>sum+t.capacity,0)
    const proven=capacity<active.length||exhausted
    if (capacity<active.length) diagnostics.push({code:'insufficient_capacity',message:active.length+' eligible guests need '+(active.length-capacity)+' more available seats.'})
    else if (exhausted) diagnostics.push({code:'no_feasible_layout',message:'No placement satisfies the current combination of table capacity, locks and mandatory rules.'})
    return finish(assignments,proven,[proven?'Add capacity or update RSVP eligibility.':
      'The bounded search did not seat everyone. Review unassigned guests, available seats, tight rules and locks.'])
  }
  const movable=order.filter(c=>!c.locked)
  const preferenceBound=scorePlan(model,[]).possible+1
  function quality(candidate: Assignment[]) {
    const score=scorePlan(model,candidate).earned
    if (!previous.length) return score
    const diff=disruption(model,previous,candidate)
    const distanceBound=active.length*100+1
    return score-preferenceBound*(diff.moved.length*distanceBound+diff.distance)
  }
  let currentQuality=quality(assignments), bestQuality=currentQuality
  let working=new Map(best)
  for (let i=0;i<budget&&movable.length>0;i++) {
    iterations++
    const a=movable[Math.floor(random()*movable.length)]
    const b=movable[Math.floor(random()*movable.length)]
    const oldA=working.get(a.id)!, oldB=working.get(b.id)!
    const swap=random()<0.75 && a.id!==b.id
    const next=swap?oldB:a.options[Math.floor(random()*a.options.length)].id
    if (next===oldA || !a.options.some(t=>t.id===next) || swap&&!b.options.some(t=>t.id===oldA)) continue
    const trial=new Map(working)
    trial.set(a.id,next)
    if (swap) trial.set(b.id,oldA)
    const candidate=materialize(trial)
    if (!validate(model,candidate,locks).valid) continue
    const proposedQuality=quality(candidate)
    if (proposedQuality>=currentQuality || random()<Math.exp((proposedQuality-currentQuality)/(0.1+2*(1-i/budget)))) {
      working=trial
      currentQuality=proposedQuality
      if (proposedQuality>bestQuality) { bestQuality=proposedQuality; assignments=candidate }
    }
  }
  return finish(assignments,false)
}
