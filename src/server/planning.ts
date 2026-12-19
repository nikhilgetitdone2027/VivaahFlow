import { eligible } from '../domain/types.ts'
import type { Assignment, Model, State } from '../domain/types.ts'
import { evaluate } from '../domain/solver.ts'
import { bool, choice, find, ids, integer, record, requireValue, string, RequestError } from './input.ts'

export function validated(model: Model, assignments: Assignment[], locks: Assignment[]) {
  const plan=evaluate(model,assignments,locks)
  if (plan.status!=='valid') throw new RequestError(
    plan.violations[0]?.message ?? plan.unassigned.length+' eligible guests still need seats.',
    409,{violations:plan.violations,unassigned:plan.unassigned})
  return plan
}

export function manual(state: State, input: Record<string,unknown>, draft?: Assignment[]) {
  requireValue(state.current||draft,'Generate a plan or start a manual draft first.',409)
  let assignments=structuredClone(draft??state.current!.plan.assignments)
  let locks=structuredClone(state.locks)
  const action=choice(input.action,['move','swap','group','lock','unlock'],'Action')
  const guestId=input.guestId
  if (action==='group') {
    const group=find(state.groups,input.groupId)
    const target=find(state.tables,input.tableId)
    const members=eligible(state).filter(g=>g.groupId===group.id).map(g=>g.id)
    requireValue(members.length,'This group has no eligible guests.')
    const memberSet=new Set(members)
    assignments=assignments.filter(a=>!memberSet.has(a.guestId)||a.tableId===target.id)
    const retained=new Set(assignments.map(a=>a.guestId))
    const used=new Set(assignments.filter(a=>a.tableId===target.id).map(a=>a.seat))
    for (const id of members) {
      if (retained.has(id)) continue
      let seat=1
      while (used.has(seat)) seat++
      requireValue(seat<=target.capacity,'There are too few free seats for the group at '+target.name+'.',409)
      used.add(seat)
      assignments.push({guestId:id,tableId:target.id,seat})
    }
  } else {
    const guest=find(state.guests,guestId)
    const current=assignments.find(a=>a.guestId===guest.id)
    if (action==='lock' || action==='unlock') {
      requireValue(!draft,'Finish the draft before changing locks.',409)
      requireValue(current,'Select a seated guest.')
      locks=locks.filter(a=>a.guestId!==guest.id)
      if (action==='lock') locks.push(current)
    } else if (action==='swap') {
      const other=find(state.guests,input.withGuestId)
      const target=assignments.find(a=>a.guestId===other.id)
      requireValue(current && target && other.id!==guest.id,'Select two distinct seated guests.')
      assignments=assignments.map(a=>a.guestId===guest.id?{...target,guestId:guest.id}:
        a.guestId===other.id?{...current,guestId:other.id}:a)
    } else {
      const table=find(state.tables,input.tableId)
      const seat=integer(input.seat,1,table.capacity,'Seat')
      assignments=[...assignments.filter(a=>a.guestId!==guest.id),{guestId:guest.id,tableId:table.id,seat}]
    }
  }
  if (draft) {
    const plan=evaluate(state,assignments,locks)
    if (plan.violations.length) validated(state,assignments,locks)
    return {plan,locks}
  }
  return {plan:validated(state,assignments,locks),locks}
}

export function scenario(state: State, input: Record<string, unknown>) {
  const model=structuredClone(state)
  const type=choice(input.type,['cancel','archive','arrival','close','conflict','access','family','familyTogether','zone','add','eligibility'],'Scenario')
  let label: string
  if (type==='eligibility') {
    model.wedding.includePending=bool(input.includePending,'Include pending')
    label=model.wedding.includePending?'Include pending RSVPs':'Exclude pending RSVPs'
  } else if (type==='close') {
    const table=find(model.tables,input.tableId)
    table.available=false
    label='Close '+table.name
  } else if (type==='conflict') {
    const people=ids(input.guests,model.guests.filter(g=>!g.archived),'Guests',2)
    label='Separate '+people.map(id=>find(model.guests,id).name).join(' and ')
    record(model,'rules',{type:'apart',mode:'hard',guests:people,target:'',weight:10,active:true,label},undefined,'scenario')
  } else if (type==='familyTogether') {
    const group=find(model.groups,input.groupId)
    label='Seat '+group.name+' together'
    record(model,'rules',{type:'together',mode:'hard',guests:eligible(model).filter(g=>g.groupId===group.id).map(g=>g.id),
      target:'',weight:10,active:true,label},undefined,'scenario')
  } else if (type==='add') {
    const names=string(input.names,'Guest names',true,4000).split('\n').map(n=>n.trim()).filter(Boolean)
    requireValue(names.length>0&&names.length<=40,'Enter one to 40 names, one on each line.')
    for (const name of names) record(model,'guests',{name,rsvp:'confirmed',category:'Adult',accessible:false})
    label='Add '+names.length+' guest(s)'
  } else {
    const guest=find(model.guests,input.guestId)
    requireValue(!guest.archived,'Restore or select a non-archived guest.')
    if (type==='archive') {
      guest.archived=true
      label='Archive '+guest.name
    } else if (type==='cancel' || type==='arrival') {
      guest.rsvp=type==='cancel'?'declined':'confirmed'
      label=(type==='cancel'?'Cancellation: ':'Arrival: ')+guest.name
    } else if (type==='access') {
      guest.accessible=bool(input.accessible,'Accessibility')
      label='Update accessibility for '+guest.name
    } else if (type==='family') {
      const group=find(model.groups,input.groupId)
      guest.groupId=group.id
      label='Move '+guest.name+' to '+group.name
    } else {
      const target=string(input.target,'Zone')
      label=guest.name+' near '+target
      record(model,'rules',{type:'zone',mode:'soft',guests:[guest.id],target,weight:10,active:true,label},undefined,'scenario')
    }
    guest.updatedAt=new Date().toISOString()
  }
  return { model, label }
}
