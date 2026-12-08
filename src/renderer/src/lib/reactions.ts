import { useCallback, useEffect, useRef, useState } from 'react'
import { runBonus } from '../../../shared/stars'
import type { AnswerResult } from '../../../shared/types'
import type { Mood } from '../bubo/view'
import { t } from './i18n'

// When the pet reacts, and what it says. It keeps quiet while an answer is being typed, says
// one line once there is a result, and is never sad about a miss.

export interface ReactionPlan {
  mood: Mood
  line?: string
  /** Extra stars it gives, named under the line. */
  bonus?: number
  /** How long the face lasts. */
  ms?: number
  /** Stars thrown in the air. */
  sparks?: number
}

export interface Reaction extends ReactionPlan {
  /** Different for every reaction, so the same one can be played twice. */
  id: number
}

const LINE_MS = 4200

export interface Reactions {
  reaction: Reaction | null
  react(plan: ReactionPlan): void
  /** Puts the line away early. */
  hush(): void
}

export function useReactions(): Reactions {
  const [reaction, setReaction] = useState<Reaction | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const count = useRef(0)

  const hush = useCallback(() => {
    clearTimeout(timer.current)
    setReaction((r) => (r?.line ? { ...r, line: undefined, bonus: undefined } : r))
  }, [])
  const react = useCallback(
    (plan: ReactionPlan) => {
      clearTimeout(timer.current)
      setReaction({ ...plan, id: ++count.current })
      timer.current = setTimeout(hush, LINE_MS)
    },
    [hush]
  )
  useEffect(() => () => clearTimeout(timer.current), [])
  return { reaction, react, hush }
}

const pick = (lines: string[]): string => lines[Math.floor(Math.random() * lines.length)]

/** A run of right answers, where it is long enough to mention. */
function runReaction(run: number, bonus: number): ReactionPlan | null {
  if (run >= 5 && run % 5 === 0) {
    return {
      mood: 'cheer',
      line: t('连对 {n} 个，太厉害了！', { n: run }),
      bonus,
      ms: 2400,
      sparks: 9
    }
  }
  if (run === 3) return { mood: 'excited', line: t('连对 {n} 个，继续！', { n: run }) }
  return null
}

/** To an answer in a review; `run` is the length of the run it makes when it is right. */
export function answerReaction({ outcome, bonus }: AnswerResult, run: number): ReactionPlan {
  switch (outcome) {
    case 'correct': {
      const long = runReaction(run, bonus.run + bonus.comeback)
      if (long?.mood === 'cheer') return long
      if (bonus.comeback > 0) {
        return {
          mood: 'excited',
          line: t('上次没想起来，这次记住了！'),
          bonus: bonus.comeback,
          ms: 2400,
          sparks: 4
        }
      }
      return long ?? { mood: 'happy', line: pick([t('答对了！'), t('就是它！'), t('记得真牢！')]) }
    }
    case 'typo':
      return { mood: 'comfort', line: t('就差一点点，看看是哪个字母。'), ms: 2400 }
    case 'wrong_form':
      return { mood: 'comfort', line: t('词想对了，换个形式就好。'), ms: 2400 }
    case 'gave_up':
      return { mood: 'comfort', line: t('这个词有点难，我们慢慢来。'), ms: 2400 }
    default:
      return { mood: 'comfort', line: t('没关系，我陪你再记一次。'), ms: 2400 }
  }
}

export const hintReaction = (hints: number): ReactionPlan => ({
  mood: 'think',
  line: hints === 1 ? t('我们一起想想。') : t('有首字母了，再试试。'),
  ms: 2600
})

export const greeting = (studiedToday: boolean): ReactionPlan => ({
  mood: 'excited',
  line: studiedToday ? t('我们继续吧！') : t('你来啦，我醒了！开始吧。')
})

/** right and wrong settle a word; retry is a miss with another try to come. */
export type GameEvent = 'right' | 'retry' | 'wrong' | 'hurry'

/** `pays`: whether this round still earns stars today. */
export function gameReaction(event: GameEvent, run: number, pays: boolean): ReactionPlan {
  const ms = 1200
  switch (event) {
    case 'right':
      return (
        runReaction(run, pays ? runBonus(run) : 0) ?? {
          mood: 'happy',
          line: pick([t('对了！'), t('就是它！'), t('好快！')]),
          ms
        }
      )
    case 'retry':
      return { mood: 'think', line: t('再想想，你可以的。'), ms: 1800 }
    case 'wrong':
      return { mood: 'comfort', line: t('没关系，看下一个。'), ms }
    case 'hurry':
      return { mood: 'excited', line: t('最后 10 秒，冲！'), ms }
  }
}

/** When it is tapped. */
export const tapReaction = (awake: boolean): ReactionPlan => ({
  mood: awake ? 'happy' : 'sleep',
  line: awake
    ? pick([t('你真棒！'), t('今天学得好认真！'), t('我最喜欢学单词了！')])
    : t('呼噜……复习一下我就醒。')
})
