import { eligible } from '../domain/types.ts'
import type { Rule, State } from '../domain/types.ts'
import { find, requireValue, string } from './input.ts'

export type Intent = { type:'generate' } | { type:'rule'; rule: Omit<Rule,'id'|'source'|'createdAt'|'updatedAt'> }

export function interpret(state: State, raw: unknown) {
  const text=string(raw,'Message',true,500)
  function named(name: string) {
    const matching=state.guests.filter(g=>!g.archived && (g.name.toLowerCase()===name.trim().toLowerCase()||g.id===name.trim()))
    requireValue(matching.length===1,'Use an exact guest name or ID for “'+name.trim()+'”.')
    return matching[0]
  }
  if (/\bunassigned\b/i.test(text)) {
    const assigned=new Set(state.current?.plan.assignments.map(a=>a.guestId))
    const people=eligible(state).filter(g=>!assigned.has(g.id))
    return {message:people.length?people.length+' unassigned: '+people.map(g=>g.name).join(', '):'Every eligible guest has a seat.'}
  }
  if (/\b(generate|optimi[sz]e|reseat)\b/i.test(text)) {
    return {message:'Generate a seating plan using the current rules, locks and prior seating. Confirm to run the optimizer.',
      intent:{type:'generate'} as Intent}
  }
  const command=text.match(/^(?:separate|keep apart)\s+(.+?)\s+(?:and|from)\s+(.+?)[.!]?$/i) ??
    text.match(/^(.+?)\s+and\s+(.+?)\s+should never sit together[.!]?$/i)
  const together=text.match(/^(?:seat|keep)\s+(.+?)\s+and\s+(.+?)\s+together[.!]?$/i)
  if (command||together) {
    const [,first,second]=(command??together)!
    const a=named(first),b=named(second)
    requireValue(a.id!==b.id,'Select two distinct guests.')
    const label='Seat '+a.name+' and '+b.name+(command?' apart':' together')
    return {message:'Proposed mandatory rule: '+label+'. Confirmation will attempt a validated reseat.',
      intent:{type:'rule',rule:{type:command?'apart':'together',mode:'hard',guests:[a.id,b.id],target:'',weight:10,active:true,label}} as Intent}
  }
  if (/^(keep|seat).*\b(elders|elderly|grandparents)\b.*\b(food|dining)\b/i.test(text)) {
    const guests=eligible(state).filter(g=>g.category==='Elderly').map(g=>g.id)
    requireValue(guests.length,'There are no eligible guests in the Elderly category.')
    const label='Prefer Dining tables for '+guests.length+' elderly guests'
    return {message:label+'. Confirm to apply and reseat.',
      intent:{type:'rule',rule:{type:'zone',mode:'soft',guests,target:'Dining',weight:8,active:true,label}} as Intent}
  }
  const why=text.match(/^why\s+(?:is|was)\s+(.+?)\s+(?:seated|placed)[?.]*$/i)
  if (why) {
    const guest=named(why[1])
    const seat=state.current?.plan.assignments.find(a=>a.guestId===guest.id)
    if (!seat) return {message:guest.name+' has no active seat.'}
    const table=find(state.tables,seat.tableId)
    const evidence=state.current?.plan.score.items.filter(item=>item.guests.includes(guest.id))??[]
    return {message:guest.name+' is at '+table.name+', seat '+seat.seat+'. '+evidence.map(item=>item.label+' ('+item.earned+'/'+item.possible+')').join('; ')}
  }
  return {message:'Try “separate Rajesh Sharma and Suresh Sharma”, “show unassigned guests”, “generate a new plan”, or “why is Meera Sharma seated?”.'}
}
