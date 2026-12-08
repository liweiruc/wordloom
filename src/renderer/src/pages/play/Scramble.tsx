import { Delete, Volume2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { GameWord } from '../../../../shared/types'
import { Button, Kbd } from '../../components/ui'
import { t } from '../../lib/i18n'
import { speak } from '../../lib/speech'
import type { GameProps } from './Game'
import { shuffle } from './meta'

const TRIES = 2

interface Tile {
  id: number
  ch: string
}

/** The word's letters in an order that is not already the word, where that can be done. */
function scramble(word: string): Tile[] {
  const tiles = [...word.toLowerCase()].map((ch, id) => ({ id, ch }))
  for (let i = 0; i < 10; i++) {
    const mixed = shuffle(tiles)
    if (mixed.map((x) => x.ch).join('') !== word.toLowerCase()) return mixed
  }
  return shuffle(tiles)
}

type Status = 'asking' | 'right' | 'revealed'

/** 🔤 拼字母: the Chinese meaning as the clue, the word's letters shuffled; tap them in order. */
export function Scramble({ words, display, sfx, report, onFinish }: GameProps): React.JSX.Element {
  const [index, setIndex] = useState(0)
  const word = words[index]
  const [tiles, setTiles] = useState(() => scramble(words[0].headword))
  const [placed, setPlaced] = useState<Tile[]>([])
  const [tries, setTries] = useState(0)
  const [status, setStatus] = useState<Status>('asking')
  const [shake, setShake] = useState(false)
  const [score, setScore] = useState(0)
  const missed = useRef<GameWord[]>([])
  const target = word.headword.toLowerCase()
  const settled = status !== 'asking'

  const check = (all: Tile[]): void => {
    if (all.map((x) => x.ch).join('') === target) {
      setScore((n) => n + 1)
      setStatus('right')
      sfx('correct')
      report('right')
      speak(word.headword, display)
      return
    }
    const used = tries + 1
    setTries(used)
    setShake(true)
    setTimeout(() => setShake(false), 300)
    if (used >= TRIES) {
      missed.current.push(word)
      setStatus('revealed')
      sfx('wrong')
      report('wrong')
      speak(word.headword, display)
    } else {
      sfx('wrong')
      report('retry')
      // The letters go back to be tried again.
      setTimeout(() => setPlaced([]), 400)
    }
  }

  const place = (tile: Tile): void => {
    if (settled || placed.some((p) => p.id === tile.id) || placed.length >= target.length) return
    sfx('tap')
    const all = [...placed, tile]
    setPlaced(all)
    if (all.length === target.length) check(all)
  }

  const back = (): void => {
    if (settled || placed.length === 0 || placed.length >= target.length) return
    setPlaced(placed.slice(0, -1))
  }

  const next = (): void => {
    if (index + 1 >= words.length) {
      onFinish({ score, total: words.length, missed: missed.current })
      return
    }
    setIndex(index + 1)
    setTiles(scramble(words[index + 1].headword))
    setPlaced([])
    setTries(0)
    setStatus('asking')
  }

  // Typing works too: a letter takes the first free tile with it, Backspace takes one back.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  useLayoutEffect(() => {
    onKey.current = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (settled) {
        if (e.key === 'Enter') {
          e.preventDefault()
          next()
        }
        return
      }
      if (e.key === 'Backspace') {
        e.preventDefault()
        back()
        return
      }
      const ch = e.key.toLowerCase()
      if (ch.length !== 1) return
      const free = tiles.find((x) => x.ch === ch && !placed.some((p) => p.id === x.id))
      if (free) {
        e.preventDefault()
        place(free)
      }
    }
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent): void => onKey.current(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const slots = settled ? [...target].map((ch, id) => ({ id, ch })) : placed

  return (
    <div className="animate-fade-in text-center">
      <div className="text-sm text-ink-3 tabular">
        {t('第 {n} / {total} 个', { n: index + 1, total: words.length })} ·{' '}
        {t('得分 {n}', { n: score })}
      </div>

      <p className="mt-6 text-2xl leading-snug">{word.defZh}</p>
      <Button
        variant="ghost"
        className="mt-2"
        icon={<Volume2 size={16} />}
        onClick={() => speak(word.headword, display)}
      >
        {t('听一听')}
      </Button>

      {/* The answer, one slot per letter. */}
      <div className={`mt-8 flex flex-wrap justify-center gap-2 ${shake ? 'animate-shake' : ''}`}>
        {[...target].map((_, i) => {
          const tile = slots[i]
          const tone =
            status === 'right'
              ? 'border-transparent bg-good-bg text-good-ink'
              : status === 'revealed'
                ? 'border-transparent bg-bad-bg text-bad-ink'
                : tile
                  ? 'border-accent bg-accent-soft text-accent-text'
                  : 'border-dashed border-[var(--border)]'
          return (
            <div
              key={i}
              className={`flex h-14 w-12 items-center justify-center rounded-xl border-2 text-3xl font-semibold ${tone} ${
                tile ? 'animate-pop' : ''
              }`}
            >
              {tile?.ch ?? ''}
            </div>
          )
        })}
      </div>

      {/* The letters to choose from. */}
      {!settled && (
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {tiles.map((tile) => {
            const used = placed.some((p) => p.id === tile.id)
            return (
              <button
                key={tile.id}
                type="button"
                disabled={used}
                onClick={() => place(tile)}
                className="h-16 w-14 cursor-pointer rounded-xl border-2 border-[var(--border)] bg-surface text-3xl! font-semibold! shadow-sm transition hover:-translate-y-0.5 hover:bg-surface-2 active:scale-95 disabled:cursor-default disabled:opacity-20 disabled:shadow-none disabled:hover:translate-y-0"
              >
                {tile.ch}
              </button>
            )
          })}
        </div>
      )}

      <div className="mt-8 flex justify-center gap-3">
        {settled ? (
          <Button key="next" size="lg" variant="primary" onClick={next}>
            {index + 1 >= words.length ? t('看结果') : t('下一个')}
            <Kbd>Enter</Kbd>
          </Button>
        ) : (
          <Button
            key="back"
            size="lg"
            variant="ghost"
            icon={<Delete size={18} />}
            onClick={back}
            disabled={placed.length === 0}
          >
            {t('退一格')}
          </Button>
        )}
      </div>
      {status === 'asking' && tries > 0 && <p className="mt-3 text-warn-ink">{t('再试一次！')}</p>}
    </div>
  )
}
