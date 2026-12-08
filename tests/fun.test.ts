import { describe, expect, it } from 'vitest'
import { openDatabase, type DB } from '../src/main/db/connection'
import { migrate, SCHEMA_VERSION } from '../src/main/db/migrations'
import { checkBadges } from '../src/main/fun/badges'
import { gamePool, recordGame } from '../src/main/fun/games'
import type { BadgeBook, BadgeId } from '../src/shared/types'
import { dropFun, seedWords } from './helpers'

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

    recordGame(db, { game: 'listen', score: 8.4, total: 10, bestRun: 0, durationMs: 61234.5 }, T0)
    recordGame(db, { game: 'sprint', score: -3, total: 0, bestRun: 0, durationMs: 60000 }, T0 + 1)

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
      recordGame(db, { game: 'chess' as never, score: 1, total: 1, bestRun: 0, durationMs: 1 }, T0)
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
    dropFun(db)
    db.pragma('user_version = 3')
    const words = db.prepare('SELECT * FROM words ORDER BY id').all()

    migrate(db)
    expect(db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    expect(db.prepare('SELECT * FROM words ORDER BY id').all()).toEqual(words)
    recordGame(db, { game: 'match', score: 6, total: 6, bestRun: 0, durationMs: 1 }, T0)
    expect(db.prepare('SELECT COUNT(*) AS n FROM game_rounds').get()).toEqual({ n: 1 })
  })
})

describe('checkBadges', () => {
  const HOUR = 3_600_000
  // Midday, well inside a study day that starts at 4:00.
  const NOW = new Date(2026, 10, 20, 12, 0, 0).getTime()

  function cardOf(db: DB, wordId: number): number {
    return (
      db.prepare('SELECT id FROM cards WHERE word_id = ? LIMIT 1').get(wordId) as { id: number }
    ).id
  }

  function log(db: DB, cardId: number, at: number, outcome: string, stateBefore = 2): void {
    const wordId = (
      db.prepare('SELECT word_id FROM cards WHERE id = ?').get(cardId) as {
        word_id: number
      }
    ).word_id
    db.prepare(
      `INSERT INTO review_logs (card_id, word_id, reviewed_at, rating, outcome, state_before, card_before,
         stability, difficulty, scheduled_days, elapsed_days)
       VALUES (?, ?, ?, 3, ?, ?, '{}', 1, 5, 1, 0)`
    ).run(cardId, wordId, at, outcome, stateBefore)
  }

  const earned = (book: BadgeBook): BadgeId[] =>
    book.badges.filter((b) => b.earnedAt !== null).map((b) => b.id)
  const status = (book: BadgeBook, id: BadgeId): BadgeBook['badges'][number] =>
    book.badges.find((b) => b.id === id)!

  it('starts with every sticker as a goal', () => {
    const { db } = setup()
    const book = checkBadges(db, 4, NOW)
    expect(earned(book)).toEqual([])
    expect(book.newlyEarned).toEqual([])
    expect(status(book, 'words-10')).toMatchObject({ have: 0, need: 10, earnedAt: null })
  })

  it('celebrates a sticker once, and keeps it after the answer that earned it is undone', () => {
    const { db, ids } = setup()
    log(db, cardOf(db, ids.alpha), NOW - HOUR, 'correct')
    const first = checkBadges(db, 4, NOW)
    expect(first.newlyEarned).toEqual(['first-review'])
    expect(status(first, 'first-review').earnedAt).toBe(NOW)

    const again = checkBadges(db, 4, NOW + 1000)
    expect(again.newlyEarned).toEqual([])
    expect(status(again, 'first-review').earnedAt).toBe(NOW)

    db.exec('DELETE FROM review_logs')
    expect(earned(checkBadges(db, 4, NOW + 2000))).toContain('first-review')
  })

  it('counts the longest run of right answers, skipping "I know this" and broken by a miss', () => {
    const { db, ids } = setup()
    const card = cardOf(db, ids.alpha)
    let at = NOW - 10 * HOUR
    const answer = (outcome: string): void => log(db, card, (at += 1000), outcome)
    for (let i = 0; i < 9; i++) answer('correct')
    answer('typo')
    for (let i = 0; i < 5; i++) answer('correct')
    answer('known')
    for (let i = 0; i < 4; i++) answer('correct')
    let book = checkBadges(db, 4, NOW)
    expect(status(book, 'combo-10')).toMatchObject({ have: 9, earnedAt: null })

    answer('correct')
    book = checkBadges(db, 4, NOW)
    expect(book.newlyEarned).toContain('combo-10')
  })

  it('counts words studied and words mastered', () => {
    const { db, ids } = setup()
    study(db, ids.alpha, 2)
    study(db, ids.bravo, 30)
    const book = checkBadges(db, 4, NOW)
    expect(status(book, 'words-10')).toMatchObject({ have: 2, need: 10 })
    expect(earned(book)).toContain('mastered-1')
    expect(status(book, 'mastered-10')).toMatchObject({ have: 1 })
  })

  it('knows a streak, a comeback and an early start', () => {
    const { db, ids } = setup()
    const card = cardOf(db, ids.alpha)
    const day = (n: number, hour: number): number => new Date(2026, 10, 20 - n, hour, 30).getTime()
    log(db, card, day(2, 18), 'correct')
    log(db, card, day(1, 6), 'correct')
    log(db, card, day(0, 9), 'correct', 3)
    const book = checkBadges(db, 4, NOW)
    expect(earned(book)).toEqual(
      expect.arrayContaining(['streak-3', 'comeback', 'early-bird', 'first-review'])
    )
    expect(earned(book)).not.toContain('streak-7')
    expect(status(book, 'streak-7')).toMatchObject({ have: 3, need: 7 })
  })

  it('rewards games: the first one, perfect rounds and a fast minute', () => {
    const { db } = setup()
    recordGame(db, { game: 'listen', score: 4, total: 4, bestRun: 0, durationMs: 1 }, NOW)
    let book = checkBadges(db, 4, NOW)
    expect(book.newlyEarned).toEqual(['game-first'])

    recordGame(db, { game: 'listen', score: 10, total: 10, bestRun: 0, durationMs: 1 }, NOW)
    recordGame(db, { game: 'match', score: 5, total: 6, bestRun: 0, durationMs: 1 }, NOW)
    recordGame(db, { game: 'sprint', score: 21, total: 0, bestRun: 0, durationMs: 60_000 }, NOW)
    book = checkBadges(db, 4, NOW)
    expect(book.newlyEarned.sort()).toEqual(['listen-perfect', 'sprint-20'])
    expect(status(book, 'games-20')).toMatchObject({ have: 4, need: 20 })
  })
})
