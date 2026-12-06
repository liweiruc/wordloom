import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { BadgeBook, BadgeId } from '../../../../shared/types'
import { Confetti } from '../../components/Confetti'
import { Button, Kbd } from '../../components/ui'
import { t } from '../../lib/i18n'
import { formatDate } from '../../lib/format'
import { useSfx } from '../../lib/sfx'

// What each sticker looks like and says. Which ones are earned is worked out in
// src/main/fun/badges.ts.
const STICKERS: Record<BadgeId, { emoji: string; name: string; desc: string }> = {
  'first-review': { emoji: '🌱', name: '第一步', desc: '完成第一次复习' },
  'words-10': { emoji: '📗', name: '小小词汇家', desc: '学过 10 个词' },
  'words-50': { emoji: '📚', name: '词汇达人', desc: '学过 50 个词' },
  'words-100': { emoji: '💯', name: '百词小将', desc: '学过 100 个词' },
  'words-300': { emoji: '🏰', name: '词汇城堡', desc: '学过 300 个词' },
  'mastered-1': { emoji: '🌸', name: '第一朵花', desc: '第一个词达到「已掌握」' },
  'mastered-10': { emoji: '💐', name: '小花园', desc: '10 个词达到「已掌握」' },
  'mastered-50': { emoji: '🌳', name: '大森林', desc: '50 个词达到「已掌握」' },
  'streak-3': { emoji: '🔥', name: '三天不断', desc: '连续学习 3 天' },
  'streak-7': { emoji: '🗓️', name: '一周不断', desc: '连续学习 7 天' },
  'streak-30': { emoji: '🏆', name: '月度冠军', desc: '连续学习 30 天' },
  'combo-10': { emoji: '⚡', name: '十连对', desc: '复习时连续答对 10 个' },
  'combo-25': { emoji: '🚀', name: '二十五连对', desc: '复习时连续答对 25 个' },
  comeback: { emoji: '💪', name: '逆袭', desc: '把忘记的词重新答对' },
  'early-bird': { emoji: '🐦', name: '早起的鸟儿', desc: '早上 8 点前学习' },
  'game-first': { emoji: '🎮', name: '初来乐园', desc: '玩第一局游戏' },
  'games-20': { emoji: '🎡', name: '游戏高手', desc: '玩 20 局游戏' },
  'listen-perfect': { emoji: '👂', name: '顺风耳', desc: '听写一局全对（至少 5 个词）' },
  'match-perfect': { emoji: '🧩', name: '配对专家', desc: '配对一局零失误' },
  'scramble-perfect': { emoji: '🪄', name: '字母魔术师', desc: '拼字母一局全对' },
  'sprint-20': { emoji: '🐆', name: '飞毛腿', desc: '60 秒挑战答对 20 个' }
}

/** Every sticker: earned ones in colour with their date, the rest greyed out as goals. */
export function StickerBook({ book }: { book: BadgeBook }): React.JSX.Element {
  const earned = book.badges.filter((b) => b.earnedAt !== null).length
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-xl font-semibold">{t('贴纸册')}</h2>
        <span className="text-sm text-ink-2 tabular">
          {t('已收集 {n} / {total}', { n: earned, total: book.badges.length })}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3 lg:grid-cols-4">
        {book.badges.map((b) => {
          const s = STICKERS[b.id]
          const got = b.earnedAt !== null
          return (
            <div
              key={b.id}
              className={`flex flex-col items-center rounded-2xl border px-3 py-4 text-center ${
                got
                  ? 'border-[var(--border)] bg-surface'
                  : 'border-dashed border-[var(--border)] bg-transparent'
              }`}
            >
              <span className={`text-4xl ${got ? '' : 'opacity-30 grayscale'}`}>{s.emoji}</span>
              <span className={`mt-2 font-semibold ${got ? 'text-ink' : 'text-ink-3'}`}>
                {t(s.name)}
              </span>
              <span className="mt-0.5 text-xs text-ink-2">{t(s.desc)}</span>
              {got ? (
                <span className="mt-1.5 text-[11px] text-ink-3">{formatDate(b.earnedAt!)}</span>
              ) : (
                b.need > 1 && (
                  <span className="mt-1.5 w-full">
                    <span className="mx-auto block h-1.5 max-w-[120px] overflow-hidden rounded-full bg-surface-3">
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{ width: `${(b.have / b.need) * 100}%` }}
                      />
                    </span>
                    <span className="mt-1 block text-[11px] text-ink-3 tabular">
                      {b.have} / {b.need}
                    </span>
                  </span>
                )
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** The celebration for stickers just earned, over the whole window (drawn into <body>). */
export function NewStickers({
  ids,
  onClose
}: {
  ids: BadgeId[]
  onClose(): void
}): React.JSX.Element {
  const sfx = useSfx()
  useEffect(() => {
    sfx('badge')
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    // Capturing, so the Enter does not also reach the page underneath.
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
    // Once, when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <div
      role="dialog"
      aria-modal
      aria-label={t('获得新贴纸！')}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-6"
      onClick={onClose}
    >
      <Confetti />
      <div
        className="animate-pop w-full max-w-lg rounded-3xl bg-surface p-8 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-2xl font-semibold">{t('获得新贴纸！')}</h2>
        <div className="mt-6 flex flex-wrap justify-center gap-5">
          {ids.map((id, i) => (
            <div
              key={id}
              className="animate-pop flex w-28 flex-col items-center"
              style={{ animationDelay: `${0.15 + i * 0.12}s` }}
            >
              <span className="text-6xl">{STICKERS[id].emoji}</span>
              <span className="mt-2 font-semibold">{t(STICKERS[id].name)}</span>
              <span className="mt-0.5 text-xs text-ink-2">{t(STICKERS[id].desc)}</span>
            </div>
          ))}
        </div>
        <Button size="lg" variant="primary" className="mt-8" onClick={onClose}>
          {t('收下')}
          <Kbd>Enter</Kbd>
        </Button>
      </div>
    </div>,
    document.body
  )
}
