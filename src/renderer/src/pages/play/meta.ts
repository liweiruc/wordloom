import type { GameId, GameWord } from '../../../../shared/types'

export interface GameMeta {
  id: GameId
  emoji: string
  /** Chinese, translated with t() where shown. */
  name: string
  desc: string
  /** How many words to ask the library for. */
  poolSize: number
  /** Fewer usable words than this and the game asks the child to study some first. */
  minWords: number
  /** The words this game can use. */
  usable(words: GameWord[]): GameWord[]
}

/** A single word of plain letters, short enough to unscramble. */
export const scrambleable = (w: GameWord): boolean => /^[a-z]{3,10}$/i.test(w.headword)

/** One word per Chinese meaning, so a meaning never fits two words. */
export function distinctMeanings(words: GameWord[]): GameWord[] {
  const seen = new Set<string>()
  return words.filter((w) => {
    const key = w.defZh.trim()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const GAMES: GameMeta[] = [
  {
    id: 'listen',
    emoji: '🎧',
    name: '听写',
    desc: '听发音，拼出单词',
    poolSize: 10,
    minWords: 4,
    usable: (words) => words
  },
  {
    id: 'match',
    emoji: '🧩',
    name: '配对',
    desc: '把英文和中文意思连起来',
    poolSize: 12,
    minWords: 4,
    usable: (words) => distinctMeanings(words).slice(0, 6)
  },
  {
    id: 'scramble',
    emoji: '🔤',
    name: '拼字母',
    desc: '把打乱的字母排回原样',
    poolSize: 40,
    minWords: 4,
    usable: (words) => words.filter(scrambleable).slice(0, 8)
  },
  {
    id: 'sprint',
    emoji: '⏱️',
    name: '60秒挑战',
    desc: '60 秒内认出尽量多的词',
    poolSize: 60,
    minWords: 4,
    usable: distinctMeanings
  }
]

export function gameMeta(id: string | undefined): GameMeta | undefined {
  return GAMES.find((g) => g.id === id)
}

export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** What a game reports when it ends. */
export interface GameResult {
  score: number
  /** The most it could have scored; 0 when there is no ceiling (60秒). */
  total: number
  /** Words the child got wrong, shown again at the end. */
  missed: GameWord[]
}

/** 0–3 stars for a result. */
export function stars(game: GameId, r: GameResult): number {
  if (game === 'sprint') return r.score >= 20 ? 3 : r.score >= 12 ? 2 : r.score >= 5 ? 1 : 0
  if (r.total === 0) return 0
  const ratio = r.score / r.total
  return ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.3 ? 1 : 0
}
