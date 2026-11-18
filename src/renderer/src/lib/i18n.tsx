import { Fragment, type ReactNode } from 'react'
import { DEFAULT_LIST_NAME, type Language } from '../../../shared/types'
import { EN } from './en'

// The interface is written in Chinese, and the Chinese text is the key: t('保存') is '保存' in
// Chinese and EN['保存'] in English, so a string without a translation still shows, in Chinese.
//
// Templates take values by name, t('共 {n} 个词', { n: 3 }). An English template can pick a
// word form by number: '{n} {n|word|words}' reads "1 word", "3 words".

const STORAGE_KEY = 'wordloom.language'

// The language is kept in the settings too; this copy lets the first screen, drawn before the
// settings have loaded, already be in it.
function cached(): Language {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

let current: Language = cached()
applyToDocument()

function applyToDocument(): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current === 'en' ? 'en' : 'zh-CN'
  }
}

export function getLanguage(): Language {
  return current
}

/** Switches the language for what is drawn from now on; the app redraws itself after. */
export function setLanguage(language: Language): void {
  if (language === current) return
  current = language
  applyToDocument()
  try {
    localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // Without storage the settings still carry the language, just a moment later.
  }
}

type Value = string | number

const PLURAL = /\{(\w+)\|([^|}]*)\|([^}]*)\}/g
const SLOT = /\{(\w+)\}/g

function plurals(template: string, vars: Record<string, unknown>): string {
  return template.replace(PLURAL, (_, name: string, one: string, many: string) =>
    Number(vars[name]) === 1 ? one : many
  )
}

function fill(template: string, vars?: Record<string, Value>): string {
  if (!vars) return template
  return plurals(template, vars).replace(SLOT, (slot, name: string) =>
    name in vars ? String(vars[name]) : slot
  )
}

function template(zh: string): string {
  return current === 'en' ? (EN[zh] ?? zh) : zh
}

/** The interface text for `zh`, in the current language. */
export function t(zh: string, vars?: Record<string, Value>): string {
  return fill(template(zh), vars)
}

/** Like t(), for text with elements in it: tn('共 {n} 个', { n: <b>3</b> }). */
export function tn(zh: string, vars: Record<string, ReactNode>): ReactNode {
  const text = plurals(template(zh), vars)
  const parts: ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(SLOT)) {
    if (!(m[1] in vars)) continue
    parts.push(text.slice(at, m.index), vars[m[1]])
    at = m.index + m[0].length
  }
  parts.push(text.slice(at))
  return parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)
}

// ---------- messages from the app logic ----------

// The app logic (the main process, or the web app's worker) words its errors and labels in
// Chinese, values and all: "词库里已经有「wiggle」了。". They are translated where they are
// shown, by matching them against the templates. {n}, {m} and {k} stand for numbers.
interface Pattern {
  re: RegExp
  names: string[]
  en: string
}

let patterns: Pattern[] | null = null

function compile(): Pattern[] {
  return Object.entries(EN)
    .filter(([zh]) => /\{\w+\}/.test(zh))
    .sort(([a], [b]) => b.length - a.length)
    .map(([zh, en]) => {
      const names: string[] = []
      const source = zh
        .split(SLOT)
        .map((part, i) => {
          if (i % 2 === 0) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          names.push(part)
          return /^[nmk]$/.test(part) ? '([\\d.,<>+–-]+)' : '(.+?)'
        })
        .join('')
      return { re: new RegExp(`^${source}$`, 's'), names, en }
    })
}

/** A message from the app logic, in the current language. */
export function tm(message: string): string {
  if (current !== 'en') return message
  const exact = EN[message]
  if (exact !== undefined) return exact
  patterns ??= compile()
  for (const p of patterns) {
    const m = p.re.exec(message)
    if (!m) continue
    const vars: Record<string, Value> = {}
    p.names.forEach((name, i) => {
      vars[name] = EN[m[i + 1]] ?? m[i + 1]
    })
    return fill(p.en, vars)
  }
  return message
}

/**
 * A list's name as shown. The list that looked-up words go to is named 生词本 in the data; it
 * is shown in the interface's language. Other lists are named by the person.
 */
export function listName(name: string): string {
  return name === DEFAULT_LIST_NAME ? t(DEFAULT_LIST_NAME) : name
}
