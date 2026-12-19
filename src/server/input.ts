import { randomUUID } from 'node:crypto'
import { categories, relationshipTypes, zones } from '../domain/types.ts'
import type { Guest, Group, Metadata, Model, Relationship, Rule, Table } from '../domain/types.ts'

export class RequestError extends Error {
  status: number
  details: unknown
  constructor(message: string, status = 400, details?: unknown) {
    super(message)
    this.status = status
    this.details = details
  }
}
export function requireValue(value: unknown, message: string, status = 400): asserts value {
  if (!value) throw new RequestError(message,status)
}
export function object(value: unknown): Record<string, unknown> {
  requireValue(value && typeof value==='object' && !Array.isArray(value),'Expected a JSON object.')
  return value as Record<string, unknown>
}
export function string(value: unknown, field: string, required = true, max = 240) {
  if (value === undefined && !required) return ''
  requireValue(typeof value === 'string' && value.length<=max && (!required || value.trim()) && !value.includes('\0'),field+' is invalid.')
  return value.trim()
}
export function choice<T extends string>(value: unknown, choices: readonly T[], field: string): T {
  requireValue(typeof value === 'string' && choices.includes(value as T),field+' is invalid.')
  return value as T
}
export function bool(value: unknown, field: string) {
  requireValue(typeof value==='boolean',field+' must be true or false.')
  return value
}
export function integer(value: unknown, lo: number, hi: number, field: string) {
  requireValue(typeof value==='number' && Number.isSafeInteger(value) && value>=lo && value<=hi,field+' must be an integer from '+lo+' to '+hi+'.')
  return value
}
export function ids(value: unknown, known: {id:string}[], field: string, min = 1) {
  requireValue(Array.isArray(value) && value.length>=min && value.length<=400 && new Set(value).size===value.length &&
    value.every(id=>known.some(item=>item.id===id)),field+' contains unknown, duplicate or missing IDs.')
  return value as string[]
}
export function find<T extends Metadata>(items: T[], id: unknown) {
  const found=items.find(item=>item.id===id)
  requireValue(found,'Record not found.',404)
  return found
}
export const kinds = ['guests','groups','relationships','rules','tables'] as const

export function record(model: Model, kind: typeof kinds[number], raw: unknown, id?: string, source: Rule['source']='manual') {
  const input=object(raw)
  const existing=id ? find(model[kind] as Metadata[], id) : undefined
  const updatedAt=new Date().toISOString()
  const meta = { id:existing?.id ?? randomUUID(), createdAt:existing?.createdAt ?? updatedAt, updatedAt }
  let data: Guest | Group | Relationship | Rule | Table
  if (kind==='guests') {
    const groupId=string(input.groupId,'Group',false)
    if (groupId) find(model.groups,groupId)
    data={...meta,name:string(input.name,'Name'),rsvp:choice(input.rsvp,['confirmed','pending','declined'],'RSVP'),
      category:choice(input.category,categories,'Category'),groupId,contact:string(input.contact,'Contact',false),
      dietary:string(input.dietary,'Dietary preferences',false),accessible:bool(input.accessible,'Accessibility'),
      archived: (existing as Guest | undefined)?.archived ?? false, token:(existing as Guest | undefined)?.token ?? randomUUID()}
  } else if (kind==='groups') {
    data={...meta,name:string(input.name,'Group name'),kind:choice(input.kind,['Family','Friends','Work','Other'],'Group kind')}
  } else if (kind==='relationships') {
    const [from,to]=ids([input.from,input.to],model.guests.filter(g=>!g.archived),'People',2)
    data={...meta,from,to,type:choice(input.type,relationshipTypes,'Relationship type'),directed:bool(input.directed,'Directional'),
      weight:integer(input.weight,1,20,'Weight'),note:string(input.note,'Note',false,1000),visibility:'organizer'}
  } else if (kind==='rules') {
    const type=choice(input.type,['together','apart','zone','table','near','avoidZone'],'Rule type')
    const mode=choice(input.mode,['hard','soft'],'Mode')
    requireValue(type!=='near'||mode==='soft','Near-table proximity is a soft preference.')
    const guests=ids(input.guests, model.guests.filter(g=>!g.archived),'Affected guests', ['together','apart','near'].includes(type)?2:1)
    const target=type==='table'?find(model.tables,input.target).id:['zone','avoidZone'].includes(type)?choice(input.target,zones,'Zone'):''
    data={...meta,type,mode,guests,target,weight:integer(input.weight,1,20,'Weight'),active:bool(input.active,'Active'),
      label:string(input.label,'Explanation'),source:(existing as Rule | undefined)?.source ?? source}
  } else {
    const x=integer(input.x,0,49,'Column'), y=integer(input.y,0,49,'Row')
    requireValue(!model.tables.some(t=>t.id!==id&&t.x===x&&t.y===y),'A table already occupies those coordinates.')
    data={...meta,name:string(input.name,'Table name'),capacity:integer(input.capacity,1,40,'Capacity'),
      available:bool(input.available,'Available'),accessible:bool(input.accessible,'Accessible'),zone:choice(input.zone,zones,'Zone'),x,y}
  }
  const list=model[kind] as Metadata[]
  if (existing) list[list.indexOf(existing)]=data
  else list.push(data)
  return data
}

export function csvRows(content: string) {
  const lines: string[][]=[]
  let row: string[]=[]
  let value=''
  let quoted=false
  let closed=false
  for (let i=0;i<content.length;i++) {
    const char=content[i]
    if (quoted) {
      if (char==='"' && content[i+1]==='"') { value+='"'; i++ }
      else if (char==='"') { quoted=false; closed=true }
      else value+=char
    } else if (char===',' || char==='\n' || char==='\r') {
      row.push(value); value=''; closed=false
      if (char!==',') {
        if (char==='\r' && content[i+1]==='\n') i++
        lines.push(row); row=[]
      }
    } else if (char==='"' && value==='' && !closed) quoted=true
    else {
      requireValue(!closed && char!=='"','Malformed CSV quoting near record '+(lines.length+1)+'.')
      value+=char
    }
  }
  requireValue(!quoted,'CSV contains an unclosed quote.')
  if (value || row.length || closed) lines.push([...row,value])
  return lines
}

export function importGuests(model: Model, value: unknown) {
  const rows=csvRows(string(value,'CSV',true,240000).replace(/^\uFEFF/,''))
  const header=['name','rsvp','category','group','contact','dietary','accessible']
  requireValue(rows.shift()?.join(',')===header.join(','),'CSV header must be '+header.join(',')+'.')
  requireValue(rows.length>0 && rows.length<=1000,'Import between 1 and 1,000 rows.')
  const errors=[]
  for (const [i,row] of rows.entries()) {
    try {
      requireValue(row.length===7,'Expected seven columns.')
      const [name,rsvp,category,group,contact,dietary,accessible]=row
      const groupMatch=model.groups.filter(item=>item.name===group)
      requireValue(!group||groupMatch.length===1,'Group name is unknown or ambiguous.')
      record(model,'guests',{name,rsvp,category,groupId:groupMatch[0]?.id??'',contact,dietary,
        accessible:choice(accessible,['true','false'],'Accessible')==='true'})
    } catch (error) { errors.push({row:i+2,message:(error as Error).message}) }
  }
  if (errors.length) throw new RequestError('Correct the listed CSV rows before importing.',400,errors)
  return rows.length
}
