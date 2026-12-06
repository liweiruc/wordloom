import { describe, expect, it } from 'vitest'
import { openDatabase, type DB } from '../src/main/db/connection'
import { migrate, SCHEMA_VERSION } from '../src/main/db/migrations'
import { gamePool, recordGame } from '../src/main/fun/games'
import { seedWords } from './helpers'

const T0 = new Date(2026, 9, 25, 10, 0, 0).getTime()

function setup(): { db: DB; ids: Record<string, number> } {
  const db = openDatabase(':memory:')
  const ids = seedWords(db, { alpha: 2, bravo: 1, charlie: 1, delta: 1, echo: 1 }, T0)
  return { db, ids }
}

function study(db: DB, wordId: number, stability: number): void {
  db.prepare('UPDATE cards SET reps = 1, state = 2, stability = ? WHERE word_id = ?').run(
    stability,
    wordId
  )
}

describe('gamePool', () => {
  it('puts studied words first, then fills up with the rest', () => {
    const { db, ids } = setup()
    study(db, ids.charlie, 3)
    study(db, ids.echo, 40)

    const pool = gamePool(db, 10)
    expect(pool).toHaveLength(5)
    expect(new Set(pool.slice(0, 2).map((w) => w.headword))).toEqual(new Set(['charlie', 'echo']))
    expect(pool.slice(0, 2).every((w) => w.studied)).toBe(true)
    expect(pool.slice(2).every((w) => !w.studied)).toBe(true)

    expect(
      gamePool(db, 2)
        .map((w) => w.headword)
        .sort()
    ).toEqual(['charlie', 'echo'])
  })

  it('favours the shakier studied words', () => {
    const { db, ids } = setup()
    study(db, ids.charlie, 0.5)
    study(db, ids.echo, 300)
    // With the same draw for both, the lower stability always sorts first.
    expect(gamePool(db, 1, () => 0.5)[0].headword).toBe('charlie')
  })

  it('uses the first sense and its example', () => {
    const { db } = setup()
    const alpha = gamePool(db, 10).find((w) => w.headword === 'alpha')!
    expect(alpha).toMatchObject({
      defZh: 'alpha的意思1',
      exampleEn: 'Here is the alpha number 1.',
      cloze: ['alpha'],
      variants: []
    })
  })

  it('leaves out words without an entry and words with every card suspended', () => {
    const { db, ids } = setup()
    db.prepare("UPDATE words SET status = 'pending' WHERE id = ?").run(ids.bravo)
    db.prepare('UPDATE cards SET suspended = 1 WHERE word_id = ?').run(ids.delta)
    const words = gamePool(db, 10).map((w) => w.headword)
    expect(words.sort()).toEqual(['alpha', 'charlie', 'echo'])
  })
})

describe('recordGame', () => {
  it('keeps the round and leaves the schedule alone', () => {
    const { db, ids } = setup()
    study(db, ids.alpha, 5)
    const cards = db.prepare('SELECT * FROM cards ORDER BY id').all()

    recordGame(db, { game: 'listen', score: 8.4, total: 10, durationMs: 61234.5 }, T0)
    recordGame(db, { game: 'sprint', score: -3, total: 0, durationMs: 60000 }, T0 + 1)

    expect(db.prepare('SELECT game, score, total, duration_ms FROM game_rounds').all()).toEqual([
      { game: 'listen', score: 8, total: 10, duration_ms: 61235 },
      { game: 'sprint', score: 0, total: 0, duration_ms: 60000 }
    ])
    expect(db.prepare('SELECT * FROM cards ORDER BY id').all()).toEqual(cards)
    expect(db.prepare('SELECT COUNT(*) AS n FROM review_logs').get()).toEqual({ n: 0 })
  })

  it('refuses a game that does not exist', () => {
    const { db } = setup()
    expect(() =>
      recordGame(db, { game: 'chess' as never, score: 1, total: 1, durationMs: 1 }, T0)
    ).toThrow()
  })
})

describe('schema', () => {
  it('has the game and sticker tables at the latest version', () => {
    const db = openDatabase(':memory:')
    expect(db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]
    ).map((r) => r.name)
    expect(tables).toEqual(expect.arrayContaining(['game_rounds', 'badges']))
  })

  it('adds them to a database from before the games, keeping its words', () => {
    const { db } = setup()
    // Back to version 3, as on an iPad that last ran before the games existed.
    db.exec('DROP TABLE game_rounds; DROP TABLE badges')
    db.pragma('user_version = 3')
    const words = db.prepare('SELECT * FROM words ORDER BY id').all()

    migrate(db)
    expect(db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    expect(db.prepare('SELECT * FROM words ORDER BY id').all()).toEqual(words)
    recordGame(db, { game: 'match', score: 6, total: 6, durationMs: 1 }, T0)
    expect(db.prepare('SELECT COUNT(*) AS n FROM game_rounds').get()).toEqual({ n: 1 })
  })
})
