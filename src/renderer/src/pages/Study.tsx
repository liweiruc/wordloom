import {
  ChevronDown,
  CircleCheck,
  CircleX,
  Lightbulb,
  PartyPopper,
  Shirt,
  TriangleAlert,
  Undo2,
  X
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  GRADE_LABEL,
  GRADES,
  REGISTER_LABEL,
  type AnswerResult,
  type BadgeId,
  type DisplaySettings,
  type Grade,
  type PetView,
  type SessionSummary,
  type StudyCardContent,
  type StudyProgress,
  type StudyStep
} from '../../../shared/types'
import { letterHint } from '../../../shared/cloze'
import { Bubo } from '../components/Bubo'
import { Chinese } from '../components/Chinese'
import { WithCompanion } from '../components/Companion'
import { Confetti } from '../components/Confetti'
import { ClozeSentence, MarkedSentence } from '../components/Cloze'
import { GiftBubble } from '../components/Gift'
import { SpeakButton } from '../components/SpeakButton'
import { StarCount } from '../components/StarCount'
import { Synonyms } from '../components/Synonyms'
import { Badge, Button, Kbd, Spinner } from '../components/ui'
import { api, errorText } from '../lib/api'
import { t, tm } from '../lib/i18n'
import { useApp } from '../lib/useApp'
import { diffChars } from '../lib/diff'
import { formatDuration, percent } from '../lib/format'
import {
  answerReaction,
  greeting,
  hintReaction,
  useReactions,
  type ReactionPlan
} from '../lib/reactions'
import { useSfx } from '../lib/sfx'
import { speak } from '../lib/speech'
import { NewStickers } from './play/Stickers'

/** A run this long earns a combo badge and its sound. */
const COMBO_SHOW = 3

const FALLBACK_DISPLAY: DisplaySettings = {
  language: 'zh',
  chineseDisplay: 'tap',
  autoSpeak: true,
  voice: '',
  speechRate: 0.9,
  sounds: true
}

const GRADE_STYLE: Record<Grade, string> = {
  1: 'bg-bad-bg text-bad-ink',
  2: 'bg-warn-bg text-warn-ink',
  3: 'bg-good-bg text-good-ink',
  4: 'bg-info-bg text-info-ink'
}

/** Keyboard handling for the current card; ignores held-down repeats and IME composition. */
function useKeys(handler: (e: KeyboardEvent) => void): void {
  const ref = useRef(handler)
  // Updated before paint, so a key pressed right after a render reaches the new handler.
  useLayoutEffect(() => {
    ref.current = handler
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || e.isComposing) return
      ref.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function SenseLabels({ card }: { card: StudyCardContent }): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      <Badge>{card.pos}</Badge>
      {card.register !== 'neutral' && <Badge tone="info">{t(REGISTER_LABEL[card.register])}</Badge>}
    </div>
  )
}

