import { gameBonus, runBonus, stars } from '../../shared/stars'
import {
  GAME_STAR_ROUNDS,
  GIFT_STARS,
  PET_ITEMS,
  PET_TONES,
  PET_WELCOME_STARS,
  type AnswerBonus,
  type GameRound,
  type PetItem,
  type PetItemId,
  type PetSlot,
  type PetTone,
  type PetView
} from '../../shared/types'
import type { DB } from '../db/types'
import { dayWindow } from '../srs/queue'
import { dayKey } from '../stats/dashboard'

// The pet and its stars. Stars are never stored: they are worked out from what is already
// recorded since the pet arrived (typed answers right in review_logs, with the extra ones each
// brought; game_rounds; the presents opened), less what has been bought. History from before the pet does not count, so the shop is not bought out
// on the first day.

interface PetRow {
  tone: PetTone
  name: string
  equipped: string
  created_at: number
}

const MAX_NAME = 12

function loadPet(db: DB): PetRow | undefined {
  return db.prepare('SELECT tone, name, equipped, created_at FROM pet WHERE id = 1').get() as
    PetRow | undefined
}

type Outfit = Partial<Record<PetSlot, PetItemId>>

function parseOutfit(json: string): Outfit {
  try {
    const value = JSON.parse(json) as unknown
    return value && typeof value === 'object' ? (value as Outfit) : {}
  } catch {
    return {}
  }
}

function findItem(id: PetItemId): PetItem {
  const item = PET_ITEMS.find((i) => i.id === id)
  if (!item) throw new Error('商店里没有这个东西。')
  return item
}

const count = (db: DB, sql: string, ...params: unknown[]): number =>
  (db.prepare(sql).get(...params) as { n: number | null }).n ?? 0

type RoundScore = Pick<GameRound, 'game' | 'score' | 'total' | 'bestRun'>

const roundWorth = (r: RoundScore): number => stars(r.game, r) + gameBonus(r.bestRun)

interface Earnings {
  /** Everything earned since the pet arrived, the welcome stars included. */
  total: number
  /** Earned this study day, without the welcome stars. */
  today: number
  /** Game rounds played this study day since the pet arrived. */
  roundsToday: number
}

function earnings(db: DB, since: number, dayStartHour: number, now: number): Earnings {
  const todayStart = Math.max(since, dayWindow(now, dayStartHour).start)
  const answers =
    "SELECT COUNT(*) + SUM(bonus) AS n FROM review_logs WHERE outcome = 'correct' AND reviewed_at >= ?"
  const gifts = 'SELECT SUM(stars) AS n FROM pet_gifts WHERE opened_at >= ?'
  let total = PET_WELCOME_STARS + count(db, answers, since) + count(db, gifts, since)
  let today = count(db, answers, todayStart) + count(db, gifts, todayStart)

  // Only the first GAME_STAR_ROUNDS rounds of each study day pay.
  const rounds = db
    .prepare(
      `SELECT game, score, total, best_run AS bestRun, played_at AS playedAt
       FROM game_rounds WHERE played_at >= ? ORDER BY played_at, id`
    )
    .all(since) as (RoundScore & { playedAt: number })[]
  const perDay = new Map<string, number>()
  const todayKey = dayKey(now, dayStartHour)
  for (const r of rounds) {
    const key = dayKey(r.playedAt, dayStartHour)
    const nth = (perDay.get(key) ?? 0) + 1
    perDay.set(key, nth)
    if (nth > GAME_STAR_ROUNDS) continue
    const earned = roundWorth(r)
    total += earned
    if (key === todayKey) today += earned
  }
  return { total, today, roundsToday: perDay.get(todayKey) ?? 0 }
}

function spent(db: DB): number {
  return count(db, 'SELECT SUM(price) AS n FROM pet_items')
}

/** Stars there are to spend; below 0 only when undone answers had paid for something. */
function balance(db: DB, pet: PetRow, dayStartHour: number, now: number): number {
  return earnings(db, pet.created_at, dayStartHour, now).total - spent(db)
}

function studiedToday(db: DB, dayStartHour: number, now: number): boolean {
  const { start } = dayWindow(now, dayStartHour)
  return count(db, 'SELECT COUNT(*) AS n FROM review_logs WHERE reviewed_at >= ?', start) > 0
}

function giftOpened(db: DB, dayStartHour: number, now: number): boolean {
  const day = dayKey(now, dayStartHour)
  return db.prepare('SELECT 1 FROM pet_gifts WHERE day = ?').get(day) !== undefined
}

export function petView(db: DB, dayStartHour: number, now: number): PetView {
  const pet = loadPet(db)
  const studied = studiedToday(db, dayStartHour, now)
  if (!pet) {
    return {
      pet: null,
      stars: { balance: 0, today: 0, gameRoundsLeft: GAME_STAR_ROUNDS },
      owned: [],
      studiedToday: studied,
      giftReady: false
    }
  }
  const e = earnings(db, pet.created_at, dayStartHour, now)
  const owned = (
    db.prepare('SELECT item FROM pet_items ORDER BY bought_at').all() as { item: PetItemId }[]
  ).map((r) => r.item)
  return {
    pet: {
      tone: pet.tone,
      name: pet.name,
      wearing: Object.values(parseOutfit(pet.equipped)),
      createdAt: pet.created_at
    },
    stars: {
      balance: Math.max(0, e.total - spent(db)),
      today: e.today,
      gameRoundsLeft: Math.max(0, GAME_STAR_ROUNDS - e.roundsToday)
    },
    owned,
    studiedToday: studied,
    giftReady: studied && !giftOpened(db, dayStartHour, now)
  }
}

