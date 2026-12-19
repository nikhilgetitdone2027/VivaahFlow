import type { Guest, Group, Model, Relationship, Rule, Table } from '../domain/types.ts'
import { randomUUID } from 'node:crypto'

export function demo(): Model {
  const first = ['Aarav','Ananya','Kabir','Meera','Rajesh','Suresh','Nisha','Rohan','Ishaan','Diya']
  const last = ['Sharma','Kapoor','Mehta','Patel','Rao','Iyer','Singh','Shah','Bhat','Das']
  const branches = ['Delhi', 'Mumbai', 'Jaipur', 'Pune']
  const groups: Group[] = Array.from({ length: 40 }, (_, i) => ({
    id: 'f' + (i+1), name: last[i%10] + ' · ' + branches[Math.floor(i/10)], kind: 'Family'
  }))
  const guests: Guest[] = groups.flatMap((group, i) => first.map((name, j) => ({
    id: 'g' + (i*10+j+1), name: name + ' ' + last[i%10] + (i < 10 ? '' : ' (' + branches[Math.floor(i/10)] + ')'),
    token: randomUUID(), rsvp: i === 39 && j > 1 ? (j > 6 ? 'declined' : 'pending') : 'confirmed',
    category: j === 0 && i < 5 ? 'VIP' : j === 4 || j === 5 ? 'Elderly' : j === 8 || j === 9 ? 'Child' : 'Adult',
    groupId: group.id, contact: '', dietary: j === 3 ? 'Vegetarian' : '', accessible: i % 9 === 0 && j === 4,
    archived: false
  })))
  const tables: Table[] = groups.map((_, i) => ({
    id: 't' + (i+1), name: 'Table ' + String(i+1).padStart(2,'0'), capacity: 10, available: true,
    accessible: i % 5 === 0 || i % 5 === 4, zone: i < 10 ? 'Stage' : i < 20 ? 'Dining' : i < 30 ? 'Garden' : 'Entrance',
    x: i % 5, y: Math.floor(i/5)
  }))
  const relationships: Relationship[] = groups.flatMap((_, i) => [0, 1, 2].map(j => ({
    id: 'r' + (i*3+j+1), from: guests[i*10+j].id, to: guests[i*10+(j === 2 ? 8 : j+1)].id,
    type: ['Spouse / partner', 'Sibling', 'Parent / child'][j], directed: j === 2, weight: 4,
    visibility: 'organizer', note: ''
  })))
  relationships.push({ id:'r-conflict', from:'g5', to:'g6', type:'Conflict / avoid', directed:false,
    weight:10, visibility:'organizer', note:'Synthetic organizer-only conflict note.' })
  const rules: Rule[] = [
    { id:'c1', type:'apart', mode:'hard', guests:['g5','g6'], target:'', weight:10, active:true, label:'Keep Rajesh and Suresh Sharma at different tables', source:'manual' },
    ...groups.slice(0,20).map((_,i): Rule => ({ id:'c-together'+i, type:'together', mode:'hard',
      guests:[guests[i*10].id,guests[i*10+1].id], target:'', weight:10, active:true, label:'Seat partners together', source:'manual' })),
    ...guests.filter(g=>g.category==='VIP'||g.category==='Elderly').map((g): Rule => ({
      id:'c-zone'+g.id,type:'zone',mode:'soft',guests:[g.id], target:g.category==='VIP'?'Stage':'Dining',
      weight:g.category==='VIP'?8:3,active:true,label:g.category==='VIP'?'Near the stage':'Near dining',source:'manual'
    }))
  ]
  return { wedding:{name:'Ananya & Kabir', date:'2027-02-14', includePending:false, sample:true}, guests, groups, relationships, rules, tables }
}
