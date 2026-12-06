import { stars } from '../../shared/stars'
import {
  GAME_STAR_ROUNDS,
  PET_ITEMS,
  PET_SLOTS,
  PET_SPECIES,
  PET_WELCOME_STARS,
  type GameId,
  type PetSlot,
  type PetSpecies,
  type PetView
} from '../../shared/types'
import type { DB } from '../db/types'
import { dayWindow } from '../srs/queue'
import { dayKey } from '../stats/dashboard'

// The pet and its stars. Stars are never stored: they are worked out from what is already
// recorded since the pet arrived (typed answers right in review_logs, game_rounds), less what
// has been bought. History from before the pet does not count, so the shop is not bought out
// on the first day.

interface PetRow {
  species: PetSpecies
  name: string
  equipped: string
  created_at: number
}

const MAX_NAME = 12

function loadPet(db: DB): PetRow | undefined {
  return db.prepare('SELECT species, name, equipped, created_at FROM pet WHERE id = 1').get() as
    PetRow | undefined
}

function parseEquipped(json: string): Partial<Record<PetSlot, string>> {
  try {
    const value = JSON.parse(json) as unknown
    return value && typeof value === 'object' ? (value as Partial<Record<PetSlot, string>>) : {}
  } catch {
    return {}
  }
}

const count = (db: DB, sql: string, ...params: unknown[]): number =>
  (db.prepare(sql).get(...params) as { n: number | null }).n ?? 0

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
    "SELECT COUNT(*) AS n FROM review_logs WHERE outcome = 'correct' AND reviewed_at >= ?"
  let total = PET_WELCOME_STARS + count(db, answers, since)
  let today = count(db, answers, todayStart)

  // Only the first GAME_STAR_ROUNDS rounds of each study day pay.
  const rounds = db
    .prepare(
      'SELECT game, score, total, played_at FROM game_rounds WHERE played_at >= ? ORDER BY played_at, id'
    )
    .all(since) as { game: GameId; score: number; total: number; played_at: number }[]
  const perDay = new Map<string, number>()
  const todayKey = dayKey(now, dayStartHour)
  for (const r of rounds) {
    const key = dayKey(r.played_at, dayStartHour)
    const nth = (perDay.get(key) ?? 0) + 1
    perDay.set(key, nth)
    if (nth > GAME_STAR_ROUNDS) continue
    const earned = stars(r.game, r)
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

export function petView(db: DB, dayStartHour: number, now: number): PetView {
  const pet = loadPet(db)
  const studiedToday =
    count(
      db,
      'SELECT COUNT(*) AS n FROM review_logs WHERE reviewed_at >= ?',
      dayWindow(now, dayStartHour).start
    ) > 0
  if (!pet) {
    return {
      pet: null,
      stars: { balance: 0, today: 0, gameRoundsLeft: GAME_STAR_ROUNDS },
      owned: [],
      studiedToday
    }
  }
  const e = earnings(db, pet.created_at, dayStartHour, now)
  const owned = (
    db.prepare('SELECT item FROM pet_items ORDER BY bought_at').all() as { item: string }[]
  ).map((r) => r.item)
  return {
    pet: {
      species: pet.species,
      name: pet.name,
      equipped: parseEquipped(pet.equipped),
      createdAt: pet.created_at
    },
    stars: {
      balance: Math.max(0, e.total - spent(db)),
      today: e.today,
      gameRoundsLeft: Math.max(0, GAME_STAR_ROUNDS - e.roundsToday)
    },
    owned,
    studiedToday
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

export function adoptPet(db: DB, species: PetSpecies, name: string, now: number): void {
  if (!PET_SPECIES.includes(species)) throw new Error('没有这种小精灵。')
  const clean = checkName(name)
  if (loadPet(db)) throw new Error('已经有一只小精灵了。')
  db.prepare('INSERT INTO pet (id, species, name, created_at) VALUES (1, ?, ?, ?)').run(
    species,
    clean,
    now
  )
}

export function renamePet(db: DB, name: string): void {
  requirePet(db)
  db.prepare('UPDATE pet SET name = ? WHERE id = 1').run(checkName(name))
}

function setEquipped(db: DB, equipped: Partial<Record<PetSlot, string>>): void {
  db.prepare('UPDATE pet SET equipped = ? WHERE id = 1').run(JSON.stringify(equipped))
}

/** Buys an item with stars and puts it on straight away. */
export function buyItem(db: DB, itemId: string, dayStartHour: number, now: number): void {
  const item = PET_ITEMS.find((i) => i.id === itemId)
  if (!item) throw new Error('商店里没有这个东西。')
  db.transaction(() => {
    const pet = requirePet(db)
    if (db.prepare('SELECT 1 FROM pet_items WHERE item = ?').get(itemId)) {
      throw new Error('这个已经买过了。')
    }
    if (balance(db, pet, dayStartHour, now) < item.price) throw new Error('星星还不够。')
    db.prepare('INSERT INTO pet_items (item, price, bought_at) VALUES (?, ?, ?)').run(
      itemId,
      item.price,
      now
    )
    setEquipped(db, { ...parseEquipped(pet.equipped), [item.slot]: itemId })
  })()
}

/** Puts an owned item on, or with null takes off whatever is in that slot. */
export function equipItem(db: DB, slot: PetSlot, itemId: string | null): void {
  if (!PET_SLOTS.includes(slot)) throw new Error('没有这个位置。')
  const pet = requirePet(db)
  const equipped = parseEquipped(pet.equipped)
  if (itemId === null) {
    delete equipped[slot]
  } else {
    const item = PET_ITEMS.find((i) => i.id === itemId)
    if (!item || item.slot !== slot) throw new Error('这个东西不能放在这里。')
    if (!db.prepare('SELECT 1 FROM pet_items WHERE item = ?').get(itemId)) {
      throw new Error('还没有买这个。')
    }
    equipped[slot] = itemId
  }
  setEquipped(db, equipped)
}

/**
 * The stars a game round just saved in game_rounds added: its stars, if there is a pet and the
 * round is among the first GAME_STAR_ROUNDS of the study day since the pet arrived.
 */
export function roundStars(
  db: DB,
  round: { game: GameId; score: number; total: number },
  dayStartHour: number,
  now: number
): number {
  const pet = loadPet(db)
  if (!pet) return 0
  const since = Math.max(pet.created_at, dayWindow(now, dayStartHour).start)
  const played = count(db, 'SELECT COUNT(*) AS n FROM game_rounds WHERE played_at >= ?', since)
  return played <= GAME_STAR_ROUNDS ? stars(round.game, round) : 0
}
