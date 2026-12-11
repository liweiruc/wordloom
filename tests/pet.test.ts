import { describe, expect, it } from 'vitest'
import { openDatabase, type DB } from '../src/main/db/connection'
import { migrate, SCHEMA_VERSION } from '../src/main/db/migrations'
import { DEFAULT_SETTINGS } from '../src/main/db/settings'
import { recordGame } from '../src/main/fun/games'
import {
  adoptPet,
  answerBonus,
  buyItem,
  openGift,
  paintPet,
  petView,
  renamePet,
  roundStars,
  wearItems
} from '../src/main/fun/pet'
import { buildDailyQueue } from '../src/main/srs/queue'
import { makeScheduler } from '../src/main/srs/scheduler'
import { StudySession } from '../src/main/srs/session'
import { gameBonus, runBonus } from '../src/shared/stars'
import {
  GAME_STAR_ROUNDS,
  GIFT_STARS,
  PET_ITEMS,
  PET_SETS,
  PET_WELCOME_STARS,
  type AnswerResult,
  type GameRound
} from '../src/shared/types'
import { dropFun, seedWords } from './helpers'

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

/** This many right answers, each worth a star. */
function getRich(db: DB, card: number, stars: number): void {
  for (let i = 0; i < stars; i++) log(db, card, NOW - HOUR + i, 'correct')
}

const view = (db: DB, now = NOW): ReturnType<typeof petView> => petView(db, 4, now)
const listen = (score: number, bestRun = 0): GameRound => ({
  game: 'listen',
  score,
  total: 10,
  bestRun,
  durationMs: 1
})

