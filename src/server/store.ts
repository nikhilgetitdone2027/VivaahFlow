import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { demo } from './seed.ts'
import type { Assignment, Model, Plan, State, Version } from '../domain/types.ts'

export function openStore(path: string, seedDemo = true) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS wedding (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL,
      model TEXT NOT NULL, locks TEXT NOT NULL, current TEXT);
    CREATE TABLE IF NOT EXISTS history (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit (seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, event TEXT NOT NULL, details TEXT NOT NULL);
    PRAGMA user_version=1;`)
  if (!db.prepare('SELECT id FROM wedding WHERE id=1').get()) {
    const model: Model=seedDemo?demo():{wedding:{name:'Wedding',date:new Date().toISOString().slice(0,10),
      includePending:false,sample:false},guests:[],groups:[],relationships:[],rules:[],tables:[]}
    db.prepare("INSERT OR IGNORE INTO wedding VALUES (1,0,?,'[]',NULL)").run(JSON.stringify(model))
  }
  const version = (id: string): Version | null => {
    const row = db.prepare('SELECT payload FROM history WHERE id=?').get(id)
    return row ? JSON.parse(String(row.payload)) : null
  }
  function state(): State {
    const row = db.prepare('SELECT * FROM wedding WHERE id=1').get()!
    const model: Model = JSON.parse(String(row.model))
    return { ...model, revision:Number(row.revision), locks:JSON.parse(String(row.locks)),
      current: row.current ? version(String(row.current)) : null,
      history: db.prepare(`SELECT id, json_extract(payload,'$.name') AS name, json_extract(payload,'$.reason') AS reason,
        json_extract(payload,'$.createdAt') AS createdAt FROM history ORDER BY seq DESC`).all() as State['history'] }
  }

  function commit(revision: number, model: Model, locks: Assignment[], event: string, plan?: Plan, name?: string) {
    if (plan && plan.status !== 'valid') throw new Error('Only a valid plan can be activated.')
    db.exec('BEGIN IMMEDIATE')
    try {
      const row = db.prepare('SELECT revision FROM wedding WHERE id=1').get()!
      if (row.revision !== revision) {
        db.exec('ROLLBACK')
        return false
      }
      let id = null
      const createdAt = new Date().toISOString()
      if (plan) {
        id = randomUUID()
        const entry: Version = { id, createdAt, name: name || event, reason:event, plan, locks }
        db.prepare('INSERT INTO history(id,payload) VALUES (?,?)').run(id,JSON.stringify(entry))
      }
      const { wedding, guests, groups, relationships, rules, tables } = model
      db.prepare('UPDATE wedding SET revision=revision+1, model=?, locks=?, current=? WHERE id=1')
        .run(JSON.stringify({wedding,guests,groups,relationships,rules,tables}),JSON.stringify(locks),id)
      db.prepare('INSERT INTO audit(at,event,details) VALUES (?,?,?)').run(createdAt,event,JSON.stringify({revision:revision+1,versionId:id}))
      db.exec('COMMIT')
      return true
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  return { state, version, commit, close: () => db.close() }
}
