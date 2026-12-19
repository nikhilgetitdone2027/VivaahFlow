import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Plan, State } from '../domain/types.ts'
import { eligible } from '../domain/types.ts'
import { ApiError, api, Card, Empty, fields, Section } from './shared.tsx'
import type { BaseProps, Task } from './shared.tsx'
import { Guests, Groups, Relationships, Rules, Tables } from './records.tsx'
import { Floor, Venue } from './floor.tsx'
import { Assistant, Finder, Reports, Scenarios, Versions } from './workflows.tsx'
import './styles.css'

const pages=[
  {name:'Overview',icon:'◫'}, {name:'Guests',icon:'♙'}, {name:'Families & groups',icon:'◉'},
  {name:'Relationships',icon:'⌘'}, {name:'Constraints',icon:'≡'}, {name:'Venue tables',icon:'▦'},
  {name:'Seating plan',icon:'⊞'}, {name:'What-if',icon:'↻'}, {name:'Version history',icon:'◷'},
  {name:'Reports',icon:'▤'}, {name:'Assistant',icon:'✧'}
] as const
type Page=typeof pages[number]['name']
function pageFromHash():Page {
  return pages.find(p=>'#'+p.name.toLowerCase().replaceAll(' ','-')===window.location.hash)?.name??'Overview'
}

function Dashboard({state,update,onGenerate,onNavigate}:{state:State;update:BaseProps['update'];onGenerate:()=>void;onNavigate:(page:Page)=>void}) {
  const [editing,setEditing]=useState(false)
  const guests=state.guests.filter(g=>!g.archived)
  const count=(status:string)=>guests.filter(g=>g.rsvp===status).length
  const capacity=state.tables.reduce((sum,t)=>sum+(t.available?t.capacity:0),0)
  const placed=state.current?.plan.assignments.length??0
  const unassigned=Math.max(0,eligible(state).length-placed)
  const date=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(state.wedding.date))
  const hard=state.rules.filter(r=>r.active&&r.mode==='hard').length
  const soft=state.rules.filter(r=>r.active&&r.mode==='soft').length
  const tiles=[
    {icon:'♙',theme:'rose',value:guests.length,label:'Total guests',detail:count('confirmed')+' confirmed RSVPs'},
    {icon:'⊞',theme:'purple',value:state.tables.filter(t=>t.available).length,label:'Open tables',detail:capacity+' seats available in venue'},
    {icon:'✓',theme:'green',value:placed,label:'Guests seated',detail:unassigned+' eligible guests awaiting seats'},
    {icon:'≡',theme:'sand',value:hard+soft,label:'Active constraints',detail:hard+' mandatory · '+soft+' preferences'}
  ]
  return <>
    <Section title="Command center" description="Manage guests, venue seating, and last-minute changes."
      action={<button onClick={()=>setEditing(!editing)}>{editing?'Close settings':'Edit wedding'}</button>}/>
    {editing&&<Card title="Wedding details"><form className="form-grid" onSubmit={e=>{e.preventDefault();const form=fields(e);void update('/wedding',{...form,includePending:form.includePending==='on'},'PUT').then(()=>setEditing(false)).catch(()=>{})}}>
      <label>Wedding name<input name="name" defaultValue={state.wedding.name} required/></label><label>Wedding date<input name="date" type="date" defaultValue={state.wedding.date} required/></label>
      <label className="check"><input type="checkbox" name="includePending" defaultChecked={state.wedding.includePending}/> Include pending RSVPs in seating</label>
      <button className="primary">Save wedding</button></form></Card>}
    <section className="hero"><div className="hero-motif" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
      <div className="hero-content"><div className="hero-meta"><span>{state.wedding.sample?'Synthetic wedding':'Wedding'}</span><span>{date}</span></div>
      <h2>{state.wedding.name}</h2><p>{state.current?'Your active seating plan has passed hard-constraint validation.':'Your guests and tables are ready to review. Generate a plan when you’re ready to seat everyone.'}</p>
      <button className="hero-button" onClick={onGenerate}><span aria-hidden="true">✧</span> {state.current?'Regenerate seating':'Generate seating plan'}</button></div>
    </section>
    <div className="metrics">{tiles.map(tile=><div className="metric" key={tile.label}><span className={'metric-icon '+tile.theme} aria-hidden="true">{tile.icon}</span>
      <div className="metric-value">{tile.value}</div><div className="metric-label">{tile.label}</div><p>{tile.detail}</p></div>)}</div>
    <div className="dashboard-grid">
      <Card title="Venue at a glance" action={<button onClick={()=>onNavigate('Seating plan')}>Open seating plan <span aria-hidden="true">↗</span></button>}>
        <Venue state={state} compact onSelect={()=>onNavigate('Seating plan')}/>
      </Card>
      <div className="stack"><Card title="RSVP breakdown">
        <div className="progress" aria-label="RSVP distribution">{['confirmed','pending','declined'].map(s=><span key={s} className={s} style={{width:(count(s)/(guests.length||1)*100)+'%'}}/>)}</div>
        {['confirmed','pending','declined'].map(s=><div className="stat-row" key={s}><span><i className={'dot '+s}/>{s}</span><strong>{count(s)}</strong></div>)}
        <small>Pending RSVPs are {state.wedding.includePending?'included':'excluded'} from seating.</small>
      </Card><Card title="Seating readiness">
        <div className="stat-row"><span>Available seats</span><strong>{capacity-placed}</strong></div>
        <div className="stat-row"><span>Accessible seating needed</span><strong>{eligible(state).filter(g=>g.accessible).length}</strong></div>
        <div className="stat-row"><span>Plan status</span><strong className={'badge '+(state.current?'good':'')}>{state.current?'Validated':'Awaiting plan'}</strong></div>
        {unassigned>capacity-placed&&<p className="warning">Capacity shortfall of {unassigned-(capacity-placed)} seats.</p>}
        {state.current&&<small>Updated {new Date(state.current.createdAt).toLocaleString()}</small>}
      </Card></div>
    </div>
  </>
}

