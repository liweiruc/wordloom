import { Shirt, Star, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { gameBonus } from '../../../../shared/stars'
import type { BadgeId, DisplaySettings, GameWord, PetView } from '../../../../shared/types'
import { Bubo } from '../../components/Bubo'
import { WithCompanion } from '../../components/Companion'
import { Confetti } from '../../components/Confetti'
import { StarCount } from '../../components/StarCount'
import { Button, Kbd, Spinner } from '../../components/ui'
import { api, errorText } from '../../lib/api'
import { t } from '../../lib/i18n'
import { gameReaction, useReactions, type GameEvent, type Reaction } from '../../lib/reactions'
import { useSfx, type Sfx } from '../../lib/sfx'
import { primeSpeech } from '../../lib/speech'
import { useApp } from '../../lib/useApp'
import { ListenSpell } from './ListenSpell'
import { Match } from './Match'
import { gameMeta, stars, type GameMeta, type GameResult } from './meta'
import { Scramble } from './Scramble'
import { Sprint } from './Sprint'
import { NewStickers } from './Stickers'

const FALLBACK_DISPLAY: DisplaySettings = {
  language: 'zh',
  chineseDisplay: 'tap',
  autoSpeak: true,
  voice: '',
  speechRate: 0.9,
  sounds: true
}

/** What every game is given. */
export interface GameProps {
  words: GameWord[]
  display: DisplaySettings
  sfx(sound: Sfx, step?: number): void
  /** Says how each try went: the pet reacts, and runs of right ones are counted. */
  report(event: GameEvent): void
  /** For a game with a place of its own for the pet (60秒); the others have it beside them. */
  pet: PetView['pet']
  reaction: Reaction | null
  onFinish(result: GameResult): void
}

function GameBody({ meta, ...props }: GameProps & { meta: GameMeta }): React.JSX.Element {
  switch (meta.id) {
    case 'listen':
      return <ListenSpell {...props} />
    case 'match':
      return <Match {...props} />
    case 'scramble':
      return <Scramble {...props} />
    case 'sprint':
      return <Sprint {...props} />
  }
}

function Start({ meta, onStart }: { meta: GameMeta; onStart(): void }): React.JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onStart()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onStart])
  return (
    <div className="animate-fade-in text-center">
      <div className="text-7xl">{meta.emoji}</div>
      <h1 className="mt-4 text-3xl font-semibold">{t(meta.name)}</h1>
      <p className="mt-2 text-lg text-ink-2">{t(meta.desc)}</p>
      <Button size="lg" variant="primary" className="mt-10 h-14! px-10! text-xl!" onClick={onStart}>
        {t('开始')}
        <Kbd>Enter</Kbd>
      </Button>
    </div>
  )
}

/** The stars a finished round brought, once the app has saved it. */
interface Reward {
  stars: number
  pet: PetView
}

function RewardLine({
  reward,
  earned
}: {
  reward: Reward | null
  earned: number
}): React.JSX.Element | null {
  if (!reward?.pet.pet) return null
  if (reward.stars > 0) {
    return (
      <p className="animate-pop mt-3 text-2xl font-semibold text-accent-text">
        {t('+{n} 颗星星', { n: reward.stars })} ⭐
      </p>
    )
  }
  // Stars earned, but past today's paying rounds.
  if (earned > 0 && reward.pet.stars.gameRoundsLeft === 0) {
    return (
      <p className="mt-3 text-sm text-ink-2">{t('今天的游戏星星领完啦，复习还能继续赚星星。')}</p>
    )
  }
  return null
}

function EndPet({ pet, won }: { pet: PetView['pet']; won: boolean }): React.JSX.Element | null {
  const { reaction, react } = useReactions()
  useEffect(() => {
    react(won ? { mood: 'cheer', ms: 3000, sparks: 12 } : { mood: 'happy' })
  }, [react, won])
  if (!pet) return null
  return (
    <Bubo
      tone={pet.tone}
      wear={pet.wearing}
      mood="happy"
      reaction={reaction}
      label={pet.name}
      className="mx-auto h-[230px] w-[280px]"
    />
  )
}

