import { eligible } from './types.ts'
import type { Assignment, Model, ScoreItem } from './types.ts'

export const distance = (a?: { x:number; y:number }, b?: { x:number; y:number }) =>
  a && b ? Math.abs(a.x-b.x)+Math.abs(a.y-b.y) : 0

export function scorePlan(model: Model, assignments: Assignment[]) {
  const tables=new Map(model.tables.map(table=>[table.id,table]))
  const byGuest=new Map(assignments.map(a=>[a.guestId,a.tableId]))
  const guests=eligible(model)
  const ids=new Set(guests.map(g=>g.id))
  const items: ScoreItem[]=[]
  function append(id: string,label: string,guestIds: string[],ratio: number,weight: number,detail: string) {
    items.push({id,label,guests:guestIds,earned:Math.round(ratio*weight*100)/100,possible:weight,detail})
  }
  for (const rule of model.rules) {
    if (!rule.active || rule.mode!=='soft') continue
    const affected=rule.guests.filter(id=>ids.has(id))
    if (affected.length < (['apart','together','near'].includes(rule.type)?2:1)) continue
    const locations=affected.map(id=>byGuest.get(id))
    const occupied=locations.filter((id): id is string=>!!id)
    let ratio=0
    if (rule.type==='near') {
      const reference=tables.get(locations[0]??'')
      ratio=locations.slice(1).filter(id=>id&&reference&&distance(reference,tables.get(id))<=1).length/(locations.length-1)
    } else if (rule.type==='together') ratio=Number(occupied.length===locations.length && new Set(occupied).size===1)
    else if (rule.type==='apart') ratio=Number(occupied.length===locations.length && new Set(occupied).size===occupied.length)
    else ratio=occupied.filter(id=>rule.type==='table' ? id===rule.target :
      rule.type==='zone' ? tables.get(id)?.zone===rule.target : tables.get(id)?.zone!==rule.target).length/affected.length
    append(rule.id,rule.label,affected,ratio,rule.weight,ratio===1?'Satisfied':ratio>0?'Partly satisfied':'Unsatisfied')
  }
  for (const group of model.groups) {
    const memberIds=guests.filter(g=>g.groupId===group.id).map(g=>g.id)
    if (memberIds.length<2) continue
    const counts=new Map<string,number>()
    for (const id of memberIds) {
      const table=byGuest.get(id)
      if (table) counts.set(table,(counts.get(table)??0)+1)
    }
    const largest=Math.max(0,...counts.values())
    append(group.id,group.name+' group proximity',memberIds,(largest-Number(largest>0))/(memberIds.length-1),6,
      largest+' of '+memberIds.length+' at the largest shared table')
  }
  for (const rel of model.relationships) {
    if (!ids.has(rel.from)||!ids.has(rel.to) || rel.type==='Custom') continue
    const a=byGuest.get(rel.from), b=byGuest.get(rel.to)
    const together=rel.type!=='Conflict / avoid'
    const satisfied=!!a&&!!b&&((a===b)===together)
    append(rel.id,rel.type,[rel.from,rel.to],Number(satisfied),rel.weight,satisfied?'Satisfied':'Unsatisfied')
  }
  return {items,earned:Math.round(items.reduce((sum,item)=>sum+item.earned,0)*100)/100,
    possible:items.reduce((sum,item)=>sum+item.possible,0)}
}

export function disruption(model: Model, before: Assignment[], after: Assignment[]) {
  const prior=new Map(before.map(a=>[a.guestId,a]))
  const tables=new Map(model.tables.map(table=>[table.id,table]))
  const next=new Set(after.map(a=>a.guestId))
  const moved=after.flatMap(a=>{
    const old=prior.get(a.guestId)
    if (!old || old.tableId===a.tableId && old.seat===a.seat) return []
    return [{guestId:a.guestId, from:old, to:a, distance:distance(tables.get(old.tableId),tables.get(a.tableId))}]
  })
  return {moved,tableMoves:moved.filter(m=>m.from.tableId!==m.to.tableId).length,
    distance:moved.reduce((sum,m)=>sum+m.distance,0), unchanged:after.length-moved.length-after.filter(a=>!prior.has(a.guestId)).length,
    added:after.filter(a=>!prior.has(a.guestId)).map(a=>a.guestId),removed:before.filter(a=>!next.has(a.guestId)).map(a=>a.guestId)}
}
