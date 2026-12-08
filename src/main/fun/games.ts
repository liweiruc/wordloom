import { GAME_IDS, type GameRound, type GameWord } from '../../shared/types'
import type { DB } from '../db/types'
import { parseCloze, parseVariants } from '../library/words'

interface PoolRow {
  word_id: number
  headword: string
  variants: string
  def_en: string
  def_zh: string
  en: string | null
  cloze: string | null
  /** The lowest stability among the word's studied cards; null when none has been studied. */
  stability: number | null
}

/**
 * Words for a game, in random order. Words already studied come first, and among them the
 * shakier ones (lower stability) tend to come earlier; words not studied yet only fill up
 * what is left. Only words with a finished entry and a card still in rotation take part.
 */
export function gamePool(db: DB, count: number, random: () => number = Math.random): GameWord[] {
  const rows = db
    .prepare(
      `SELECT w.id AS word_id, w.headword, w.variants, s.def_en, s.def_zh, e.en, e.cloze,
         (SELECT MIN(c.stability) FROM cards c WHERE c.word_id = w.id AND c.reps > 0) AS stability
       FROM words w
       JOIN senses s ON s.id = (SELECT id FROM senses WHERE word_id = w.id ORDER BY ord LIMIT 1)
       LEFT JOIN examples e ON e.id = (SELECT id FROM examples WHERE sense_id = s.id ORDER BY ord LIMIT 1)
       WHERE w.status = 'ready'
         AND EXISTS (SELECT 1 FROM cards c WHERE c.word_id = w.id AND c.suspended = 0)`
    )
    .all() as PoolRow[]

  // A random key scaled up with stability: a well-known word sorts later on average.
  const keyed = rows.map((row) => ({
    row,
    studied: row.stability !== null,
    key: random() * Math.log2(2 + (row.stability ?? 0))
  }))
  keyed.sort((a, b) => Number(b.studied) - Number(a.studied) || a.key - b.key)

  return keyed.slice(0, Math.max(0, count)).map(({ row, studied }) => ({
    wordId: row.word_id,
    headword: row.headword,
    variants: parseVariants(row.variants),
    defEn: row.def_en,
    defZh: row.def_zh,
    exampleEn: row.en ?? '',
    cloze: row.cloze ? parseCloze(row.cloze) : [],
    studied
  }))
}

const count = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0

export function recordGame(db: DB, round: GameRound, now: number): void {
  if (!GAME_IDS.includes(round.game)) throw new Error('没有这个游戏。')
  db.prepare(
    `INSERT INTO game_rounds (game, score, total, best_run, duration_ms, played_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    round.game,
    count(round.score),
    count(round.total),
    count(round.bestRun),
    count(round.durationMs),
    now
  )
}
