import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { categories, relationshipTypes, zones } from '../domain/types.ts'
import type { Group, Guest, Relationship, Rule, State, Table } from '../domain/types.ts'
import { api, Card, Empty, fields, groupName, GuestSelect, guestName, liveGuests, Options, Pager, Section } from './shared.tsx'
import type { BaseProps } from './shared.tsx'

function edit(update:BaseProps['update'], kind:string, data:object,id?:string) {
  return update('/records/'+kind+(id?'/'+id:''),{record:data},id?'PUT':'POST')
}
function remove(update:BaseProps['update'],kind:string,id:string) {
  return update('/records/'+kind+'/'+id,{},'DELETE')
}
function submit(action:()=>Promise<unknown>,onSuccess:()=>void) {
  void action().then(onSuccess).catch(()=>{})
}
function EditPanel({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}) {
  return <Card title={title} action={<button onClick={onClose}>Close</button>}>{children}</Card>
}
function GroupOptions({state}:{state:State}) {return <>{state.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</>}

export function Guests({state,update}:BaseProps) {
  const [editing,setEditing]=useState<Guest|true>()
  const [filter,setFilter]=useState('')
  const [rsvp,setRSVP]=useState('')
  const [category,setCategory]=useState('')
  const [group,setGroup]=useState('')
  const [sort,setSort]=useState('name')
  const [page,setPage]=useState(0)
  const [showImport,setShowImport]=useState(false)
  const [confirmation,setConfirmation]=useState('')
  const [share,setShare]=useState<{name:string;url:string;copied:boolean}>()
  const guests=liveGuests(state).filter(g=>(!rsvp||g.rsvp===rsvp)&&(!category||g.category===category)&&(!group||g.groupId===group)&&
    [g.name,groupName(state,g.groupId),g.contact].some(v=>v.toLowerCase().includes(filter.toLowerCase())))
    .sort((a,b)=>sort==='group'?groupName(state,a.groupId).localeCompare(groupName(state,b.groupId))||a.name.localeCompare(b.name):
      sort==='rsvp'?a.rsvp.localeCompare(b.rsvp)||a.name.localeCompare(b.name):a.name.localeCompare(b.name))
  const current=editing===true?undefined:editing
  const p=Math.min(page,Math.max(0,Math.ceil(guests.length/20)-1))
  return <>
    <Section title="Guests" description="Manage RSVPs, seating needs, and guest lookup codes."
      action={<div className="actions"><button onClick={()=>setShowImport(!showImport)}>Import CSV</button><button className="primary" onClick={()=>setEditing(true)}>Add guest</button></div>}/>
    {editing&&<EditPanel title={current?'Edit '+current.name:'Add guest'} onClose={()=>setEditing(undefined)}>
      <form className="form-grid" key={current?.id??'new'} onSubmit={e=>{e.preventDefault();const data=fields(e);submit(()=>edit(update,'guests',{...data,accessible:data.accessible==='on'},current?.id),()=>setEditing(undefined))}}>
        <label>Name<input name="name" defaultValue={current?.name} required/></label>
        <label>RSVP<select name="rsvp" defaultValue={current?.rsvp??'pending'}><Options items={['pending','confirmed','declined']}/></select></label>
        <label>Category<select name="category" defaultValue={current?.category??'Adult'}><Options items={categories}/></select></label>
        <label>Family or group<select name="groupId" defaultValue={current?.groupId??''}><option value="">None</option><GroupOptions state={state}/></select></label>
        <label>Contact<input name="contact" defaultValue={current?.contact}/></label><label>Dietary preferences<input name="dietary" defaultValue={current?.dietary}/></label>
        <label className="check"><input type="checkbox" name="accessible" defaultChecked={current?.accessible}/> Requires accessible seating</label>
        <button className="primary">Save guest</button></form></EditPanel>}
    {showImport&&<EditPanel title="Import guest CSV" onClose={()=>setShowImport(false)}>
      <p>Use these seven headers. Group names must match a current group. Accessible accepts true or false.</p>
      <code>name,rsvp,category,group,contact,dietary,accessible</code>
        <label>CSV file<input name="csvFile" type="file" accept=".csv,text/csv" onChange={async e=>{
          const file=e.target.files?.[0]
          if(file) {const input=document.getElementById('csv-content') as HTMLTextAreaElement; input.value=await file.text()}
        }}/></label>
      <form onSubmit={e=>{e.preventDefault();const {csv}=fields(e);submit(()=>update('/import',{csv}),()=>setShowImport(false))}}>
        <label>CSV content<textarea id="csv-content" name="csv" required rows={4}/></label><button className="primary">Validate and import</button>
      </form></EditPanel>}
    <Card><div className="toolbar">
      <label>Search guests<input type="search" value={filter} placeholder="Search by name or group" onChange={e=>{setFilter(e.target.value);setPage(0)}}/></label>
      <label>RSVP filter<select value={rsvp} onChange={e=>{setRSVP(e.target.value);setPage(0)}}><option value="">All RSVPs</option><Options items={['confirmed','pending','declined']}/></select></label>
      <label>Category filter<select value={category} onChange={e=>{setCategory(e.target.value);setPage(0)}}><option value="">All categories</option><Options items={categories}/></select></label>
      <label>Group filter<select value={group} onChange={e=>{setGroup(e.target.value);setPage(0)}}><option value="">All groups</option><GroupOptions state={state}/></select></label>
      <label>Sort by<select value={sort} onChange={e=>{setSort(e.target.value);setPage(0)}}><Options items={['name','group','rsvp']}/></select></label>
    </div>
    {share&&<div className="share-link" role="status"><strong>{share.name}</strong> · <a href={share.url} target="_blank" rel="noreferrer">Open private guest link</a>
      {share.copied&&<small> · Copied to clipboard</small>}</div>}
    {guests.length?<div className="table-wrap"><table><thead><tr><th>Guest</th><th>Group</th><th>RSVP</th><th>Category</th><th>Actions</th></tr></thead>
      <tbody>{guests.slice(p*20,p*20+20).map(g=><tr key={g.id}>
        <td><strong>{g.name}</strong>{g.accessible&&<small>Accessible seating</small>}</td><td>{groupName(state,g.groupId)}</td>
        <td><span className={'badge '+(g.rsvp==='confirmed'?'good':g.rsvp==='declined'?'bad':'')}>{g.rsvp}</span></td><td>{g.category}</td>
        <td><div className="actions"><button onClick={()=>setEditing(g)}>Edit</button><button onClick={async()=>{
          const url=location.origin+'/find#'+g.token
          setShare({name:g.name,url,copied:false})
          const copied=await (navigator.clipboard?.writeText(url).then(()=>true,()=>false)??false)
          if (copied) setShare(current=>current?.url===url?{...current,copied:true}:current)
        }}>Guest link</button>{confirmation===g.id?<><button className="danger" onClick={()=>submit(()=>remove(update,'guests',g.id),()=>setConfirmation(''))}>Confirm archive</button><button onClick={()=>setConfirmation('')}>Cancel</button></>:
          <button onClick={()=>setConfirmation(g.id)}>Archive</button>}</div></td>
      </tr>)}</tbody></table></div>:<Empty>No guests match those filters.</Empty>}
    <Pager page={p} count={guests.length} size={20} setPage={setPage}/></Card>
  </>
}
export function Groups({state,update}:BaseProps) {
  const [current,setCurrent]=useState<Group|true>()
  const [confirm,setConfirm]=useState('')
  const [selected,setSelected]=useState('')
  const item=current===true?undefined:current
  const members=liveGuests(state).filter(g=>g.groupId===selected)
  return <><Section title="Families & groups" description="Organize guests by family, friend circle, or team." action={<button className="primary" onClick={()=>setCurrent(true)}>Add group</button>}/>
    {current&&<EditPanel title={item?'Edit group':'Add group'} onClose={()=>setCurrent(undefined)}><form key={item?.id??'new'} className="form-grid" onSubmit={e=>{e.preventDefault();const data=fields(e);submit(()=>edit(update,'groups',data,item?.id),()=>setCurrent(undefined))}}>
      <label>Name<input name="name" defaultValue={item?.name} required/></label><label>Kind<select name="kind" defaultValue={item?.kind??'Family'}><Options items={['Family','Friends','Work','Other']}/></select></label><button className="primary">Save group</button></form></EditPanel>}
    <div className="split"><Card title="Groups"><div className="table-wrap"><table><thead><tr><th>Name</th><th>Kind</th><th>Guests</th><th>Actions</th></tr></thead><tbody>
      {state.groups.map(g=><tr key={g.id}><td><button className="plain" onClick={()=>setSelected(g.id)}>{g.name}</button></td><td>{g.kind}</td><td>{liveGuests(state).filter(p=>p.groupId===g.id).length}</td>
      <td><div className="actions"><button onClick={()=>setCurrent(g)}>Edit</button>{confirm===g.id?<><button className="danger" onClick={()=>submit(()=>remove(update,'groups',g.id),()=>{setConfirm('');if(selected===g.id)setSelected('')})}>Confirm removal</button><button onClick={()=>setConfirm('')}>Cancel</button></>:<button onClick={()=>setConfirm(g.id)}>Delete</button>}</div></td></tr>)}
      </tbody></table></div></Card><Card title={selected?groupName(state,selected):'Group members'}>{selected?<ul>{members.map(g=><li key={g.id}>{g.name}</li>)}</ul>:<Empty>Select a group to see its members.</Empty>}</Card></div></>
}

export function Relationships({state,update,task}:BaseProps) {
  const [current,setCurrent]=useState<Relationship|true>()
  const [focus,setFocus]=useState('')
  const [confirm,setConfirm]=useState('')
  const [graph,setGraph]=useState<{guest:Guest;links:(Relationship&{person:Guest})[]}>()
  const item=current===true?undefined:current
  const guests=liveGuests(state)
  async function select(id:string) {
    setFocus(id);setGraph(undefined)
    if (id) {
      const next=await task(()=>api<typeof graph>('/graph/'+id))
      setGraph(next)
    }
  }
  return <><Section title="Relationships" description="Explore the connections and private context that inform seating." action={<button className="primary" onClick={()=>setCurrent(true)}>Add relationship</button>}/>
    {current&&<EditPanel title={item?'Edit relationship':'Add relationship'} onClose={()=>setCurrent(undefined)}>
      <form className="form-grid" key={item?.id??'new'} onSubmit={e=>{e.preventDefault();const data=fields(e);submit(()=>edit(update,'relationships',{...data,weight:Number(data.weight),directed:data.directed==='on'},item?.id),()=>{setCurrent(undefined);void select(focus)})}}>
        <label>Source guest<select name="from" required defaultValue={item?.from??focus}><option value="">Select guest</option>{guests.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>Linked guest<select name="to" required defaultValue={item?.to??''}><option value="">Select guest</option>{guests.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>Type<select name="type" defaultValue={item?.type??'Friend'}><Options items={relationshipTypes}/></select></label>
        <label>Weight<input name="weight" type="number" min="1" max="20" defaultValue={item?.weight??4} required/></label>
        <label className="check"><input name="directed" type="checkbox" defaultChecked={item?.directed}/> Directed from source</label>
        <label>Organizer-only note<textarea name="note" defaultValue={item?.note}/></label><button className="primary">Save relationship</button>
      </form></EditPanel>}
    <div className="split"><Card title="Relationship explorer"><GuestSelect guests={guests} label="Explore a guest" value={focus} onChange={id=>void select(id)} required={false}/>
      {graph?.guest.id===focus&&<div className="graph"><strong className="graph-center">{graph.guest.name}</strong>
        {graph.links.length?graph.links.map(link=><div className="graph-edge" key={link.id}><small>{link.type} {link.directed?(link.from===focus?'→':'←'):'↔'}</small><button onClick={()=>void select(link.person.id)}>{link.person.name}</button></div>):<Empty>No recorded connections.</Empty>}</div>}</Card>
    <Card title={focus?'Linked relationships':'All relationships'}><div className="scroll-box"><div className="table-wrap"><table><thead><tr><th>Guests</th><th>Type</th><th>Actions</th></tr></thead><tbody>
      {state.relationships.filter(r=>!focus||r.from===focus||r.to===focus).map(r=><tr key={r.id}><td>{guestName(state,r.from)}<small>{guestName(state,r.to)}</small></td>
        <td>{r.type}{r.note&&<small>{r.note}</small>}</td><td><div className="actions"><button onClick={()=>setCurrent(r)}>Edit</button>
        {confirm===r.id?<><button className="danger" onClick={()=>submit(()=>remove(update,'relationships',r.id),()=>{setConfirm('');void select(focus)})}>Confirm removal</button><button onClick={()=>setConfirm('')}>Cancel</button></>:<button onClick={()=>setConfirm(r.id)}>Delete</button>}</div></td></tr>)}
      </tbody></table></div></div></Card></div></>
}
export function Rules({state,update,task}:BaseProps) {
  const [current,setCurrent]=useState<Rule|true>()
  const [type,setType]=useState<Rule['type']>('apart')
  const [filter,setFilter]=useState('')
  const [page,setPage]=useState(0)
  const [confirm,setConfirm]=useState('')
  const item=current===true?undefined:current
  const rules=state.rules.filter(r=>!filter||r.mode===filter)
  const p=Math.min(page,Math.max(0,Math.ceil(rules.length/15)-1))
  const run=(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();const form=new FormData(e.currentTarget),data=Object.fromEntries(form)
    submit(()=>edit(update,'rules',{...data,guests:form.getAll('guests'),weight:Number(data.weight),active:data.active==='on'},item?.id),()=>setCurrent(undefined))
  }
  return <><Section title="Constraints" description="Define mandatory rules and weighted preferences." action={<button className="primary" onClick={()=>{setType('apart');setCurrent(true)}}>Add constraint</button>}/>
    {current&&<EditPanel title={item?'Edit constraint':'Add constraint'} onClose={()=>setCurrent(undefined)}><form className="form-grid" key={item?.id??'new'} onSubmit={run}>
      <label>Explanation<input name="label" defaultValue={item?.label} required/></label><label>Rule type<select name="type" value={type} onChange={e=>setType(e.target.value as Rule['type'])}>
        <option value="apart">Separate tables</option><option value="together">Same table</option><option value="zone">Preferred or required zone</option>
        <option value="avoidZone">Avoid zone</option><option value="table">Specific table</option><option value="near">Nearby tables</option></select></label>
      <label>Mode<select name="mode" key={type} defaultValue={type==='near'?'soft':item?.mode??'hard'}>{type!=='near'&&<option value="hard">Mandatory</option>}<option value="soft">Preference</option></select></label>
      <label>Weight<input type="number" name="weight" min="1" max="20" required defaultValue={item?.weight??10}/></label>
      <label>Affected guests (select all that apply)<select name="guests" multiple size={6} required defaultValue={item?.guests??[]}>{[...liveGuests(state)].sort((a,b)=>a.name.localeCompare(b.name)).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      {['zone','avoidZone'].includes(type)&&<label>Zone<select name="target" defaultValue={item?.target}><Options items={zones}/></select></label>}
      {type==='table'&&<label>Table<select name="target" defaultValue={item?.target}>{state.tables.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      <label className="check"><input name="active" type="checkbox" defaultChecked={item?.active??true}/> Active</label><button className="primary">Save constraint</button>
    </form></EditPanel>}
    <Card title="Seating rules" action={state.current&&<button onClick={()=>void task(async()=>{const result=await api<{status:string;violations:{message:string}[]}>('/validate',{});if(result.status!=='valid')throw new Error(result.violations[0]?.message??'Some guests are unassigned.')},'The current plan passed independent validation.')}>Validate active plan</button>}>
      <label>Rule filter<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="">All rules</option><option value="hard">Mandatory</option><option value="soft">Preferences</option></select></label>
      <div className="table-wrap"><table><thead><tr><th>Explanation</th><th>Classification</th><th>Weight</th><th>Actions</th></tr></thead><tbody>
        {rules.slice(p*15,p*15+15).map(r=><tr key={r.id}><td><strong>{r.label}</strong><small>{r.guests.map(id=>guestName(state,id)).join(', ')}</small></td><td><span className={'badge '+(r.mode==='hard'?'bad':'good')}>{r.mode==='hard'?'Mandatory':'Preference'}</span>{!r.active&&<small>Inactive</small>}</td><td>{r.weight}</td>
        <td><div className="actions"><button onClick={()=>{setType(r.type);setCurrent(r)}}>Edit</button>
        {confirm===r.id?<><button className="danger" onClick={()=>submit(()=>remove(update,'rules',r.id),()=>setConfirm(''))}>Confirm removal</button><button onClick={()=>setConfirm('')}>Cancel</button></>:<button onClick={()=>setConfirm(r.id)}>Delete</button>}</div></td></tr>)}
      </tbody></table></div>{!rules.length&&<Empty>No rules match this filter.</Empty>}<Pager page={p} count={rules.length} size={15} setPage={setPage}/>
    </Card></>
}
export function Tables({state,update}:BaseProps) {
  const [current,setCurrent]=useState<Table|true>()
  const item=current===true?undefined:current
  return <><Section title="Venue tables" description="Set capacity, coordinates, zone, accessibility, and availability." action={<button className="primary" onClick={()=>setCurrent(true)}>Add table</button>}/>
    {current&&<EditPanel title={item?'Edit '+item.name:'Add table'} onClose={()=>setCurrent(undefined)}>
      <form className="form-grid" key={item?.id??'new'} onSubmit={e=>{e.preventDefault();const data=fields(e);submit(()=>edit(update,'tables',{...data,
        capacity:Number(data.capacity),x:Number(data.x),y:Number(data.y),available:data.available==='on',accessible:data.accessible==='on'},item?.id),()=>setCurrent(undefined))}}>
        <label>Table name<input name="name" defaultValue={item?.name} required/></label>
        <label>Capacity<input type="number" name="capacity" min="1" max="40" defaultValue={item?.capacity??10} required/></label>
        <label>Zone<select name="zone" defaultValue={item?.zone}><Options items={zones}/></select></label>
        <label>Column<input type="number" name="x" min="0" max="49" defaultValue={item?.x??0} required/></label>
        <label>Row<input type="number" name="y" min="0" max="49" defaultValue={item?.y??0} required/></label>
        <label className="check"><input name="available" type="checkbox" defaultChecked={item?.available??true}/> Available</label>
        <label className="check"><input name="accessible" type="checkbox" defaultChecked={item?.accessible??false}/> Accessible</label><button className="primary">Save table</button>
      </form></EditPanel>}
    <Card><div className="table-wrap"><table><thead><tr><th>Table</th><th>Zone</th><th>Capacity</th><th>Accessibility</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {state.tables.map(t=><tr key={t.id}><td><strong>{t.name}</strong></td><td>{t.zone}</td><td>{t.capacity}</td><td>{t.accessible?'Accessible':'Standard'}</td>
      <td><span className={'badge '+(t.available?'good':'bad')}>{t.available?'Open':'Closed'}</span></td><td><button onClick={()=>setCurrent(t)}>Edit</button></td></tr>)}</tbody></table></div></Card></>
}