describe('the pet', () => {
  it('is not there until adopted, and only one can be', () => {
    const { db } = setup()
    expect(view(db).pet).toBeNull()
    adoptPet(db, 'sky', '  泡泡 ', ADOPTED)
    expect(view(db).pet).toMatchObject({ tone: 'sky', name: '泡泡', wearing: [] })
    expect(() => adoptPet(db, 'milk', '团子', ADOPTED)).toThrow()
  })

  it('needs a real name, not too long, and a colour there is', () => {
    const { db } = setup()
    expect(() => adoptPet(db, 'milk', '   ', ADOPTED)).toThrow()
    expect(() => adoptPet(db, 'milk', '一二三四五六七八九十一二三', ADOPTED)).toThrow()
    expect(() => adoptPet(db, 'plaid' as never, '龙', ADOPTED)).toThrow()
    adoptPet(db, 'milk', '一二三四五六七八九十一二', ADOPTED)
    renamePet(db, 'Bubo')
    paintPet(db, 'peach')
    expect(view(db).pet).toMatchObject({ name: 'Bubo', tone: 'peach' })
    expect(() => paintPet(db, 'plaid' as never)).toThrow()
  })

  it('is asleep until something is studied today', () => {
    const { db, card } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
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
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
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

  it('pay for the first rounds of games each day only, their runs included', () => {
    const { db } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED - DAY)
    // Yesterday: six perfect rounds, five of them pay 3 each and 4 for ten in a row.
    for (let i = 0; i < 6; i++) recordGame(db, listen(10, 10), NOW - DAY + i * 1000)
    // Today: one round of 7/10 (2 stars, and 1 for five in a row) and one of 2/10 (none).
    recordGame(db, listen(7, 6), NOW - 2000)
    recordGame(db, listen(2, 1), NOW - 1000)
    const v = view(db)
    expect(v.stars.balance).toBe(PET_WELCOME_STARS + 5 * 7 + 3)
    expect(v.stars.today).toBe(3)
    expect(v.stars.gameRoundsLeft).toBe(GAME_STAR_ROUNDS - 2)
  })

  it('tell a finished round what it added', () => {
    const { db } = setup()
    expect(roundStars(db, listen(10, 10), 4, NOW)).toBe(0) // no pet yet
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    for (let i = 1; i <= GAME_STAR_ROUNDS + 1; i++) {
      recordGame(db, listen(10, 10), NOW + i)
      expect(roundStars(db, listen(10, 10), 4, NOW + i)).toBe(i <= GAME_STAR_ROUNDS ? 7 : 0)
    }
  })

  it('come extra with runs of 5 and 10', () => {
    expect([1, 4, 5, 6, 9, 10, 11, 15].map(runBonus)).toEqual([0, 0, 1, 0, 0, 3, 0, 0])
    expect([0, 4, 5, 9, 10, 30].map(gameBonus)).toEqual([0, 0, 1, 1, 4, 4])
  })
})

describe('extra stars for an answer', () => {
  const none = { run: 0, comeback: 0 }
  const bonus = (db: DB, card: number, run = 1): ReturnType<typeof answerBonus> =>
    answerBonus(db, card, run, 4, NOW)

  it('need a pet', () => {
    const { db, card } = setup()
    log(db, card, NOW - DAY, 'wrong')
    expect(bonus(db, card, 5)).toEqual(none)
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    expect(bonus(db, card, 5)).toEqual({ run: 1, comeback: 1 })
  })

  it('reward a word missed the last day it was asked, even if it was right later that day', () => {
    const { db, card } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    expect(bonus(db, card)).toEqual(none) // never asked
    log(db, card, NOW - 3 * DAY, 'gave_up')
    log(db, card, NOW - 3 * DAY + HOUR, 'correct')
    expect(bonus(db, card).comeback).toBe(1)
    log(db, card, NOW - 2 * DAY, 'correct')
    expect(bonus(db, card)).toEqual(none) // the last time went well
    log(db, card, NOW - DAY, 'typo')
    expect(bonus(db, card)).toEqual(none) // nearly right is not a miss
  })

  it('do not reward missing a word and getting it right the same day', () => {
    const { db, card } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    log(db, card, NOW - DAY, 'wrong')
    log(db, card, NOW - HOUR, 'wrong')
    expect(bonus(db, card)).toEqual(none)
  })

  it('are saved with the answer, and go when it is undone', () => {
    const db = openDatabase(':memory:')
    const words = ['one', 'two', 'three', 'four', 'five', 'six']
    seedWords(db, Object.fromEntries(words.map((w) => [w, 1])), NOW - 30 * DAY)
    db.exec(`UPDATE cards SET state = 2, reps = 1, stability = 5, difficulty = 5,
      last_review = ${NOW - 6 * DAY}, due = ${NOW - DAY}`)
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    const settings = DEFAULT_SETTINGS.study
    const scheduler = makeScheduler(settings)
    const { entries } = buildDailyQueue(db, scheduler, settings, NOW)
    const session = new StudySession({ db, scheduler, settings, now: () => NOW }, entries)

    const answerRight = (): AnswerResult => {
      const step = session.step()
      if (step.kind !== 'cloze') throw new Error(`expected a card, got ${step.kind}`)
      const result = session.answer({
        cardId: step.card.cardId,
        input: step.card.headword,
        hintsUsed: 0,
        durationMs: 1,
        gaveUp: false
      })
      session.rate(3)
      return result
    }
    const bonuses = Array.from({ length: 5 }, () => answerRight().bonus.run)
    expect(bonuses).toEqual([0, 0, 0, 0, 1])
    expect(view(db).stars.today).toBe(6)

    session.undo()
    expect(view(db).stars.today).toBe(4)
    // The run is as it was, so answering again earns the same again.
    expect(answerRight().bonus.run).toBe(1)
    expect(view(db).stars.today).toBe(6)
  })
})

describe('the present', () => {
  it('can be opened once a study day, after studying', () => {
    const { db, card } = setup()
    expect(() => openGift(db, 4, NOW)).toThrow() // no pet
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    expect(view(db).giftReady).toBe(false)
    expect(() => openGift(db, 4, NOW)).toThrow() // nothing studied
    log(db, card, NOW - HOUR, 'wrong')
    expect(view(db).giftReady).toBe(true)

    expect(openGift(db, 4, NOW, () => 0)).toBe(GIFT_STARS.min)
    expect(view(db).giftReady).toBe(false)
    expect(view(db).stars).toMatchObject({
      balance: PET_WELCOME_STARS + GIFT_STARS.min,
      today: GIFT_STARS.min
    })
    expect(() => openGift(db, 4, NOW + HOUR)).toThrow()

    // 3:00 at night is still the same study day; 5:00 is the next.
    const night = new Date(2026, 10, 21, 3).getTime()
    expect(() => openGift(db, 4, night)).toThrow()
    const morning = night + 2 * HOUR
    expect(view(db, morning).giftReady).toBe(false)
    log(db, card, morning, 'correct')
    expect(openGift(db, 4, morning, () => 0.999)).toBe(GIFT_STARS.max)
  })
})

describe('the wardrobe', () => {
  it('sells an item once, for its price, and puts it on', () => {
    const { db, card } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    getRich(db, card, 200)
    buyItem(db, 'bow', 4, NOW)
    const v = view(db)
    expect(v.stars.balance).toBe(PET_WELCOME_STARS + 200 - 150)
    expect(v.owned).toEqual(['bow'])
    expect(v.pet?.wearing).toEqual(['bow'])
    expect(() => buyItem(db, 'bow', 4, NOW)).toThrow()
    expect(() => buyItem(db, 'unicorn' as never, 4, NOW)).toThrow()
  })

  it('refuses what the stars do not cover, and anything before there is a pet', () => {
    const { db } = setup()
    expect(() => buyItem(db, 'cushion', 4, NOW)).toThrow()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    expect(() => buyItem(db, 'cape', 4, NOW)).toThrow()
    expect(view(db).owned).toEqual([])
  })

  it('swaps what is in the same place, and keeps the rest on', () => {
    const { db, card } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    getRich(db, card, 1500)
    for (const id of ['beanie', 'glasses', 'bow', 'umbrella', 'strawhat'] as const) {
      buyItem(db, id, 4, NOW)
    }
    expect(view(db).pet?.wearing.sort()).toEqual(['bow', 'glasses', 'strawhat', 'umbrella'])
    expect(view(db).owned).toContain('beanie')
  })

  it('wears exactly what it is told, of its own things, one to a place', () => {
    const { db, card } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    getRich(db, card, 1000)
    for (const id of PET_SETS.home) buyItem(db, id, 4, NOW)
    buyItem(db, 'starband', 4, NOW)
    wearItems(db, [...PET_SETS.home])
    expect(view(db).pet?.wearing.sort()).toEqual([...PET_SETS.home].sort())
    expect(() => wearItems(db, ['beanie', 'starband'])).toThrow()
    expect(() => wearItems(db, ['cape'])).toThrow() // not bought
    expect(view(db).pet?.wearing).toHaveLength(3)
    wearItems(db, [])
    expect(view(db).pet?.wearing).toEqual([])
  })

  it('has sets that can be worn whole', () => {
    for (const set of Object.values(PET_SETS)) {
      const slots = set.map((id) => PET_ITEMS.find((i) => i.id === id)?.slot)
      expect(new Set(slots).size).toBe(set.length)
    }
  })

  it('never shows a negative balance after undone answers, and stops buying then', () => {
    const { db, card } = setup()
    adoptPet(db, 'milk', 'Bubo', ADOPTED)
    getRich(db, card, 280)
    buyItem(db, 'bow', 4, NOW) // 300 - 150 = 150
    buyItem(db, 'cushion', 4, NOW) // 0
    db.exec('DELETE FROM review_logs') // the answers undone
    expect(view(db).stars.balance).toBe(0)
    expect(() => buyItem(db, 'beanie', 4, NOW)).toThrow()
  })
})

describe('migrations 5 and 6', () => {
  it('add the pet to a database from before it, keeping its words', () => {
    const { db } = setup()
    dropFun(db)
    db.pragma('user_version = 3')
    const words = db.prepare('SELECT * FROM words ORDER BY id').all()
    migrate(db)
    expect(db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    expect(db.prepare('SELECT * FROM words ORDER BY id').all()).toEqual(words)
    adoptPet(db, 'peach', '团团', ADOPTED)
    expect(view(db).pet?.tone).toBe('peach')
  })

  it('turn an old animal into Bubo: same name, all its stars back, its history kept', () => {
    const { db, card } = setup()
    for (let i = 0; i < 30; i++) log(db, card, NOW - HOUR + i, 'correct')
    // The pet's tables as version 5 had them, with a dressed cat.
    db.exec(`
      ALTER TABLE pet RENAME COLUMN tone TO species;
      ALTER TABLE review_logs DROP COLUMN bonus;
      ALTER TABLE game_rounds DROP COLUMN best_run;
      DROP TABLE pet_gifts;
      INSERT INTO pet (id, species, name, equipped, created_at)
        VALUES (1, 'cat', '小咪', '{"hat":"top-hat","face":"glasses"}', ${ADOPTED});
      INSERT INTO pet_items (item, price, bought_at)
        VALUES ('top-hat', 30, ${NOW}), ('glasses', 15, ${NOW});
      INSERT INTO game_rounds (game, score, total, duration_ms, played_at)
        VALUES ('listen', 10, 10, 1, ${NOW - 1000});
    `)
    db.pragma('user_version = 5')
    migrate(db)
    const v = view(db)
    expect(v.pet).toEqual({ tone: 'milk', name: '小咪', wearing: [], createdAt: ADOPTED })
    expect(v.owned).toEqual([])
    expect(v.stars.balance).toBe(PET_WELCOME_STARS + 30 + 3)
    expect(v.stars.gameRoundsLeft).toBe(GAME_STAR_ROUNDS - 1)
  })
})
