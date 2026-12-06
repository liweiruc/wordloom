import { describe, expect, it } from 'vitest'
import { openDatabase, type DB } from '../src/main/db/connection'
import { migrate, SCHEMA_VERSION } from '../src/main/db/migrations'
import { recordGame } from '../src/main/fun/games'
import { adoptPet, buyItem, equipItem, petView, renamePet, roundStars } from '../src/main/fun/pet'
import { GAME_STAR_ROUNDS, PET_WELCOME_STARS, type GameRound } from '../src/shared/types'
import { seedWords } from './helpers'

const HOUR = 3_600_000
const DAY = 24 * HOUR
// Midday, well inside a study day that starts at 4:00.
const NOW = new Date(2026, 10, 20, 12, 0, 0).getTime()
const ADOPTED = NOW - 2 * HOUR

function setup(): { db: DB; card: number } {
  const db = openDatabase(':memory:')
  const ids = seedWords(db, { alpha: 1, bravo: 1 }, NOW - 30 * DAY)
  const { id } = db.prepare('SELECT id FROM cards WHERE word_id = ?').get(ids.alpha) as {
    id: number
  }
  return { db, card: id }
}

function log(db: DB, cardId: number, at: number, outcome: string): void {
  db.prepare(
    `INSERT INTO review_logs (card_id, word_id, reviewed_at, rating, outcome, state_before, card_before,
       stability, difficulty, scheduled_days, elapsed_days)
     VALUES (?, (SELECT word_id FROM cards WHERE id = ?), ?, 3, ?, 2, '{}', 1, 5, 1, 0)`
  ).run(cardId, cardId, at, outcome)
}

const view = (db: DB, now = NOW): ReturnType<typeof petView> => petView(db, 4, now)
const listen = (score: number): GameRound => ({ game: 'listen', score, total: 10, durationMs: 1 })

describe('the pet', () => {
  it('is not there until adopted, and only one can be', () => {
    const { db } = setup()
    expect(view(db).pet).toBeNull()
    adoptPet(db, 'cat', '  小咪 ', ADOPTED)
    expect(view(db).pet).toMatchObject({ species: 'cat', name: '小咪', equipped: {} })
    expect(() => adoptPet(db, 'dog', '旺财', ADOPTED)).toThrow()
  })

  it('needs a real name, not too long', () => {
    const { db } = setup()
    expect(() => adoptPet(db, 'cat', '   ', ADOPTED)).toThrow()
    expect(() => adoptPet(db, 'cat', '一二三四五六七八九十一二三', ADOPTED)).toThrow()
    expect(() => adoptPet(db, 'dragon' as never, '龙', ADOPTED)).toThrow()
    adoptPet(db, 'fox', '一二三四五六七八九十一二', ADOPTED)
    renamePet(db, 'Foxy')
    expect(view(db).pet?.name).toBe('Foxy')
  })

  it('is asleep until something is studied today', () => {
    const { db, card } = setup()
    adoptPet(db, 'cat', '小咪', ADOPTED)
    log(db, card, NOW - DAY, 'correct')
    expect(view(db).studiedToday).toBe(false)
    log(db, card, NOW - HOUR, 'wrong')
    expect(view(db).studiedToday).toBe(true)
  })
})

