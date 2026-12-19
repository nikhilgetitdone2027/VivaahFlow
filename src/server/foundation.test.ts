import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from './store.ts'
test('SQLite initializes the synthetic wedding once and guards revision updates', () => {
  const db = openStore(':memory:')
  try {
    const state = db.state()
    assert.equal(state.guests.length,400)
    assert.equal(state.tables.length,40)
    assert.equal(new Set(state.guests.map(g=>g.token)).size,400)
    assert.equal(db.commit(0,state,[],'Demo update'),true)
    assert.equal(db.commit(0,state,[],'Stale update'),false)
    assert.equal(db.state().revision,1)
  } finally { db.close() }
})
