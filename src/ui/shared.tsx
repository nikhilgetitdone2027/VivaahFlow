import type { FormEvent, ReactNode } from 'react'
import type { Guest, Model, Plan, State } from '../domain/types.ts'

export class ApiError extends Error {
  details: unknown
  constructor(message:string,details:unknown){super(message);this.details=details}
}
export async function api<T>(path:string, payload?:object, method=payload?'POST':'GET'):Promise<T> {
  const response=await fetch('/api'+path,{method,headers:payload?{'Content-Type':'application/json'}:undefined,
    body:payload?JSON.stringify(payload):undefined})
  const result=await response.json()
  if (!response.ok) throw new ApiError(result.error?.message??'Request failed.',result.error?.details)
  return result.data as T
}
export const fields=(event:FormEvent<HTMLFormElement>)=>Object.fromEntries(new FormData(event.currentTarget))
export const guestName=(model:Model,id:string)=>model.guests.find(g=>g.id===id)?.name??id
export const tableName=(model:Model,id:string)=>model.tables.find(g=>g.id===id)?.name??id
export const groupName=(model:Model,id:string)=>model.groups.find(g=>g.id===id)?.name??'—'
export const liveGuests=(model:Model)=>model.guests.filter(g=>!g.archived)
export type Update=(path:string,data?:object,method?:string)=>Promise<State>
export type Task=<T>(work:()=>Promise<T>, success?:string)=>Promise<T|undefined>
export interface BaseProps { state:State; update:Update; task:Task }

export function Section({title,description,action}:{title:string;description?:string;action?:ReactNode}) {
  return <div className="section-title"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</div>
}
export function Card({title,action,children,className=''}:{title?:string;action?:ReactNode;children:ReactNode;className?:string}) {
  return <section className={'card '+className}>{(title||action)&&<div className="card-title"><h2>{title}</h2>{action}</div>}{children}</section>
}
export function Empty({children}:{children:ReactNode}) {return <p className="empty">{children}</p>}
export function Options({items}:{items:readonly string[]}) {return <>{items.map(i=><option key={i}>{i}</option>)}</>}
export function GuestSelect({guests,name='guestId',label='Guest',value,onChange,multiple=false,required=true}:{guests:Guest[];name?:string;label?:string;value?:string|readonly string[];onChange?:(value:string)=>void;multiple?:boolean;required?:boolean}) {
  return <label>{label}<select name={name} required={required} value={value} multiple={multiple} onChange={onChange?e=>onChange(e.target.value):undefined}>
    {!multiple&&<option value="">Select a guest</option>}{[...guests].sort((a,b)=>a.name.localeCompare(b.name)).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
  </select></label>
}
export function PlanResult({plan,state}:{plan:Plan;state:State}) {
  return <div className="plan-result">
    <div className="result-metrics"><span className={'badge '+(plan.status==='valid'?'good':'bad')}>{plan.status}</span>
      <span>{plan.assignments.length} assigned</span><span>{plan.unassigned.length} unassigned</span>
      <span>Score {plan.score.earned} / {plan.score.possible}</span><span>{plan.meta.runtimeMs} ms</span>
    </div>
    {plan.violations.length>0 && <ul className="violations">{plan.violations.map((v,i)=><li key={i}>{v.message}</li>)}</ul>}
    {plan.warnings.map(w=><p key={w}>{w}</p>)}
    {plan.unassigned.length>0&&<details><summary>Unassigned guests</summary><p>{plan.unassigned.map(id=>guestName(state,id)).join(', ')}</p></details>}
    <details><summary>Weighted preferences and solver details</summary><p>{plan.meta.algorithm} · Seed {plan.meta.seed} · {plan.meta.iterations} iterations</p>
      <div className="scroll-box"><ul>{plan.score.items.map(item=><li key={item.id}>{item.label} · {item.earned}/{item.possible} · {item.detail}</li>)}</ul></div>
    </details>
  </div>
}
export function Pager({page,count,size,setPage}:{page:number;count:number;size:number;setPage:(p:number)=>void}) {
  const pages=Math.max(1,Math.ceil(count/size))
  return <div className="pagination"><span>{count} results · Page {page+1} of {pages}</span><div>
    <button type="button" disabled={page===0} onClick={()=>setPage(page-1)}>Previous</button>
    <button type="button" disabled={page+1>=pages} onClick={()=>setPage(page+1)}>Next</button>
  </div></div>
}
