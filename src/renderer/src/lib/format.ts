import { getLanguage, t } from './i18n'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms)
  return `${formatDate(ms)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** When a card is next due, relative to now: "已到期", "20分钟后", "明天", "5天后". */
export function formatDue(due: number, now = Date.now()): string {
  const diff = due - now
  if (diff <= 0) return t('已到期')
  if (diff < HOUR) return t('{n}分钟后', { n: Math.max(1, Math.round(diff / MIN)) })
  if (diff < DAY) return t('{n}小时后', { n: Math.round(diff / HOUR) })
  const days = Math.round(diff / DAY)
  if (days === 1) return t('明天')
  if (days < 60) return t('{n}天后', { n: days })
  if (days < 730) return t('{n}个月后', { n: Math.round(days / 30) })
  return t('{n}年后', { n: Math.round(days / 365) })
}

export function formatDays(days: number): string {
  if (days < 1) return t('{n}小时', { n: Math.max(1, Math.round(days * 24)) })
  if (days < 60) return t('{n}天', { n: Math.round(days * 10) / 10 })
  if (days < 730) return t('{n}个月', { n: Math.round(days / 3) / 10 })
  return t('{n}年', { n: Math.round(days / 36.5) / 10 })
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / MIN)
  if (ms <= 0) return t('{n}分钟', { n: 0 })
  if (minutes < 1) return t('{n}秒', { n: Math.max(1, Math.round(ms / 1000)) })
  if (minutes < 60) return t('{n}分钟', { n: minutes })
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? t('{h}小时{m}分钟', { h, m }) : t('{n}小时', { n: h })
}

/** Today's date as the review page heads it: "11月18日 · 星期三", "Wednesday, November 18". */
export function formatToday(now = new Date()): string {
  if (getLanguage() === 'en') {
    return now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  }
  const weekday = '日一二三四五六'[now.getDay()] // i18n-ignore: Chinese only
  return `${now.getMonth() + 1}月${now.getDate()}日 · 星期${weekday}` // i18n-ignore
}

export function percent(ratio: number | null | undefined, digits = 0): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '—'
  return `${(ratio * 100).toFixed(digits)}%`
}

/** 1,284 · 12.9K · 3.4M: compact from ten thousand up. */
export function compact(n: number): string {
  if (Math.abs(n) < 10_000) return n.toLocaleString('en-US')
  if (Math.abs(n) < 1_000_000) return `${Math.round(n / 100) / 10}K`
  return `${Math.round(n / 100_000) / 10}M`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
