import { BADGE_IDS, MATURE_DAYS, type BadgeBook, type BadgeId } from '../../shared/types'
import type { DB } from '../db/types'
import { computeStreak } from '../stats/dashboard'

// Stickers are worked out from what is already recorded (review_logs, cards, game_rounds),
// so studying done before they existed counts too. Each one is a number reaching a target.

interface Metrics {
  reviews: number
  wordsStudied: number
  wordsMastered: number
  streak: number
  bestCombo: number
  comebacks: number
  earlyReviews: number
  games: number
  listenPerfect: number
  matchPerfect: number
  scramblePerfect: number
  sprintBest: number
}

const RULES: Record<BadgeId, [keyof Metrics, number]> = {
  'first-review': ['reviews', 1],
  'words-10': ['wordsStudied', 10],
  'words-50': ['wordsStudied', 50],
  'words-100': ['wordsStudied', 100],
  'words-300': ['wordsStudied', 300],
  'mastered-1': ['wordsMastered', 1],
  'mastered-10': ['wordsMastered', 10],
  'mastered-50': ['wordsMastered', 50],
  'streak-3': ['streak', 3],
  'streak-7': ['streak', 7],
  'streak-30': ['streak', 30],
  'combo-10': ['bestCombo', 10],
  'combo-25': ['bestCombo', 25],
  comeback: ['comebacks', 1],
  'early-bird': ['earlyReviews', 1],
  'game-first': ['games', 1],
  'games-20': ['games', 20],
  'listen-perfect': ['listenPerfect', 1],
  'match-perfect': ['matchPerfect', 1],
  'scramble-perfect': ['scramblePerfect', 1],
  'sprint-20': ['sprintBest', 20]
}

const count = (db: DB, sql: string, ...params: unknown[]): number =>
  (db.prepare(sql).get(...params) as { n: number | null }).n ?? 0

/** The longest run of typed answers right in a row, ever. "I know this" neither adds nor breaks. */
function longestRun(db: DB): number {
  const rows = db.prepare('SELECT outcome FROM review_logs ORDER BY reviewed_at, id').all() as {
    outcome: string
  }[]
  let run = 0
  let best = 0
  for (const { outcome } of rows) {
    if (outcome === 'known') continue
    run = outcome === 'correct' ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

function perfectRounds(db: DB, game: string, minTotal: number): number {
  return count(
    db,
    'SELECT COUNT(*) AS n FROM game_rounds WHERE game = ? AND total >= ? AND score >= total',
    game,
    minTotal
  )
}

function metrics(db: DB, dayStartHour: number, now: number): Metrics {
  return {
    reviews: count(db, 'SELECT COUNT(*) AS n FROM review_logs'),
    wordsStudied: count(db, 'SELECT COUNT(DISTINCT word_id) AS n FROM cards WHERE reps > 0'),
    wordsMastered: count(
      db,
      'SELECT COUNT(DISTINCT word_id) AS n FROM cards WHERE state = 2 AND stability >= ?',
      MATURE_DAYS
    ),
    streak: computeStreak(db, dayStartHour, now),
    bestCombo: longestRun(db),
    comebacks: count(
      db,
      "SELECT COUNT(*) AS n FROM review_logs WHERE state_before = 3 AND outcome = 'correct'"
    ),
    // Between 5 and 8 in the morning, by the device's clock.
    earlyReviews: count(
      db,
      `SELECT COUNT(*) AS n FROM review_logs
       WHERE strftime('%H', reviewed_at / 1000, 'unixepoch', 'localtime') BETWEEN '05' AND '07'`
    ),
    games: count(db, 'SELECT COUNT(*) AS n FROM game_rounds'),
    listenPerfect: perfectRounds(db, 'listen', 5),
    matchPerfect: perfectRounds(db, 'match', 4),
    scramblePerfect: perfectRounds(db, 'scramble', 4),
    sprintBest: count(db, "SELECT MAX(score) AS n FROM game_rounds WHERE game = 'sprint'")
  }
}

/**
 * Every sticker and how far along it is. Stickers whose target has been reached are saved as
 * earned; they stay earned even if, say, the answer that earned one is undone.
 */
export function checkBadges(db: DB, dayStartHour: number, now: number): BadgeBook {
  const m = metrics(db, dayStartHour, now)
  const earned = new Map(
    (
      db.prepare('SELECT id, earned_at FROM badges').all() as { id: string; earned_at: number }[]
    ).map((r) => [r.id, r.earned_at])
  )
  const insert = db.prepare('INSERT OR IGNORE INTO badges (id, earned_at) VALUES (?, ?)')
  const newlyEarned: BadgeId[] = []
  const badges = BADGE_IDS.map((id) => {
    const [metric, need] = RULES[id]
    const have = Math.min(m[metric], need)
    let earnedAt = earned.get(id) ?? null
    if (earnedAt === null && have >= need) {
      insert.run(id, now)
      earnedAt = now
      newlyEarned.push(id)
    }
    return { id, earnedAt, have: earnedAt !== null ? need : have, need }
  })
  return { badges, newlyEarned }
}
