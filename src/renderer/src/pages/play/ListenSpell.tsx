import { Lightbulb, Volume2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { judgeAnswer } from '../../../../shared/answer'
import { letterHint } from '../../../../shared/cloze'
import type { GameWord } from '../../../../shared/types'
import { Button, Kbd } from '../../components/ui'
import { t } from '../../lib/i18n'
import { speak } from '../../lib/speech'
import type { GameProps } from './Game'

const ROUNDS = 10
const TRIES = 2

type Status = 'asking' | 'retry' | 'right' | 'revealed'

/** 🎧 听写: hear the word, spell it. Two tries a word; a point for each one spelled. */
export function ListenSpell({
  words,
  display,
  sfx,
  report,
  onFinish
}: GameProps): React.JSX.Element {
  const [list] = useState(() => words.slice(0, ROUNDS))
  const [index, setIndex] = useState(0)
  const [input, setInput] = useState('')
  const [tries, setTries] = useState(0)
  const [status, setStatus] = useState<Status>('asking')
  const [showMeaning, setShowMeaning] = useState(false)
  const [shake, setShake] = useState(false)
  const [score, setScore] = useState(0)
  const missed = useRef<GameWord[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const word = list[index]
  const settled = status === 'right' || status === 'revealed'

  const say = (): void => speak(word.headword, display)

  useEffect(() => {
    say()
    inputRef.current?.focus()
    // A new word: say it once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  const next = (): void => {
    if (index + 1 >= list.length) {
      onFinish({ score, total: list.length, missed: missed.current })
      return
    }
    setIndex(index + 1)
    setInput('')
    setTries(0)
    setStatus('asking')
    setShowMeaning(false)
  }

  const submit = (): void => {
    if (settled) return next()
    if (!input.trim()) {
      setShake(true)
      setTimeout(() => setShake(false), 300)
      return
    }
    const outcome = judgeAnswer(input, {
      cloze: [word.headword],
      headword: word.headword,
      variants: word.variants
    })
    if (outcome === 'correct') {
      setScore((n) => n + 1)
      setStatus('right')
      sfx('correct')
      report('right')
      return
    }
    const used = tries + 1
    setTries(used)
    if (used >= TRIES) {
      missed.current.push(word)
      setStatus('revealed')
      sfx('wrong')
      report('wrong')
      say()
    } else {
      setStatus('retry')
      setShake(true)
      setTimeout(() => setShake(false), 300)
      sfx(outcome === 'typo' ? 'near' : 'wrong')
      report('retry')
      setInput('')
      inputRef.current?.focus()
    }
  }

  // Enter moves on once the word is settled. The Enter that settled it was taken by the
  // input (defaultPrevented), so it does not skip ahead as well.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  useLayoutEffect(() => {
    onKey.current = (e) => {
      if (e.key === 'Enter' && !e.defaultPrevented && !e.repeat && settled) {
        e.preventDefault()
        next()
      }
    }
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent): void => onKey.current(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    <div className="animate-fade-in text-center">
      <div className="text-sm text-ink-3 tabular">
        {t('第 {n} / {total} 个', { n: index + 1, total: list.length })} ·{' '}
        {t('得分 {n}', { n: score })}
      </div>

      <button
        type="button"
        onClick={say}
        aria-label={t('再听一遍')}
        className="mx-auto mt-6 flex h-28 w-28 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg transition hover:brightness-110 active:scale-95"
      >
        <Volume2 size={52} />
      </button>
      <p className="mt-3 text-sm text-ink-3">{t('点喇叭再听一遍')}</p>

      <div className="mt-6 min-h-8 text-lg text-ink-2">
        {showMeaning || settled ? (
          word.defZh
        ) : (
          <Button
            variant="ghost"
            icon={<Lightbulb size={16} />}
            onClick={() => setShowMeaning(true)}
          >
            {t('看中文意思')}
          </Button>
        )}
      </div>

      {settled ? (
        <div
          className={`animate-pop mx-auto mt-6 max-w-md rounded-xl px-6 py-4 text-3xl font-semibold ${
            status === 'right' ? 'bg-good-bg text-good-ink' : 'bg-bad-bg text-bad-ink'
          }`}
        >
          {status === 'right' ? '✓ ' : ''}
          {word.headword}
        </div>
      ) : (
        <>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={t('拼出你听到的词')}
            aria-label={t('答案')}
            className={`mx-auto mt-6 block h-16 w-full max-w-md rounded-xl border-2 border-[var(--border)] bg-surface px-5 text-center text-[26px]! outline-none focus:border-accent ${shake ? 'animate-shake' : ''}`}
          />
          {status === 'retry' && (
            <p className="mt-3 text-warn-ink">
              {t('再试一次！')}{' '}
              <span className="font-mono tracking-wider">{letterHint([word.headword])}</span>
            </p>
          )}
        </>
      )}

      {settled ? (
        <Button key="next" size="lg" variant="primary" className="mt-8" onClick={next}>
          {index + 1 >= list.length ? t('看结果') : t('下一个')}
          <Kbd>Enter</Kbd>
        </Button>
      ) : (
        <Button key="submit" size="lg" variant="primary" className="mt-6" onClick={submit}>
          {t('提交')}
          <Kbd>Enter</Kbd>
        </Button>
      )}
    </div>
  )
}
