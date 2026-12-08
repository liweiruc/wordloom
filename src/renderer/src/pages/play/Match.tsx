import { useRef, useState } from 'react'
import type { GameWord } from '../../../../shared/types'
import { t } from '../../lib/i18n'
import { speak } from '../../lib/speech'
import type { GameProps } from './Game'
import { shuffle } from './meta'

type Side = 'en' | 'zh'

interface Pick {
  side: Side
  wordId: number
}

/**
 * 🧩 配对: English words on one side, Chinese meanings on the other; tap one of each that go
 * together. Score is the pairs less the mistakes.
 */
export function Match({ words, display, sfx, report, onFinish }: GameProps): React.JSX.Element {
  const [english] = useState(() => shuffle(words))
  const [chinese] = useState(() => shuffle(words))
  const [picked, setPicked] = useState<Pick | null>(null)
  const [matched, setMatched] = useState<Set<number>>(() => new Set())
  const [wrong, setWrong] = useState<Pick[]>([])
  const [mistakes, setMistakes] = useState(0)
  const missed = useRef(new Map<number, GameWord>())

  const tap = (side: Side, word: GameWord): void => {
    if (matched.has(word.wordId) || wrong.length > 0) return
    if (side === 'en') speak(word.headword, display)
    if (!picked || picked.side === side) {
      sfx('tap')
      setPicked({ side, wordId: word.wordId })
      return
    }
    if (picked.wordId === word.wordId) {
      const next = new Set(matched).add(word.wordId)
      setMatched(next)
      setPicked(null)
      sfx('correct')
      report('right')
      if (next.size === words.length) {
        const score = Math.max(0, words.length - mistakes)
        // Let the last pair finish its animation first.
        setTimeout(
          () => onFinish({ score, total: words.length, missed: [...missed.current.values()] }),
          600
        )
      }
      return
    }
    setMistakes((n) => n + 1)
    for (const id of [picked.wordId, word.wordId]) {
      const w = words.find((x) => x.wordId === id)
      if (w) missed.current.set(id, w)
    }
    sfx('wrong')
    report('retry')
    setWrong([picked, { side, wordId: word.wordId }])
    setPicked(null)
    setTimeout(() => setWrong([]), 600)
  }

  const tile = (side: Side, word: GameWord): React.JSX.Element => {
    const done = matched.has(word.wordId)
    const isPicked = picked?.side === side && picked.wordId === word.wordId
    const isWrong = wrong.some((p) => p.side === side && p.wordId === word.wordId)
    const tone = done
      ? 'border-transparent bg-good-bg text-good-ink opacity-40 scale-95'
      : isWrong
        ? 'animate-shake border-[var(--bad-ink)] bg-bad-bg text-bad-ink'
        : isPicked
          ? 'border-accent bg-accent-soft text-accent-text -translate-y-0.5 shadow-md'
          : 'border-[var(--border)] bg-surface hover:bg-surface-2'
    return (
      <button
        key={`${side}-${word.wordId}`}
        type="button"
        disabled={done}
        onClick={() => tap(side, word)}
        className={`flex min-h-16 w-full cursor-pointer items-center justify-center rounded-xl border-2 px-3 py-2 text-center transition duration-200 disabled:cursor-default ${tone} ${
          // "!": the unlayered font reset in styles.css would otherwise win over text-*.
          side === 'en' ? 'text-xl! font-semibold!' : 'text-base! leading-snug!'
        }`}
      >
        <span className="line-clamp-2">{side === 'en' ? word.headword : word.defZh}</span>
      </button>
    )
  }

  return (
    <div className="animate-fade-in">
      <div className="text-center text-sm text-ink-3 tabular">
        {t('已配对 {n} / {total}', { n: matched.size, total: words.length })} ·{' '}
        {t('失误 {n}', { n: mistakes })}
      </div>
      <p className="mt-2 text-center text-lg text-ink-2">{t('点一个英文词，再点它的中文意思')}</p>
      <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3">
        <div className="flex flex-col gap-3">{english.map((w) => tile('en', w))}</div>
        <div className="flex flex-col gap-3">{chinese.map((w) => tile('zh', w))}</div>
      </div>
    </div>
  )
}
