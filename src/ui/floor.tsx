import { useState } from 'react'
import { api, Card, Empty, fields, GuestSelect, guestName, liveGuests, PlanResult, Section, tableName } from './shared.tsx'
import type { BaseProps } from './shared.tsx'
import type { Plan, ScoreItem, State } from '../domain/types.ts'

export function Venue({state,compact=false,onSelect,selected,highlight,draft}:{state:State;compact?:boolean;onSelect:(id:string)=>void;selected?:string;highlight?:string;draft?:Plan}) {
  const maxX=Math.max(0,...state.tables.map(t=>t.x))
  const maxY=Math.max(0,...state.tables.map(t=>t.y))
  const split=Math.ceil((maxX+1)/2)
  const occupied=new Map<string,number>()
  for (const a of (draft??state.current?.plan)?.assignments??[]) occupied.set(a.tableId,(occupied.get(a.tableId)??0)+1)
  const locked=new Set(state.locks.map(a=>a.tableId))
  return <div className={'venue '+(compact?'compact':'')}>
    <div className="venue-landmarks"><span>Stage</span><span>Dining counters</span><span>Washrooms</span></div>
    <div className="venue-scroll"><div className="venue-floor" style={{gridTemplateColumns:'repeat('+((maxX+1)*2+1)+', minmax('+(compact?'19':'34')+'px, 1fr))',
      gridTemplateRows:'repeat('+(maxY+1)+',auto)'}}>
      <div className="aisle" style={{gridColumn:split*2+1,gridRow:'1 / '+(maxY+2)}} title="Main accessible aisle"/>
      {state.tables.map(t=><button type="button" key={t.id} style={{gridColumn:t.x*2+1+(t.x>=split?1:0)+' / span 2',gridRow:t.y+1}}
        onClick={()=>onSelect(t.id)} aria-label={t.name+', '+(occupied.get(t.id)??0)+' of '+t.capacity+' occupied'}
        aria-pressed={selected===t.id}
        className={'map-table '+(!t.available?'closed ':occupied.get(t.id)===t.capacity?'full ':'')+(t.accessible?'accessible ':'')+(highlight===t.id?'highlight ':'')+(locked.has(t.id)?'locked':'')}>
        <strong>{t.name.replace(/^Table\s*/,'T')}</strong>{!compact&&<small>{t.available?(occupied.get(t.id)??0)+' / '+t.capacity:'Closed'}</small>}
      </button>)}
    </div></div>
    <div className="venue-landmarks"><span>Entrance</span><span>Main accessible aisle</span><span>Exit</span></div>
    {!compact&&<div className="legend"><span><i className="legend-full"/> Full</span><span><i className="legend-open"/> Open</span><span><i className="legend-closed"/> Closed</span>
      <span><i className="legend-access"/> Accessible</span><span><i className="legend-lock"/> Has locked seats</span></div>}
  </div>
}