function Organizer() {
  const [page,setPage]=useState(pageFromHash)
  const [state,setState]=useState<State>()
  const [result,setResult]=useState<Plan>()
  const [pending,setPending]=useState(0)
  const [notice,setNotice]=useState<{error:boolean;text:string}>()
  const [menu,setMenu]=useState(false)
  const task:Task=useCallback(async(work,success)=>{
    setPending(n=>n+1)
    setNotice(undefined)
    try {
      const result=await work()
      if(success) setNotice({error:false,text:success})
      return result
    } catch(error) {
      const details=error instanceof ApiError?error.details:undefined
      const detail=Array.isArray(details)?details.map(row=>'Row '+row.row+': '+row.message).join(' '):
        details&&typeof details==='object'&&'violations' in details&&Array.isArray(details.violations)?
          details.violations.slice(1,8).map(row=>row.message).join(' '):''
      setNotice({error:true,text:(error instanceof Error?error.message:'Request failed.')+(detail?' '+detail:'')})
    } finally {setPending(n=>n-1)}
  },[])
  const refresh=useCallback(()=>task(async()=>{setState(await api<State>('/state'))}),[task])
  useEffect(()=>{void refresh()},[refresh])
  useEffect(()=>{const listener=()=>setPage(pageFromHash());window.addEventListener('hashchange',listener);return()=>window.removeEventListener('hashchange',listener)},[])
  function navigate(target:Page) {
    window.location.hash=target.toLowerCase().replaceAll(' ','-')
    setPage(target);setMenu(false);setNotice(undefined)
    window.scrollTo({top:0})
  }
  const update:BaseProps['update']=async(path,data,method)=>{
    if(!state) throw new Error('Wedding is loading.')
    const request={...data,revision:state.revision}
    const next=await task(async()=>path==='/import'?(await api<{state:State}>(path,request,method)).state:
      api<State>(path,request,method),'Saved.')
    if (!next) throw new Error('Update failed.')
    setState(next); setResult(undefined)
    return next
  }
  function generate() {
    if (!state||pending) return
    navigate('Seating plan')
    void task(async()=>{
      const next=await api<{state:State;plan:Plan}>('/generate',{revision:state.revision})
      setState(next.state);setResult(next.plan)
    })
  }
  function applyState(next:State) {
    setState(next)
    setResult(undefined)
  }
  const props=state?{state,update,task}:undefined
  return <div className="app-shell">
    <aside className={'sidebar '+(menu?'expanded':'')}>
      <a className="brand" href="#overview" onClick={()=>navigate('Overview')}><span className="brand-icon" aria-hidden="true">✦</span>
        <span>Shaadi Seating<small>Wedding operations</small></span></a>
      <button className="menu-toggle" onClick={()=>setMenu(!menu)} aria-expanded={menu}>Menu</button>
      <nav aria-label="Organizer">{pages.map((item,i)=><div key={item.name}>
        {[0,6,9].includes(i)&&<div className="nav-label">{i===0?'Workspace':i===6?'Seating':'Tools'}</div>}
        <button aria-current={page===item.name?'page':undefined} onClick={()=>navigate(item.name)}><span aria-hidden="true">{item.icon}</span>{item.name}</button>
      </div>)}</nav>
      <div className="sidebar-foot"><span className="online-dot"/><span>Organizer workspace</span></div>
    </aside>
    <main>
      <header className="topbar"><div>Workspace <span aria-hidden="true">/</span> <strong>{page}</strong></div><a href="/find" target="_blank" rel="noreferrer">Guest finder <span aria-hidden="true">↗</span></a></header>
      <div className="content" aria-busy={pending>0}>
        {pending>0&&<p className="notice loading" role="status">Working…</p>}
        {notice&&<div className={'notice '+(notice.error?'error':'success')} role={notice.error?'alert':'status'}>{notice.text}<button aria-label="Dismiss message" onClick={()=>setNotice(undefined)}>×</button></div>}
        {!props&&!pending&&<Empty><button onClick={()=>void refresh()}>Retry loading wedding</button></Empty>}
        {props&&<>
          {page==='Overview'&&<Dashboard state={props.state} update={update} onGenerate={generate} onNavigate={navigate}/>}
          {page==='Guests'&&<Guests {...props}/>}
          {page==='Families & groups'&&<Groups {...props}/>}
          {page==='Relationships'&&<Relationships {...props}/>}
          {page==='Constraints'&&<Rules {...props}/>}
          {page==='Venue tables'&&<Tables {...props}/>}
          {page==='Seating plan'&&<Floor {...props} result={result} generate={generate} onState={applyState}/>}
          {page==='What-if'&&<Scenarios {...props} onState={applyState}/>}
          {page==='Version history'&&<Versions {...props}/>}
          {page==='Reports'&&<Reports {...props}/>}
          {page==='Assistant'&&<Assistant {...props} onState={applyState}/>}
        </>}
      </div>
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(location.pathname.startsWith('/find')?<Finder/>:<Organizer/>)
