export type RSVP = 'confirmed' | 'pending' | 'declined'
export type Category = 'Adult' | 'Child' | 'Elderly' | 'VIP'
export type Zone = 'Stage' | 'Dining' | 'Entrance' | 'Garden'
export type RuleType = 'together' | 'apart' | 'zone' | 'table' | 'near' | 'avoidZone'
export interface Metadata { id: string; createdAt?: string; updatedAt?: string }
export interface Guest extends Metadata {
  name: string; token: string; rsvp: RSVP; category: Category; groupId: string
  contact: string; dietary: string; accessible: boolean; archived: boolean
}
export interface Group extends Metadata { name: string; kind: 'Family' | 'Friends' | 'Work' | 'Other' }
export interface Relationship extends Metadata { from: string; to: string; type: string; directed: boolean; weight: number; note: string; visibility: 'organizer' }
export interface Rule extends Metadata { type: RuleType; mode: 'hard' | 'soft'; guests: string[]; target: string; weight: number; active: boolean; label: string; source: 'manual' | 'imported' | 'assistant' | 'scenario' }
export interface Table extends Metadata { name: string; capacity: number; available: boolean; accessible: boolean; zone: Zone; x: number; y: number }
export interface Wedding { name: string; date: string; includePending: boolean; sample: boolean }
export interface Assignment { guestId: string; tableId: string; seat: number }
export interface Model { wedding: Wedding; guests: Guest[]; groups: Group[]; relationships: Relationship[]; rules: Rule[]; tables: Table[] }
export interface Violation { code: string; message: string; guests?: string[] }
export interface ScoreItem { id: string; label: string; guests: string[]; earned: number; possible: number; detail: string }
export interface Plan {
  status: 'valid' | 'partial' | 'infeasible'; assignments: Assignment[]; unassigned: string[]
  violations: Violation[]; warnings: string[]; score: { earned: number; possible: number; items: ScoreItem[] }
  meta: { seed: number; iterations: number; runtimeMs: number; algorithm: string }
}
export interface Version { id: string; name: string; reason: string; createdAt: string; plan: Plan; locks: Assignment[] }
export interface State extends Model { revision: number; current: Version | null; history: Omit<Version, 'plan' | 'locks'>[]; locks: Assignment[] }
export const zones: Zone[] = ['Stage', 'Dining', 'Entrance', 'Garden']
export const categories: Category[] = ['Adult', 'Child', 'Elderly', 'VIP']
export const relationshipTypes = ['Parent / child', 'Spouse / partner', 'Sibling', 'Grandparent / grandchild', 'Cousin', 'Uncle / aunt / niece / nephew', 'Friend', 'Affinity', 'Conflict / avoid', 'Custom']
export const eligible = (model: Model) => model.guests.filter(guest => !guest.archived &&
  (guest.rsvp === 'confirmed' || guest.rsvp === 'pending' && model.wedding.includePending))