export function Floor({state,update,task,result,generate,onState}:BaseProps&{result?:Plan;generate:()=>void;onState:(state:State)=>void}) {
  const [selected,setSelected]=useState(state.tables[0]?.id??'')
  const [guestId,setGuest]=useState('')
  const [guestSearch,setGuestSearch]=useState('')
  const [action,setAction]=useState('move')
  const [detail,setDetail]=useState<{guest:string;assignment:{seat:number};table:{name:string;zone:string};hard:{label:string;status:string}[];preferences:ScoreItem[]}>()
  const [undo,setUndo]=useState<{id:string;after:string}>()
  const [redo,setRedo]=useState<{id:string;after:string}>()
  const [draft,setDraft]=useState<{revision:number;plan:Plan}>()
  const workingDraft=!state.current&&draft?.revision===state.revision?draft.plan:undefined
  const assignments=(workingDraft??state.current?.plan)?.assignments??[]
  const selectedTable=state.tables.find(t=>t.id===selected)
  const highlighted=assignments.find(a=>a.guestId===guestId)
  const tableSeats=assignments.filter(a=>a.tableId===selected).sort((a,b)=>a.seat-b.seat)
  function chooseGuest(id:string) {
    setGuest(id);setDetail(undefined)
    const seat=assignments.find(a=>a.guestId===id)
    if (seat) setSelected(seat.tableId)
  }
  function change(body:object) {
    if (workingDraft) {
      void task(async()=>{
        const next=await api<{state:State;plan:Plan}>('/manual',{...body,revision:state.revision,draft:workingDraft.assignments})
        if (next.state.current) {onState(next.state);setDraft(undefined)}
        else setDraft({revision:state.revision,plan:next.plan})
      })
      return
    }
    const before=state.current?.id
    void update('/manual',body).then(next=>{
      if (before&&next.current) {setUndo({id:before,after:next.current.id});setRedo(undefined)}
      setDetail(undefined)
    }).catch(()=>{})
  }
  function undoRedo(mode:'undo'|'redo') {
    const entry=mode==='undo'?undo:redo
    const old=state.current?.id
    if (!entry||old!==entry.after) return
    void update('/restore',{id:entry.id}).then(next=>{
      if (!next.current) return
      const other={id:old,after:next.current.id}
      if (mode==='undo') {setUndo(undefined);setRedo(other)}
      else {setRedo(undefined);setUndo(other)}
      setDetail(undefined)
    }).catch(()=>{})
  }
  return <>
    <Section title="Seating plan" description="Inspect the venue, generate assignments, and make validated seating edits."
      action={<button className="primary" onClick={()=>{setDraft(undefined);generate()}}>{state.current?'Regenerate seating':'Generate seating plan'}</button>}/>
    {(workingDraft??result??state.current?.plan)&&<Card title={workingDraft?'Manual draft':result&&result.status!=='valid'?'Candidate result':'Plan validation'}>
      <PlanResult plan={(workingDraft??result??state.current?.plan)!} state={state}/></Card>}
    {!state.current&&!workingDraft&&<Empty>Generate a seating plan, or <button onClick={()=>void task(async()=>{
      const plan=result?.status==='partial'&&!result.violations.length?result:await api<Plan>('/validate',{assignments:[]})
      setDraft({revision:state.revision,plan})
    })}>Start manual draft</button></Empty>}
    <div className="floor-layout"><Card title="Venue floor plan">
      <div className="toolbar"><label>Search by guest name<input type="search" value={guestSearch} onChange={event=>setGuestSearch(event.target.value)}/></label>
        <GuestSelect guests={liveGuests(state).filter(guest=>guest.id===guestId||guest.name.toLowerCase().includes(guestSearch.toLowerCase()))}
          value={guestId} onChange={chooseGuest} label="Locate a guest" required={false}/></div>
      <Venue state={state} draft={workingDraft} selected={selected} highlight={highlighted?.tableId} onSelect={setSelected}/>
    </Card><div className="stack"><Card title={selectedTable?.name??'Select a table'}>
      {selectedTable&&<><p>{selectedTable.zone} · {tableSeats.length}/{selectedTable.capacity} occupied
        {selectedTable.accessible?' · Accessible':''}{selectedTable.available?'':' · Closed'}</p>
      <ol className="seat-list">{Array.from({length:selectedTable.capacity},(_,index)=>{
        const a=tableSeats.find(seat=>seat.seat===index+1)
        const isLocked=state.locks.some(lock=>lock.guestId===a?.guestId)
        return <li key={index} className={a?.guestId===guestId?'picked':''}><span className="seat-no">{index+1}</span>{a?
          <button className="plain" onClick={()=>chooseGuest(a.guestId)}>{guestName(state,a.guestId)}{isLocked?' · Locked':''}</button>:<span className="muted">Available</span>}</li>
      })}</ol></>}
      {highlighted&&state.current&&<div className="actions"><button onClick={()=>void task(async()=>{
        setDetail(await api<typeof detail>('/explain/'+guestId))
      })}>Explain seat</button><button onClick={()=>change({action:state.locks.some(a=>a.guestId===guestId)?'unlock':'lock',guestId})}>
        {state.locks.some(a=>a.guestId===guestId)?'Unlock seat':'Lock seat'}</button></div>}
    </Card>
    {detail&&<Card title={'Why '+detail.guest+' sits here'}><p>{detail.table.name} · Seat {detail.assignment.seat} · {detail.table.zone}</p>
      <ul>{detail.hard.map((h,i)=><li key={i}>{h.label} · {h.status}</li>)}
      {detail.preferences.map(p=><li key={p.id}>{p.label} · {p.earned}/{p.possible}</li>)}</ul></Card>}
    </div></div>
    {(state.current||workingDraft)&&<Card title="Manual seating editor" action={<div className="actions">
      {workingDraft?<button onClick={()=>setDraft(undefined)}>Discard draft</button>:<>
        <button disabled={undo?.after!==state.current?.id} onClick={()=>undoRedo('undo')}>Undo</button>
        <button disabled={redo?.after!==state.current?.id} onClick={()=>undoRedo('redo')}>Redo</button></>}</div>}>
      <form className="form-grid" onSubmit={e=>{e.preventDefault();const form=fields(e);change({...form,action,guestId,seat:Number(form.seat)})}}>
        <label>Action<select value={action} onChange={e=>setAction(e.target.value)}>
          <option value="move">Assign or move guest</option><option value="swap">Swap guests</option><option value="group">Move a group</option></select></label>
        {action==='group'?<label>Group<select required name="groupId"><option value="">Select group</option>{state.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>:
          <GuestSelect guests={liveGuests(state)} value={guestId} onChange={chooseGuest}/>}
        {action==='swap'?<GuestSelect guests={liveGuests(state)} name="withGuestId" label="Swap with"/>:
          <label>Destination table<select name="tableId" required key={selected} defaultValue={selected}>{state.tables.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label>}
        {action==='move'&&<label>Seat number<input type="number" name="seat" min="1" max="40" required/></label>}
        <button className="primary">Validate and apply edit</button>
      </form>
      {highlighted&&<small>{guestName(state,guestId)} currently at {tableName(state,highlighted.tableId)}, seat {highlighted.seat}.</small>}
    </Card>}
  </>
}
