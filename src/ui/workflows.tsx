import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Plan, State } from '../domain/types.ts'
import { zones } from '../domain/types.ts'
import type { disruption } from '../domain/scoring.ts'
import { api, Card, Empty, fields, GuestSelect, guestName, liveGuests, Options, PlanResult, Section, tableName } from './shared.tsx'
import type { BaseProps } from './shared.tsx'

type Diff=ReturnType<typeof disruption>
type Impact=Omit<Diff,'moved'>&{moved:(Diff['moved'][number]&{reason?:string})[]}
function ImpactResult({impact,state,names={}}:{impact:Impact;state:State;names?:Record<string,string>}) {
  const describe=(a:{tableId:string;seat:number})=>tableName(state,a.tableId)+' / '+a.seat
  return <>
    <div className="result-metrics"><strong>{impact.moved.length} seat changes</strong><span>{impact.tableMoves} table moves</span>
      <span>{impact.unchanged} unchanged</span><span>{impact.added.length} added · {impact.removed.length} removed</span><span>{impact.distance} grid units</span></div>
    {impact.added.length>0&&<details><summary>New assignments</summary><p>{impact.added.map(id=>names[id]??guestName(state,id)).join(', ')}</p></details>}
    {impact.removed.length>0&&<details><summary>Removed assignments</summary><p>{impact.removed.map(id=>guestName(state,id)).join(', ')}</p></details>}
    {!!impact.moved.length&&<div className="scroll-box"><div className="table-wrap"><table><thead><tr><th>Guest</th><th>Before</th><th>After</th><th>Distance</th></tr></thead>
      <tbody>{impact.moved.map(m=><tr key={m.guestId}><td>{guestName(state,m.guestId)}{m.reason&&<small>{m.reason}</small>}</td><td>{describe(m.from)}</td><td>{describe(m.to)}</td><td>{m.distance}</td></tr>)}</tbody></table></div></div>}
  </>
}
export function Scenarios({state,task,onState}:BaseProps&{onState:(state:State)=>void}) {
  const [type,setType]=useState('conflict')
  const [preview,setPreview]=useState<{plan:Plan;impact:Impact;label:string;token?:string;revision:number;names?:Record<string,string>}>()
  function simulate(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values=fields(e)
    setPreview(undefined)
    void task(async()=>{
      const result=await api<Omit<NonNullable<typeof preview>,'revision'>>('/simulate',{...values,type,
        revision:state.revision,accessible:values.accessible==='on',includePending:values.includePending==='on',guests:[values.guestId,values.other]})
      setPreview({...result,revision:state.revision})
    })
  }
  return <><Section title="What-if & crisis desk" description="Preview a last-minute change and review its impact before accepting a new plan."/>
    {!state.current?<Empty>Generate a baseline plan from Seating plan first.</Empty>:<Card title="Scenario">
      <form className="form-grid" onSubmit={simulate}>
        <label>Scenario type<select value={type} onChange={e=>{setType(e.target.value);setPreview(undefined)}}>
          <option value="conflict">New guest conflict</option><option value="cancel">Guest cancellation</option><option value="archive">Archive a guest</option><option value="arrival">Unexpected arrival of an existing guest</option>
          <option value="close">Table closure</option><option value="access">Changed accessibility need</option><option value="family">Changed group membership</option>
          <option value="familyTogether">Seat a family together</option><option value="zone">Preferred zone</option><option value="add">Add walk-in guests</option>
          <option value="eligibility">Change pending RSVP eligibility</option></select></label>
        {['conflict','cancel','archive','arrival','access','family','zone'].includes(type)&&<GuestSelect guests={liveGuests(state)}/>}
        {type==='eligibility'&&<label className="check"><input type="checkbox" name="includePending" defaultChecked={state.wedding.includePending}/> Include pending guests</label>}
        {type==='conflict'&&<GuestSelect guests={liveGuests(state)} name="other" label="Keep separate from"/>}
        {type==='close'&&<label>Table<select name="tableId" required>{state.tables.filter(t=>t.available).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
        {type==='access'&&<label className="check"><input type="checkbox" name="accessible" defaultChecked/> Needs accessible seating</label>}
        {['family','familyTogether'].includes(type)&&<label>Group<select name="groupId" required>{state.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
        {type==='zone'&&<label>Zone<select name="target"><Options items={zones}/></select></label>}
        {type==='add'&&<label>Guest names, one per line<textarea name="names" rows={4} required/></label>}
        <button className="primary">Preview change</button>
      </form>
    </Card>}
    {preview&&<Card title={preview.label} action={<span className="badge">Preview</span>}>
      <PlanResult plan={preview.plan} state={state}/>
      {preview.token?<>
        <h3>Disruption from the active plan</h3><ImpactResult impact={preview.impact} state={state} names={preview.names}/>
        {preview.impact.moved.length>0&&<p>Moves account for the scenario and the seating rules. The optimizer prioritizes fewer seat changes, then shorter table-to-table distances.</p>}
      </>:<p className="warning">This preview cannot be accepted. The active plan is still in use.</p>}
      <div className="actions"><button onClick={()=>setPreview(undefined)}>Discard preview</button>
        <button className="primary" disabled={!preview.token||preview.revision!==state.revision} onClick={()=>void task(async()=>{
          const next=await api<State>('/accept',{token:preview.token});onState(next);setPreview(undefined)
        },'Scenario accepted. The previous version is in history.')}>Accept scenario</button></div>
    </Card>}
  </>
}
export function Versions({state,update,task}:BaseProps) {
  const [comparison,setComparison]=useState<Impact>()
  const [restore,setRestore]=useState('')
  function compare(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const {before,after}=fields(e)
    void task(async()=>{setComparison(await api<Impact>('/compare/'+before+'/'+after))})
  }
  return <><Section title="Version history" description="Save named plans, compare seat changes, and restore compatible assignments."/>
    {state.current&&<Card title="Save a version"><form className="inline-form" onSubmit={e=>{e.preventDefault();const element=e.currentTarget;
      void update('/version',fields(e)).then(()=>element.reset()).catch(()=>{})}}><label>Version name<input name="name" required placeholder="Reception baseline"/></label><button className="primary">Save version</button></form></Card>}
    {state.history.length>1&&<Card title="Compare two versions"><form className="form-grid" onSubmit={compare}>
      <label>Before<select name="before" defaultValue={state.history[1].id}>{state.history.map(v=><option key={v.id} value={v.id}>{v.name} · {new Date(v.createdAt).toLocaleTimeString()}</option>)}</select></label>
      <label>After<select name="after" defaultValue={state.history[0].id}>{state.history.map(v=><option key={v.id} value={v.id}>{v.name} · {new Date(v.createdAt).toLocaleTimeString()}</option>)}</select></label>
      <button className="primary">Compare versions</button></form>{comparison&&<ImpactResult impact={comparison} state={state}/>}</Card>}
    <Card title="Saved plans">{state.history.length?<div className="table-wrap"><table><thead><tr><th>Version</th><th>Reason</th><th>Created</th><th>Action</th></tr></thead>
      <tbody>{state.history.map(v=><tr key={v.id}><td><strong>{v.name}</strong></td><td>{v.reason}</td><td>{new Date(v.createdAt).toLocaleString()}</td>
        <td>{state.current?.id===v.id?<span className="badge good">Active</span>:restore===v.id?<div className="actions">
          <button className="primary" onClick={()=>void update('/restore',{id:v.id}).then(()=>setRestore('')).catch(()=>{})}>Confirm restore</button>
          <button onClick={()=>setRestore('')}>Cancel</button></div>:<button onClick={()=>setRestore(v.id)}>Restore</button>}</td></tr>)}</tbody></table></div>:<Empty>No plans have been saved.</Empty>}</Card>
  </>
}
export function Reports({state}:BaseProps) {
  const sets=[
    ['tables','Table-wise guest list','Seat numbers and assigned guests by table.'],
    ['families','Family-wise guest list','Eligible guests grouped by family or circle.'],
    ['unassigned','Unassigned guests','Eligible guests still awaiting a seat.'],
    ['accessibility','Accessibility seating','Guests who need accessible seating and their assignments.'],
    ['constraints','Constraint summary','Rules and preferences for organizer review.']
  ]
  const assignments=state.current?.plan.assignments??[]
  return <><Section title="Reports" description="Export organizer reports or print the active seating list."
    action={<button onClick={()=>window.print()} disabled={!state.current}>Print / Save as PDF</button>}/>
    <div className="report-grid">{sets.map(([kind,title,desc])=><Card key={kind} title={title}><p>{desc}</p><a className="button" href={'/api/report/'+kind} download>Download CSV ↓</a></Card>)}</div>
    <Card title={state.wedding.name+' · Seating list'} className="print-report">{state.current?<div className="table-wrap"><table>
      <thead><tr><th>Table</th><th>Seat</th><th>Guest</th></tr></thead>
      <tbody>{[...assignments].sort((a,b)=>tableName(state,a.tableId).localeCompare(tableName(state,b.tableId))||a.seat-b.seat).map(a=>(
        <tr key={a.guestId}><td>{tableName(state,a.tableId)}</td><td>{a.seat}</td><td>{guestName(state,a.guestId)}</td></tr>))}</tbody>
    </table></div>:<Empty>Generate a seating plan to print a table list.</Empty>}</Card>
  </>
}
export function Assistant({state,task,onState}:BaseProps&{onState:(state:State)=>void}) {
  const [message,setMessage]=useState('')
  const [history,setHistory]=useState<{role:string;text:string}[]>([])
  const [proposal,setProposal]=useState<{token:string;revision:number}>()
  const [result,setResult]=useState<Plan>()
  function ask(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const prompt=message.trim()
    if (!prompt) return
    setMessage('');setProposal(undefined)
    setHistory(h=>[...h,{role:'You',text:prompt}])
    void task(async()=>{
      const next=await api<{message:string;token?:string}>('/assistant',{message:prompt})
      setHistory(h=>[...h,{role:'Assistant',text:next.message}])
      if (next.token) setProposal({token:next.token,revision:state.revision})
    })
  }
  return <><Section title="Seating assistant" description="Look up seating information or propose an action with local commands."/>
    <Card title="Conversation">
      {!history.length&&<div className="examples">{['Show unassigned guests','Generate a new plan','Separate Rajesh Sharma and Suresh Sharma','Why is Meera Sharma seated?'].map(i=><button key={i} onClick={()=>setMessage(i)}>{i}</button>)}</div>}
      <div className="chat" role="log" aria-live="polite">{history.map((m,i)=><div className={m.role==='You'?'chat-user':'chat-assistant'} key={i}><strong>{m.role}</strong><p>{m.text}</p></div>)}</div>
      {proposal&&<div className="actions"><button onClick={()=>setProposal(undefined)}>Discard proposal</button>
        <button className="primary" disabled={proposal.revision!==state.revision} onClick={()=>void task(async()=>{
          const next=await api<{state:State;plan:Plan}>('/confirm',{token:proposal.token})
          setProposal(undefined);onState(next.state);setResult(next.plan)
        })}>Confirm action</button></div>}
      <form className="inline-form" onSubmit={ask}><label>Message<input value={message} onChange={e=>setMessage(e.target.value)} required maxLength={500}/></label><button className="primary">Send</button></form>
    </Card>
    {result&&<Card title="Assistant plan result"><PlanResult plan={result} state={state}/></Card>}
  </>
}
export function Finder() {
  const [token,setToken]=useState(()=>location.hash.slice(1))
  const [seat,setSeat]=useState<{name:string;table:string;seat:number;directions:string}>()
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)
  function search(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError('');setSeat(undefined);setLoading(true)
    void api<NonNullable<typeof seat>>('/lookup',{token}).then(setSeat).catch(err=>setError(err.message)).finally(()=>setLoading(false))
  }
  return <main className="finder"><section className="finder-brand"><span aria-hidden="true">✦</span><p>Shaadi Seating</p><h1>Find your seat</h1></section>
    <Card><p>Enter the private lookup code from your organizer.</p>
      <form className="finder-form" onSubmit={search}><label>Lookup code<input value={token} onChange={e=>setToken(e.target.value)} required maxLength={64} autoComplete="off"/></label>
        <button className="primary" disabled={loading}>{loading?'Looking up…':'Find my seat'}</button></form>
      {error&&<p role="alert" className="warning">{error}</p>}
      {seat&&<div className="finder-result" role="status"><h2>{seat.name}</h2><p><strong>{seat.table} · Seat {seat.seat}</strong></p><p>{seat.directions}</p>
        <button className="finder-print" onClick={()=>window.print()}>Print seating card</button></div>}
    </Card>
  </main>
}