function OtherSenses({
  card,
  display,
  label
}: {
  card: StudyCardContent
  display: DisplaySettings
  label: string
}): React.JSX.Element | null {
  if (card.otherSenses.length === 0) return null
  return (
    <details className="group mt-4 rounded-xl border border-[var(--border)] bg-surface px-5 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-ink-2 select-none">
        <ChevronDown size={16} className="transition group-open:rotate-180" />
        {t('{name}（{n}）', { name: label, n: card.otherSenses.length })}
      </summary>
      <ul className="mt-3 flex flex-col gap-4 pb-1">
        {card.otherSenses.map((s, i) => (
          <li key={i} className="text-[15px]">
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-ink-3">{s.pos}</span>
              <span className="flex-1">{s.defEn}</span>
              {s.studied && (
                <Badge tone="good" title={t('这个义项已经学过')}>
                  {t('已学')}
                </Badge>
              )}
            </div>
            <Synonyms words={s.synonyms} className="mt-0.5 text-sm" />
            <Chinese mode={display.chineseDisplay} className="mt-0.5 text-sm">
              {s.defZh}
            </Chinese>
            {s.example && (
              <div className="mt-1.5 border-l-2 border-[var(--border)] pl-3">
                <MarkedSentence sentence={s.example.en} cloze={s.example.cloze} />
                {s.example.zh && (
                  <Chinese mode={display.chineseDisplay} className="mt-0.5 text-sm">
                    {s.example.zh}
                  </Chinese>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}

function Ipa({ card }: { card: StudyCardContent }): React.JSX.Element {
  return (
    <span className="flex gap-4 text-ink-2">
      {card.ipaUk && <span>{t('英 {ipa}', { ipa: card.ipaUk })}</span>}
      {card.ipaUs && <span>{t('美 {ipa}', { ipa: card.ipaUs })}</span>}
    </span>
  )
}

// ---------- intro: a new sense, shown whole before it is asked ----------

function IntroCard({
  card,
  display,
  onContinue,
  onKnown
}: {
  card: StudyCardContent
  display: DisplaySettings
  onContinue(): void
  onKnown(): void
}): React.JSX.Element {
  useEffect(() => {
    if (display.autoSpeak) speak(card.headword, display)
    // Speak once per card, not on every settings change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.cardId])

  useKeys((e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onContinue()
    } else if (e.key.toLowerCase() === 'k') {
      e.preventDefault()
      onKnown()
    } else if (e.key.toLowerCase() === 'p') {
      e.preventDefault()
      speak(card.headword, display)
    }
  })

  return (
    <div className="animate-fade-in">
      <Badge tone="accent">{card.firstSenseOfWord ? t('新词') : t('新义项')}</Badge>
      <div className="mt-3 flex items-center gap-3">
        <h1 className="text-5xl font-semibold tracking-tight">{card.headword}</h1>
        <SpeakButton text={card.headword} size={22} />
      </div>
      <div className="mt-2 text-[15px]">
        <Ipa card={card} />
      </div>

      <div className="mt-8 rounded-xl border border-[var(--border)] bg-surface p-6">
        <SenseLabels card={card} />
        <p className="mt-3 text-xl leading-snug">{card.defEn}</p>
        <Synonyms words={card.synonyms} className="mt-1.5 text-[15px]" />
        <Chinese mode={display.chineseDisplay} className="mt-2 text-[15px]">
          {card.defZh}
        </Chinese>
        <p className="mt-6 text-xl leading-relaxed">
          <MarkedSentence sentence={card.example.en} cloze={card.example.cloze} />
        </p>
        <Chinese mode={display.chineseDisplay} className="mt-2 text-[15px]">
          {card.example.zh}
        </Chinese>
      </div>

      <OtherSenses card={card} display={display} label={t('这个词的其他义项，之后会单独学')} />

      <div className="mt-8 flex items-center justify-between">
        <Button size="lg" variant="ghost" onClick={onKnown}>
          {t('我已经会了')}
          <Kbd>K</Kbd>
        </Button>
        <Button size="lg" variant="primary" onClick={onContinue}>
          {t('记住了，开始测试')}
          <Kbd>Enter</Kbd>
        </Button>
      </div>
    </div>
  )
}

// ---------- cloze: the definition and the sentence, the word left out ----------

function Verdict({
  result,
  input,
  combo
}: {
  result: AnswerResult
  input: string
  /** The run of right answers this one makes. */
  combo: number
}): React.JSX.Element {
  const typed = input.trim()
  if (result.outcome === 'correct') {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-good-bg px-4 py-3 text-good-ink">
        <CircleCheck size={20} />
        <span className="font-medium">{t('正确')}</span>
        <span className="text-lg font-semibold">{result.expected}</span>
        {combo >= COMBO_SHOW && (
          <span className="animate-pop ml-auto rounded-full bg-[var(--surface)] px-3 py-0.5 text-base font-semibold">
            {t('连对 ×{n}', { n: combo })} 🔥
          </span>
        )}
      </div>
    )
  }
  if (result.outcome === 'gave_up') {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-bad-bg px-4 py-3 text-bad-ink">
        <CircleX size={20} />
        <span className="font-medium">{t('答案是')}</span>
        <span className="text-lg font-semibold">{result.expected}</span>
      </div>
    )
  }
  const near = result.outcome === 'typo' || result.outcome === 'wrong_form'
  const diff = diffChars(typed, result.expected)
  const title =
    result.outcome === 'typo'
      ? t('拼写差一点')
      : result.outcome === 'wrong_form'
        ? t('词形不对')
        : t('答错了')
  return (
    <div
      className={`rounded-lg px-4 py-3 ${near ? 'bg-warn-bg text-warn-ink' : 'bg-bad-bg text-bad-ink'}`}
    >
      <div className="flex items-center gap-2 font-medium">
        {near ? <TriangleAlert size={20} /> : <CircleX size={20} />}
        {title}
        {result.outcome === 'wrong_form' && (
          <span className="font-normal">{t('：句子里需要这个形式')}</span>
        )}
      </div>
      <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
        <span className="opacity-80">{t('你的答案')}</span>
        <span className="font-mono text-lg">
          {diff.given.map((c, i) => (
            <span key={i} className={c.ok ? '' : 'underline decoration-2 underline-offset-4'}>
              {c.ch}
            </span>
          ))}
        </span>
        <span className="opacity-80">{t('正确答案')}</span>
        <span className="font-mono text-lg font-semibold">
          {diff.expected.map((c, i) => (
            <span key={i} className={c.ok ? '' : 'rounded bg-[var(--surface)] px-px'}>
              {c.ch}
            </span>
          ))}
        </span>
      </div>
    </div>
  )
}

function RatingBar({
  result,
  onRate
}: {
  result: AnswerResult
  onRate(grade: Grade): void
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-4 gap-2">
      {GRADES.map((g) => {
        const suggested = g === result.suggested
        return (
          <button
            key={g}
            type="button"
            onClick={() => onRate(g)}
            className={`relative flex cursor-pointer flex-col items-center gap-0.5 rounded-xl px-3 py-3 transition hover:brightness-95 ${GRADE_STYLE[g]} ${
              suggested ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--page)]' : ''
            }`}
          >
            <span className="text-[15px] font-semibold">
              {t(GRADE_LABEL[g])}
              <span className="ml-1.5 text-xs font-normal opacity-70">{g}</span>
            </span>
            <span className="text-xs opacity-80">{tm(result.intervals[g])}</span>
            {suggested && (
              <span className="absolute -top-2.5 rounded-full bg-ink px-2 text-[11px] leading-5 text-page">
                {t('建议 · Enter')}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function ClozeCard({
  card,
  display,
  combo,
  canUndo,
  react,
  onRate,
  onUndo
}: {
  card: StudyCardContent
  display: DisplaySettings
  /** Right answers in a row before this card. */
  combo: number
  canUndo: boolean
  /** Has the pet react. */
  react(plan: ReactionPlan): void
  onRate(grade: Grade): void
  onUndo(): void
}): React.JSX.Element {
  const { toast } = useApp()
  const sfx = useSfx()
  const [input, setInput] = useState('')
  const [hints, setHints] = useState(0)
  const [result, setResult] = useState<AnswerResult | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [shake, setShake] = useState(false)
  const started = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const words = card.example.cloze.join(' ').trim().split(/\s+/).length

  // The answer clock starts when the card is on screen.
  useEffect(() => {
    started.current = performance.now()
    inputRef.current?.focus()
  }, [])

  const submit = async (gaveUp: boolean): Promise<void> => {
    if (result || submitting) return
    if (!gaveUp && !input.trim()) {
      setShake(true)
      setTimeout(() => setShake(false), 300)
      return
    }
    setSubmitting(true)
    try {
      const r = await api.study.answer({
        cardId: card.cardId,
        input,
        hintsUsed: hints,
        durationMs: performance.now() - started.current,
        gaveUp
      })
      setResult(r)
      inputRef.current?.blur()
      if (r.outcome === 'correct') {
        sfx('correct')
        if (combo + 1 >= COMBO_SHOW) sfx('combo', combo + 1)
        if (r.bonus.run + r.bonus.comeback > 0) setTimeout(() => sfx('badge'), 600)
      } else if (r.outcome === 'typo' || r.outcome === 'wrong_form') sfx('near')
      else sfx('wrong')
      react(answerReaction(r, combo + 1))
      if (display.autoSpeak) speak(r.expected, display)
    } catch (err) {
      toast(errorText(err), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const hint = (): void => {
    if (hints >= 2) return
    setHints(hints + 1)
    react(hintReaction(hints + 1))
  }

  useKeys((e) => {
    const key = e.key.toLowerCase()
    if (!result) {
      if (e.ctrlKey && key === 'h') {
        e.preventDefault()
        hint()
      } else if (e.ctrlKey && key === 'g') {
        e.preventDefault()
        void submit(true)
      } else if (e.ctrlKey && key === 'z' && !input && canUndo) {
        e.preventDefault()
        onUndo()
      }
      return
    }
    if (e.ctrlKey && key === 'z' && canUndo) {
      e.preventDefault()
      onUndo()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      onRate(result.suggested)
    } else if (['1', '2', '3', '4'].includes(e.key) && !e.ctrlKey) {
      e.preventDefault()
      onRate(Number(e.key) as Grade)
    } else if (key === 'p' && !e.ctrlKey) {
      e.preventDefault()
      speak(result.expected, display)
    }
  })

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between">
        <SenseLabels card={card} />
        <span className="text-xs text-ink-3">
          {words > 1 ? t('填入 {n} 个词', { n: words }) : t('填入缺少的词')}
        </span>
      </div>

      <p className="mt-4 text-[21px] leading-snug text-ink">{card.defEn}</p>
      <Synonyms words={card.synonyms} className="mt-2 text-base" />
      {hints >= 1 && !result && (
        <p className="mt-2 flex items-center gap-1.5 text-[15px] text-ink-2">
          <Lightbulb size={15} className="text-accent-text" />
          {card.defZh}
        </p>
      )}

      <div className="mt-8 rounded-xl border border-[var(--border)] bg-surface px-7 py-6 text-[24px] leading-relaxed">
        {result ? (
          <MarkedSentence sentence={card.example.en} cloze={card.example.cloze} />
        ) : (
          <ClozeSentence sentence={card.example.en} cloze={card.example.cloze} />
        )}
        {result && (
          <Chinese mode={display.chineseDisplay} className="mt-3 text-base leading-normal">
            {card.example.zh}
          </Chinese>
        )}
      </div>

      {!result ? (
        <>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void submit(false)
              }
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={t('输入单词，按 Enter 提交')}
            aria-label={t('答案')}
            // Same size as the definition above. "!" because the unlayered font reset in
            // styles.css would otherwise override text-*.
            className={`mt-6 h-14 w-full rounded-xl border-2 border-[var(--border)] bg-surface px-5 text-center text-[21px]! outline-none focus:border-accent ${shake ? 'animate-shake' : ''}`}
          />
          {hints >= 2 && (
            <p className="mt-3 text-center font-mono text-xl tracking-wider text-ink-2">
              {letterHint(card.example.cloze)}
            </p>
          )}
          <div className="mt-5 flex items-center justify-center gap-3">
            <Button
              variant="ghost"
              onClick={hint}
              disabled={hints >= 2}
              icon={<Lightbulb size={16} />}
            >
              {hints === 0 ? t('提示：中文') : hints === 1 ? t('提示：首字母') : t('没有更多提示')}
              <Kbd>Ctrl+H</Kbd>
            </Button>
            <Button variant="ghost" onClick={() => void submit(true)}>
              {t('不知道')}
              <Kbd>Ctrl+G</Kbd>
            </Button>
            <Button variant="primary" onClick={() => void submit(false)} busy={submitting}>
              {t('提交')}
              <Kbd>Enter</Kbd>
            </Button>
          </div>
        </>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          <Verdict result={result} input={input} combo={combo + 1} />
          <div className="rounded-xl border border-[var(--border)] bg-surface px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl font-semibold">{card.headword}</span>
              <SpeakButton text={card.headword} size={18} />
              <span className="text-sm">
                <Ipa card={card} />
              </span>
            </div>
            <Chinese mode={display.chineseDisplay} className="mt-2 text-[15px]">
              <span className="mr-2 text-xs text-ink-3">{card.pos}</span>
              {card.defZh}
            </Chinese>
          </div>
          <OtherSenses card={card} display={display} label={t('这个词的其他义项')} />
          <div className="mt-2">
            <RatingBar result={result} onRate={onRate} />
            <p className="mt-3 text-center text-xs text-ink-3">
              {t('按 1–4 选择评分，P 朗读，Ctrl+Z 撤销上一张')}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- the end of a session ----------

/** The pet at the end of a round, with the day's present if it has not been opened. */
function DonePet({
  view,
  onChange
}: {
  view: PetView
  onChange(view: PetView): void
}): React.JSX.Element | null {
  const { reaction, react } = useReactions()
  const [opened, setOpened] = useState<number | null>(null)
  const { pet, stars, giftReady, studiedToday } = view
  useEffect(() => {
    react({ mood: 'cheer', ms: 3000, sparks: 10 })
  }, [react])
  if (!pet) return null
  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <Bubo
          tone={pet.tone}
          wear={pet.wearing}
          mood={studiedToday ? 'happy' : 'idle'}
          reaction={reaction}
          label={pet.name}
          className="h-[260px] w-[300px]"
        />
        {giftReady && (
          <GiftBubble
            className="absolute top-2 -left-8"
            onOpen={(gift) => {
              setOpened(gift.stars)
              onChange(gift.view)
              react({ mood: 'cheer', ms: 2600, sparks: 12 })
            }}
          />
        )}
      </div>
      <p role="status" className="text-lg font-semibold text-accent-text">
        {giftReady
          ? t('{name}准备了一个礼物，点开泡泡看看', { name: pet.name })
          : opened !== null
            ? t('礼物里有 {n} 颗星星！', { n: opened })
            : t('今天 +{n} 颗星星', { n: stars.today })}
      </p>
    </div>
  )
}

function DoneCard({
  summary,
  pet,
  onPet,
  onExit,
  onAgain
}: {
  summary: SessionSummary
  pet: PetView | null
  onPet(view: PetView): void
  onExit(): void
  onAgain(): void
}): React.JSX.Element {
  const accuracy = summary.reviewed > 0 ? summary.correct / summary.reviewed : null
  const sfx = useSfx()
  const { toast } = useApp()
  const celebrate = summary.reviewed > 0
  const [fresh, setFresh] = useState<BadgeId[]>([])
  useEffect(() => {
    if (!celebrate) return
    sfx('cheer')
    let cancelled = false
    api.fun
      .badges()
      .then((book) => {
        if (!cancelled) setFresh(book.newlyEarned)
      })
      .catch((err) => toast(errorText(err), 'error'))
    return () => {
      cancelled = true
    }
    // Once, when the session ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="animate-fade-in text-center">
      {celebrate && <Confetti />}
      {fresh.length > 0 && <NewStickers ids={fresh} onClose={() => setFresh([])} />}
      {pet?.pet ? (
        <DonePet view={pet} onChange={onPet} />
      ) : (
        <PartyPopper size={44} className="mx-auto text-accent-text" />
      )}
      <h1 className="mt-4 text-3xl font-semibold">
        {summary.reviewed > 0 ? t('这一轮完成了') : t('现在没有要学的卡片')}
      </h1>
      {summary.reviewed > 0 && (
        <div className="mx-auto mt-8 grid max-w-2xl grid-cols-5 gap-3">
          {[
            [t('复习'), summary.reviewed],
            [t('正确率'), percent(accuracy)],
            [t('新学'), summary.newLearned],
            [t('最高连对'), summary.bestCombo > 0 ? `${summary.bestCombo} 🔥` : '0'],
            [t('用时'), formatDuration(summary.durationMs)]
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-[var(--border)] bg-surface px-3 py-3"
            >
              <div className="text-xs text-ink-2">{label}</div>
              <div className="mt-1 text-xl font-semibold">{value}</div>
            </div>
          ))}
        </div>
      )}
      {summary.learningLater > 0 && (
        <p className="mt-6 text-sm text-ink-2">
          {t('还有 {n} 张学习中的卡片稍后到期，过一会儿再来学一轮。', {
            n: summary.learningLater
          })}
        </p>
      )}
      {summary.troubleWords.length > 0 && (
        <div className="mx-auto mt-6 max-w-xl text-left">
          <div className="mb-2 text-sm text-ink-2">{t('这些词这次答错了，多留意：')}</div>
          <div className="flex flex-wrap gap-2">
            {summary.troubleWords.map((w) => (
              <Link
                key={w.wordId}
                to={`/words/${w.wordId}`}
                className="rounded-lg border border-[var(--border)] bg-surface px-3 py-1.5 text-[15px] hover:bg-surface-2"
              >
                {w.headword}
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="mt-10 flex justify-center gap-3">
        <Button size="lg" onClick={onAgain}>
          {t('再看看有没有要学的')}
        </Button>
        {pet?.pet && (
          <Link to="/wardrobe">
            <Button size="lg" icon={<Shirt size={18} />}>
              {t('给{name}换装', { name: pet.pet.name })}
            </Button>
          </Link>
        )}
        <Button size="lg" variant="primary" onClick={onExit}>
          {t('返回复习')}
        </Button>
      </div>
    </div>
  )
}

function ProgressHeader({ progress }: { progress: StudyProgress }): React.JSX.Element {
  const total = progress.done + progress.remaining
  return (
    <div className="flex flex-1 items-center gap-4">
      <div className="h-1.5 max-w-[360px] flex-1 overflow-hidden rounded-full bg-surface-3">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300"
          style={{ width: `${total ? (progress.done / total) * 100 : 0}%` }}
        />
      </div>
      <div className="flex gap-3 text-xs text-ink-2 tabular">
        <span>{t('新 {n}', { n: progress.newLeft })}</span>
        <span>{t('复习 {n}', { n: progress.reviewLeft })}</span>
        <span>{t('学习中 {n}', { n: progress.learningLeft })}</span>
        <span className="text-ink-3">{t('已完成 {n}', { n: progress.done })}</span>
      </div>
    </div>
  )
}

export default function Study(): React.JSX.Element {
  const navigate = useNavigate()
  const { settings, toast } = useApp()
  const display = settings?.settings.display ?? FALLBACK_DISPLAY
  const [step, setStep] = useState<StudyStep | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)
  const [pet, setPet] = useState<PetView | null>(null)
  const [greeted, setGreeted] = useState(false)
  const { reaction, react, hush } = useReactions()

  // The pet is company, not the point: studying goes on without it if it cannot be read.
  const loadPet = useCallback(
    () =>
      api.pet.get().catch((err) => {
        console.warn('the pet could not be read', err)
        return null
      }),
    []
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const current = await api.study.current()
        const next = current && current.kind !== 'done' ? current : await api.study.start()
        const company = await loadPet()
        if (cancelled) return
        setPet(company)
        setStep(next)
      } catch (err) {
        if (!cancelled) setError(errorText(err))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadPet])

  // It greets once, after a moment: asleep, if nothing has been studied today, it wakes up.
  const here = step !== null && step.kind !== 'done' && pet?.pet != null
  const studiedBefore = pet?.studiedToday ?? false
  useEffect(() => {
    if (!here || greeted) return
    const timer = setTimeout(() => {
      setGreeted(true)
      react(greeting(studiedBefore))
    }, 900)
    return () => clearTimeout(timer)
  }, [here, greeted, studiedBefore, react])

  // Too late for a greeting once an answer or a hint has had a reaction.
  const respond = useCallback(
    (plan: ReactionPlan) => {
      setGreeted(true)
      react(plan)
    },
    [react]
  )

  const run = useCallback(
    async (action: () => Promise<StudyStep>) => {
      if (busy.current) return
      busy.current = true
      try {
        const next = await action()
        // An answer's stars count once it has been rated, and go again when it is undone.
        const company = await loadPet()
        hush()
        if (company) setPet(company)
        setStep(next)
      } catch (err) {
        toast(errorText(err), 'error')
      } finally {
        busy.current = false
      }
    },
    [toast, loadPet, hush]
  )

  const exit = useCallback(async () => {
    await api.study.finish()
    navigate('/review')
  }, [navigate])

  useKeys((e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      void exit()
    }
  })

  const undo = (): void => void run(() => api.study.undo())

  let body: React.JSX.Element
  if (error) body = <div className="text-center text-bad-ink">{error}</div>
  else if (!step)
    body = (
      <div className="flex justify-center">
        <Spinner label={t('正在准备今天的卡片…')} />
      </div>
    )
  else if (step.kind === 'intro') {
    body = (
      <IntroCard
        key={`intro-${step.card.cardId}`}
        card={step.card}
        display={display}
        onContinue={() => void run(() => api.study.continueIntro())}
        onKnown={() => void run(() => api.study.markKnown())}
      />
    )
  } else if (step.kind === 'cloze') {
    body = (
      <ClozeCard
        key={`cloze-${step.card.cardId}-${step.progress.done}`}
        card={step.card}
        display={display}
        combo={step.progress.combo}
        canUndo={step.canUndo}
        react={respond}
        onRate={(g) => void run(() => api.study.rate(g))}
        onUndo={undo}
      />
    )
  } else {
    body = (
      <DoneCard
        summary={step.summary}
        pet={pet}
        onPet={setPet}
        onExit={() => void exit()}
        onAgain={() => void run(() => api.study.start())}
      />
    )
  }

  return (
    <div className="flex h-full flex-col bg-page">
      <header className="flex items-center gap-4 border-b border-[var(--border)] bg-surface px-5 py-2.5">
        <Button variant="ghost" size="sm" icon={<X size={15} />} onClick={() => void exit()}>
          {t('结束')}
          <Kbd>Esc</Kbd>
        </Button>
        {step && step.kind !== 'done' ? (
          <ProgressHeader progress={step.progress} />
        ) : (
          <div className="flex-1" />
        )}
        {step?.canUndo && (
          <Button variant="ghost" size="sm" icon={<Undo2 size={15} />} onClick={undo}>
            {t('撤销')}
            <Kbd>Ctrl+Z</Kbd>
          </Button>
        )}
        {pet?.pet && <StarCount n={pet.stars.balance} className="text-base" />}
      </header>
      <WithCompanion
        pet={here ? pet.pet : null}
        mood={greeted || studiedBefore ? 'idle' : 'sleep'}
        reaction={reaction}
        width="max-w-[780px]"
      >
        {body}
      </WithCompanion>
    </div>
  )
}