describe('stars', () => {
  it('start with the welcome stars and count typed answers right since adoption', () => {
    const { db, card } = setup()
    log(db, card, ADOPTED - HOUR, 'correct') // before the pet: does not count
    adoptPet(db, 'cat', '小咪', ADOPTED)
    log(db, card, NOW - 50 * 60_000, 'correct')
    log(db, card, NOW - 40 * 60_000, 'correct')
    log(db, card, NOW - 30 * 60_000, 'known')
    log(db, card, NOW - 20 * 60_000, 'typo')
    expect(view(db).stars).toEqual({
      balance: PET_WELCOME_STARS + 2,
      today: 2,
      gameRoundsLeft: GAME_STAR_ROUNDS
    })
  })

  it('pay for the first rounds of games each day only', () => {
    const { db } = setup()
    adoptPet(db, 'cat', '小咪', ADOPTED - DAY)
    // Yesterday: six perfect rounds, five of them pay 3 each.
    for (let i = 0; i < 6; i++) recordGame(db, listen(10), NOW - DAY + i * 1000)
    // Today: one round of 7/10 (2 stars) and one of 2/10 (none).
    recordGame(db, listen(7), NOW - 2000)
    recordGame(db, listen(2), NOW - 1000)
    const v = view(db)
    expect(v.stars.balance).toBe(PET_WELCOME_STARS + 15 + 2)
    expect(v.stars.today).toBe(2)
    expect(v.stars.gameRoundsLeft).toBe(GAME_STAR_ROUNDS - 2)
  })

  it('tell a finished round what it added', () => {
    const { db } = setup()
    expect(roundStars(db, listen(10), 4, NOW)).toBe(0) // no pet yet
    adoptPet(db, 'cat', '小咪', ADOPTED)
    for (let i = 1; i <= GAME_STAR_ROUNDS + 1; i++) {
      recordGame(db, listen(10), NOW + i)
      expect(roundStars(db, listen(10), 4, NOW + i)).toBe(i <= GAME_STAR_ROUNDS ? 3 : 0)
    }
  })
})

describe('the shop', () => {
  it('sells an item once, for its price, and puts it on', () => {
    const { db } = setup()
    adoptPet(db, 'cat', '小咪', ADOPTED)
    buyItem(db, 'bow', 4, NOW)
    const v = view(db)
    expect(v.stars.balance).toBe(PET_WELCOME_STARS - 15)
    expect(v.owned).toEqual(['bow'])
    expect(v.pet?.equipped).toEqual({ hat: 'bow' })
    expect(() => buyItem(db, 'bow', 4, NOW)).toThrow()
    expect(() => buyItem(db, 'unicorn', 4, NOW)).toThrow()
  })

  it('refuses what the stars do not cover, and anything before there is a pet', () => {
    const { db } = setup()
    expect(() => buyItem(db, 'lollipop', 4, NOW)).toThrow()
    adoptPet(db, 'cat', '小咪', ADOPTED)
    expect(() => buyItem(db, 'crown', 4, NOW)).toThrow()
    expect(view(db).owned).toEqual([])
  })

  it('swaps and takes off owned items in their own slot only', () => {
    const { db } = setup()
    adoptPet(db, 'cat', '小咪', ADOPTED)
    buyItem(db, 'lollipop', 4, NOW)
    expect(() => equipItem(db, 'hat', 'lollipop')).toThrow()
    expect(() => equipItem(db, 'hat', 'bow')).toThrow() // not bought
    equipItem(db, 'hand', null)
    expect(view(db).pet?.equipped).toEqual({})
    equipItem(db, 'hand', 'lollipop')
    expect(view(db).pet?.equipped).toEqual({ hand: 'lollipop' })
  })

  it('never shows a negative balance after undone answers, and stops buying then', () => {
    const { db, card } = setup()
    adoptPet(db, 'cat', '小咪', ADOPTED)
    for (let i = 0; i < 5; i++) log(db, card, NOW - HOUR + i, 'correct')
    buyItem(db, 'bow', 4, NOW) // 25 - 15 = 10
    buyItem(db, 'lollipop', 4, NOW) // 0
    db.exec('DELETE FROM review_logs') // the five answers undone
    expect(view(db).stars.balance).toBe(0)
    expect(() => buyItem(db, 'balloon', 4, NOW)).toThrow()
  })
})

describe('migration 5', () => {
  it('adds the pet to a database from before it, keeping its words', () => {
    const { db } = setup()
    db.exec('DROP TABLE pet; DROP TABLE pet_items')
    db.pragma('user_version = 4')
    const words = db.prepare('SELECT * FROM words ORDER BY id').all()
    migrate(db)
    expect(db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    expect(db.prepare('SELECT * FROM words ORDER BY id').all()).toEqual(words)
    adoptPet(db, 'panda', '团团', ADOPTED)
    expect(view(db).pet?.species).toBe('panda')
  })
})
