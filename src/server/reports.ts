import { eligible } from '../domain/types.ts'
import type { State } from '../domain/types.ts'
import { choice } from './input.ts'

function csvCell(value: unknown) {
  let text=String(value??'')
  if (/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
}
export function report(state: State, kind: string) {
  choice(kind,['tables','families','unassigned','accessibility','constraints'],'Report')
  let rows: unknown[][]
  if (kind==='constraints') {
    rows=[['Rule','Mode','Active','Weight','Guest IDs','Target'],
      ...state.rules.map(r=>[r.label,r.mode,r.active,r.weight,r.guests.join(' / '),r.target])]
  } else {
    const assigned=new Map(state.current?.plan.assignments.map(a=>[a.guestId,a])??[])
    const tableNames=new Map(state.tables.map(t=>[t.id,t.name]))
    const groupNames=new Map(state.groups.map(t=>[t.id,t.name]))
    rows=[['Table','Seat','Guest','Group','RSVP','Accessible seating required'],
      ...eligible(state).filter(g=>kind==='tables'?assigned.has(g.id):kind==='unassigned'?!assigned.has(g.id):kind==='accessibility'?g.accessible:true)
        .map(g=>{const seat=assigned.get(g.id); return [tableNames.get(seat?.tableId??'')??'',seat?.seat??'',g.name,groupNames.get(g.groupId)??'',g.rsvp,g.accessible]})]
    rows=[rows[0],...rows.slice(1).sort((a,b)=>kind==='families'?String(a[3]).localeCompare(String(b[3]))||String(a[2]).localeCompare(String(b[2])):
      String(a[0]).localeCompare(String(b[0]))||Number(a[1])-Number(b[1]))]
  }
  return rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'
}
