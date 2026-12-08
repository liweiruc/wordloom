import type { GameId } from './types'

/** Stars the pet adds when a run of right answers in a review reaches this length. */
export const runBonus = (run: number): number => (run === 5 ? 1 : run === 10 ? 3 : 0)

/** Stars it adds to a game for the round's longest run: what reaching that length paid in all. */
export const gameBonus = (bestRun: number): number =>
  (bestRun >= 5 ? runBonus(5) : 0) + (bestRun >= 10 ? runBonus(10) : 0)

/** 0–3 stars for a finished game: by score against the most it could have been, or for 60秒, by score. */
export function stars(game: GameId, r: { score: number; total: number }): number {
  if (game === 'sprint') return r.score >= 20 ? 3 : r.score >= 12 ? 2 : r.score >= 5 ? 1 : 0
  if (r.total === 0) return 0
  const ratio = r.score / r.total
  return ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.3 ? 1 : 0
}
