import { eligible } from './types.ts'
import type { Assignment, Model, Violation } from './types.ts'

export function validate(model: Model, assignments: Assignment[], locks: Assignment[] = []) {
  const guestIds=new Set(eligible(model).map(g=>g.id))
  const guests=new Map(model.guests.map(g=>[g.id,g]))
  const tables=new Map(model.tables.map(t=>[t.id,t]))
  const assigned=new Map<string, Assignment>()
  const used=new Set<string>()
  const violations: Violation[]=[]
  const add=(code: string, message: string, guests?: string[])=>violations.push({code,message,guests})

  for (const item of assignments) {
    if (!item || typeof item.guestId!=='string' || typeof item.tableId!=='string' || !Number.isSafeInteger(item.seat)) {
      add('malformed','Assignment must include a guest ID, table ID and integer seat.')
      continue
    }
    const { guestId, tableId, seat }=item
    const guest=guests.get(guestId)
    const table=tables.get(tableId)
    if (!guest) add('unknown_guest','Unknown guest '+guestId+'.',[guestId])
    else if (!guestIds.has(guestId)) add('ineligible',guest.name+' is archived or excluded by RSVP policy.',[guestId])
    if (assigned.has(guestId)) add('duplicate_guest', (guest?.name??guestId)+' has multiple assignments.',[guestId])
    if (!table) add('unknown_table','Unknown table '+tableId+'.',[guestId])
    else {
      if (!table.available) add('unavailable',table.name+' is unavailable.',[guestId])
      if (seat<1 || seat>table.capacity) add('capacity','Seat '+seat+' exceeds seating bounds at '+table.name+'.',[guestId])
      if (guest?.accessible && !table.accessible) add('accessibility',guest.name+' requires an accessible table.',[guestId])
    }
    const key=JSON.stringify([tableId,seat])
    if (used.has(key)) add('duplicate_seat','Multiple guests occupy seat '+seat+' at '+(table?.name??tableId)+'.',[guestId])
    used.add(key)
    assigned.set(guestId,item)
  }

  for (const lock of locks) {
    const current=assigned.get(lock.guestId)
    if (current?.tableId!==lock.tableId || current?.seat!==lock.seat) {
      add('lock',(guests.get(lock.guestId)?.name??lock.guestId)+' must retain the locked seat.',[lock.guestId])
    }
  }

  for (const rule of model.rules.filter(r=>r.active && r.mode==='hard')) {
    if (rule.guests.some(id=>!guests.has(id)) || (rule.type==='table' && !tables.has(rule.target))) {
      add('unknown_rule_target',rule.label+' references a missing record.',rule.guests)
      continue
    }
    const placed=rule.guests.flatMap(id=>assigned.has(id)?[assigned.get(id)!]:[])
    const locations=new Set(placed.map(a=>a.tableId))
    const broken = rule.type==='together' ? locations.size>1
      : rule.type==='apart' ? locations.size<placed.length
      : rule.type==='table' ? placed.some(a=>a.tableId!==rule.target)
      : rule.type==='zone' ? placed.some(a=>tables.get(a.tableId)?.zone!==rule.target)
      : rule.type==='avoidZone' ? placed.some(a=>tables.get(a.tableId)?.zone===rule.target)
      : true
    if (broken) add(rule.type,rule.label,rule.guests)
  }
  const unassigned=[...guestIds].filter(id=>!assigned.has(id))
  return { valid:violations.length===0 && unassigned.length===0, violations, unassigned }
}