function End({
  meta,
  result,
  bestRun,
  pet,
  reward,
  onAgain
}: {
  meta: GameMeta
  result: GameResult
  bestRun: number
  pet: PetView['pet']
  reward: Reward | null
  onAgain(): void
}): React.JSX.Element {
  const earned = stars(meta.id, result)
  const messages = [t('继续加油！'), t('不错哦！'), t('真厉害！'), t('太棒了，满分表现！')]
  return (
    <div className="animate-fade-in text-center">
      <Confetti />
      <EndPet pet={pet} won={earned > 0} />
      <div className="flex justify-center gap-2">
        {[0, 1, 2].map((i) => (
          <Star
            key={i}
            size={52}
            className={`animate-pop ${i < earned ? 'fill-[#facc15] text-[#eab308]' : 'text-surface-3'}`}
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
      <h1 className="mt-4 text-3xl font-semibold">{messages[earned]}</h1>
      <p className="mt-3 text-xl text-ink-2">
        {result.total > 0
          ? t('得分 {score} / {total}', { score: result.score, total: result.total })
          : t('答对 {n} 个', { n: result.score })}
        {bestRun >= 3 && ` · ${t('连对 ×{n}', { n: bestRun })}`}
      </p>
      <RewardLine reward={reward} earned={earned + gameBonus(bestRun)} />
      {result.missed.length > 0 && (
        <div className="mx-auto mt-8 max-w-xl text-left">
          <div className="mb-2 text-sm text-ink-2">{t('这些词再看一眼：')}</div>
          <div className="flex flex-wrap gap-2">
            {result.missed.map((w) => (
              <Link
                key={w.wordId}
                to={`/words/${w.wordId}`}
                className="rounded-lg border border-[var(--border)] bg-surface px-3 py-1.5 hover:bg-surface-2"
              >
                <span className="font-semibold">{w.headword}</span>
                <span className="ml-2 text-sm text-ink-2">{w.defZh}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="mt-10 flex justify-center gap-3">
        <Link to="/play">
          <Button size="lg">{t('回乐园')}</Button>
        </Link>
        {pet && (
          <Link to="/wardrobe">
            <Button size="lg" icon={<Shirt size={18} />}>
              {t('给{name}换装', { name: pet.name })}
            </Button>
          </Link>
        )}
        <Button size="lg" variant="primary" onClick={onAgain}>
          {t('再玩一次')}
        </Button>
      </div>
    </div>
  )
}

export default function Game(): React.JSX.Element {
  const { game } = useParams()
  const meta = gameMeta(game)
  const navigate = useNavigate()
  const { settings, toast } = useApp()
  const display = settings?.settings.display ?? FALLBACK_DISPLAY
  const sfx = useSfx()
  const [loaded, setLoaded] = useState<{ round: number; words: GameWord[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<'start' | 'play' | 'end'>('start')
  const [result, setResult] = useState<GameResult | null>(null)
  const [round, setRound] = useState(0)
  const [fresh, setFresh] = useState<BadgeId[]>([])
  const [reward, setReward] = useState<Reward | null>(null)
  const startedAt = useRef(0)
  const [view, setView] = useState<PetView | null>(null)
  const { reaction, react, hush } = useReactions()
  const run = useRef(0)
  const best = useRef(0)
  const [bestRun, setBestRun] = useState(0)

  useEffect(() => {
    let cancelled = false
    api.pet
      .get()
      .then((v) => {
        if (!cancelled) setView(v)
      })
      // The games go on without it.
      .catch((err) => console.warn('the pet could not be read', err))
    return () => {
      cancelled = true
    }
  }, [])

  // A fresh draw of words for every round.
  useEffect(() => {
    if (!meta) return
    let cancelled = false
    api.fun
      .pool(meta.poolSize)
      .then((pool) => {
        if (!cancelled) setLoaded({ round, words: meta.usable(pool) })
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err))
      })
    return () => {
      cancelled = true
    }
  }, [meta, round])
  const words = loaded?.round === round ? loaded.words : null

  const exit = useCallback(() => navigate('/play'), [navigate])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        exit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exit])

  const start = useCallback(() => {
    primeSpeech()
    sfx('tap')
    startedAt.current = performance.now()
    run.current = 0
    best.current = 0
    hush()
    setPhase('play')
  }, [sfx, hush])

  const pays = (view?.stars.gameRoundsLeft ?? 0) > 0
  const report = useCallback(
    (event: GameEvent) => {
      if (event === 'right') run.current++
      else if (event !== 'hurry') run.current = 0
      best.current = Math.max(best.current, run.current)
      react(gameReaction(event, run.current, pays))
    },
    [react, pays]
  )

  const finish = useCallback(
    (r: GameResult) => {
      if (!meta) return
      setResult(r)
      setBestRun(best.current)
      setReward(null)
      setPhase('end')
      sfx('cheer')
      api.fun
        .record({
          game: meta.id,
          score: r.score,
          total: r.total,
          bestRun: best.current,
          durationMs: performance.now() - startedAt.current
        })
        .then(async ({ badges, stars: added }) => {
          const after = await api.pet.get()
          setView(after)
          setReward({ stars: added, pet: after })
          setFresh(badges.newlyEarned)
        })
        .catch((err) => toast(errorText(err), 'error'))
    },
    [meta, sfx, toast]
  )

  const again = (): void => {
    setResult(null)
    setPhase('start')
    setRound((n) => n + 1)
  }

  const pet = view?.pet ?? null
  const playing = phase === 'play' && words !== null && meta !== undefined

  let body: React.JSX.Element
  if (!meta) body = <div className="text-center text-ink-2">{t('没有这个游戏。')}</div>
  else if (error) body = <div className="text-center text-bad-ink">{error}</div>
  else if (!words)
    body = (
      <div className="flex justify-center">
        <Spinner label={t('正在挑选单词…')} />
      </div>
    )
  else if (words.length < meta.minWords)
    body = (
      <div className="text-center">
        <div className="text-6xl">🌱</div>
        <h1 className="mt-4 text-2xl font-semibold">{t('先去学几个词吧')}</h1>
        <p className="mt-2 text-ink-2">
          {t('这个游戏至少需要 {n} 个合适的词，词库里还不够。', { n: meta.minWords })}
        </p>
        <Link to="/review">
          <Button size="lg" variant="primary" className="mt-8">
            {t('去复习')}
          </Button>
        </Link>
      </div>
    )
  else if (phase === 'start') body = <Start meta={meta} onStart={start} />
  else if (phase === 'end' && result)
    body = (
      <End
        meta={meta}
        result={result}
        bestRun={bestRun}
        pet={pet}
        reward={reward}
        onAgain={again}
      />
    )
  else
    body = (
      <GameBody
        key={round}
        meta={meta}
        words={words}
        display={display}
        sfx={sfx}
        report={report}
        pet={pet}
        reaction={reaction}
        onFinish={finish}
      />
    )

  return (
    <div className="flex h-full flex-col bg-page">
      <header className="flex items-center gap-4 border-b border-[var(--border)] bg-surface px-5 py-2.5">
        <Button variant="ghost" size="sm" icon={<X size={15} />} onClick={exit}>
          {t('结束')}
          <Kbd>Esc</Kbd>
        </Button>
        {meta && (
          <span className="text-sm font-medium text-ink-2">
            {meta.emoji} {t(meta.name)}
          </span>
        )}
        {view?.pet && <StarCount n={view.stars.balance} className="ml-auto text-base" />}
      </header>
      <WithCompanion
        pet={playing && meta.id !== 'sprint' ? pet : null}
        reaction={reaction}
        width="max-w-[780px]"
      >
        {body}
      </WithCompanion>
      {fresh.length > 0 && <NewStickers ids={fresh} onClose={() => setFresh([])} />}
    </div>
  )
}