function checkName(name: string): string {
  const clean = name.trim()
  if (!clean) throw new Error('给小精灵起个名字吧。')
  if ([...clean].length > MAX_NAME) throw new Error('名字太长了，最多 12 个字。')
  return clean
}

function requirePet(db: DB): PetRow {
  const pet = loadPet(db)
  if (!pet) throw new Error('还没有领养小精灵。')
  return pet
}

function checkTone(tone: PetTone): PetTone {
  if (!PET_TONES.includes(tone)) throw new Error('没有这种颜色。')
  return tone
}

export function adoptPet(db: DB, tone: PetTone, name: string, now: number): void {
  const clean = checkName(name)
  if (loadPet(db)) throw new Error('已经有一只小精灵了。')
  db.prepare('INSERT INTO pet (id, tone, name, created_at) VALUES (1, ?, ?, ?)').run(
    checkTone(tone),
    clean,
    now
  )
}

export function renamePet(db: DB, name: string): void {
  requirePet(db)
  db.prepare('UPDATE pet SET name = ? WHERE id = 1').run(checkName(name))
}

export function paintPet(db: DB, tone: PetTone): void {
  requirePet(db)
  db.prepare('UPDATE pet SET tone = ? WHERE id = 1').run(checkTone(tone))
}

function saveOutfit(db: DB, outfit: Outfit): void {
  db.prepare('UPDATE pet SET equipped = ? WHERE id = 1').run(JSON.stringify(outfit))
}

const owns = (db: DB, id: PetItemId): boolean =>
  db.prepare('SELECT 1 FROM pet_items WHERE item = ?').get(id) !== undefined

/** Buys an item with stars and puts it on straight away. */
export function buyItem(db: DB, id: PetItemId, dayStartHour: number, now: number): void {
  const item = findItem(id)
  db.transaction(() => {
    const pet = requirePet(db)
    if (owns(db, id)) throw new Error('这个已经买过了。')
    if (balance(db, pet, dayStartHour, now) < item.price) throw new Error('星星还不够。')
    db.prepare('INSERT INTO pet_items (item, price, bought_at) VALUES (?, ?, ?)').run(
      id,
      item.price,
      now
    )
    saveOutfit(db, { ...parseOutfit(pet.equipped), [item.slot]: id })
  })()
}

/** Puts on exactly these things, which must be its own, one to a place. */
export function wearItems(db: DB, ids: PetItemId[]): void {
  requirePet(db)
  const outfit: Outfit = {}
  for (const id of ids) {
    const { slot } = findItem(id)
    if (!owns(db, id)) throw new Error('还没有买这个。')
    if (outfit[slot]) throw new Error('一个位置只能戴一样东西。')
    outfit[slot] = id
  }
  saveOutfit(db, outfit)
}

/** Opens the day's present: a few stars, once a study day, after studying. */
export function openGift(
  db: DB,
  dayStartHour: number,
  now: number,
  random: () => number = Math.random
): number {
  return db.transaction(() => {
    requirePet(db)
    if (!studiedToday(db, dayStartHour, now)) throw new Error('先复习一下，才有礼物。')
    if (giftOpened(db, dayStartHour, now)) throw new Error('今天的礼物已经打开过了。')
    const { min, max } = GIFT_STARS
    const amount = min + Math.floor(random() * (max - min + 1))
    db.prepare('INSERT INTO pet_gifts (day, stars, opened_at) VALUES (?, ?, ?)').run(
      dayKey(now, dayStartHour),
      amount,
      now
    )
    return amount
  })()
}

/**
 * The extra stars a right answer brings. `run` is the length of the run it makes. A comeback is
 * the first answer today to a card that was missed on the last day it was asked; missing it
 * and getting it right the same day is not one, or a wrong answer would pay.
 */
export function answerBonus(
  db: DB,
  cardId: number,
  run: number,
  dayStartHour: number,
  now: number
): AnswerBonus {
  if (!loadPet(db)) return { run: 0, comeback: 0 }
  const last = count(db, 'SELECT MAX(reviewed_at) AS n FROM review_logs WHERE card_id = ?', cardId)
  const lastDay = dayWindow(last, dayStartHour)
  const missed =
    last > 0 &&
    last < dayWindow(now, dayStartHour).start &&
    count(
      db,
      `SELECT COUNT(*) AS n FROM review_logs
       WHERE card_id = ? AND reviewed_at >= ? AND outcome IN ('wrong', 'gave_up')`,
      cardId,
      lastDay.start
    ) > 0
  return { run: runBonus(run), comeback: missed ? 1 : 0 }
}

/**
 * The stars a game round just saved in game_rounds added: its stars, if there is a pet and the
 * round is among the first GAME_STAR_ROUNDS of the study day since the pet arrived.
 */
export function roundStars(db: DB, round: RoundScore, dayStartHour: number, now: number): number {
  const pet = loadPet(db)
  if (!pet) return 0
  const since = Math.max(pet.created_at, dayWindow(now, dayStartHour).start)
  const played = count(db, 'SELECT COUNT(*) AS n FROM game_rounds WHERE played_at >= ?', since)
  return played <= GAME_STAR_ROUNDS ? roundWorth(round) : 0
}
