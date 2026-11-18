import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../src/main/db/connection'
import { loadSettings, saveSettings } from '../src/main/db/settings'
import { EN } from '../src/renderer/src/lib/en'
import { getLanguage, listName, setLanguage, t, tm } from '../src/renderer/src/lib/i18n'

const ROOT = join(__dirname, '..')
const CJK = /[一-鿿]/

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

interface Found {
  /** Chinese single-quoted string literals. */
  literals: { text: string; where: string }[]
  /** Chinese anywhere else: JSX text or a template literal that was not wrapped. */
  stray: string[]
}

// Comments are skipped, and so is a line marked i18n-ignore (Chinese meant to stay Chinese).
function scan(paths: string[]): Found {
  const found: Found = { literals: [], stray: [] }
  for (const path of paths) {
    readFileSync(path, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (line.includes('i18n-ignore')) return
        const where = `${relative(ROOT, path)}:${i + 1}`
        const code = line
          .replace(/^\s*(\*|\/\/|--).*$/, '')
          .replace(/\/\*.*?\*\//g, '')
          .replace(/'((?:[^'\\]|\\.)*)'/g, (_, text: string) => {
            if (CJK.test(text)) found.literals.push({ text, where })
            return "''"
          })
          .replace(/\s\/\/.*$/, '')
        if (CJK.test(code)) found.stray.push(`${where}: ${line.trim()}`)
      })
  }
  return found
}

describe('the English interface', () => {
  const ui = scan([
    ...files(join(ROOT, 'src/renderer/src')).filter((p) => !p.endsWith('en.ts')),
    join(ROOT, 'src/shared/types.ts'),
    join(ROOT, 'src/web/bridge.ts')
  ])

  it('has a translation for every Chinese string', () => {
    const missing = ui.literals.filter((l) => EN[l.text] === undefined)
    expect(missing.map((l) => `${l.where}: ${l.text}`)).toEqual([])
  })

  it('leaves no Chinese text outside a translated string', () => {
    expect(ui.stray).toEqual([])
  })

  it('has no translations nothing uses', () => {
    const used = new Set(ui.literals.map((l) => l.text))
    // Messages from the app logic, and the joining punctuation, are not literals of the
    // interface.
    const logic = new Set(scan(logicFiles()).literals.map((l) => l.text))
    const unused = Object.keys(EN).filter(
      (k) => !used.has(k) && !logic.has(k) && CJK.test(k) && !TEMPLATED_LOGIC.has(k)
    )
    expect(unused).toEqual([])
  })
})

// The app logic's messages, worded in Chinese, are translated where they are shown.
function logicFiles(): string[] {
  return [
    ...files(join(ROOT, 'src/main')).filter((p) => !/[\\/](prompts|db)[\\/]|parsers\.ts$/.test(p)),
    join(ROOT, 'src/web/worker.ts'),
    join(ROOT, 'src/web/store.ts')
  ]
}

// Messages the app logic builds with values in them; each has a sample below.
const TEMPLATED_LOGIC = new Set([
  '连接成功，但没有模型「{model}」。可用：{models}',
  '连接成功，模型「{model}」可用。',
  '这段 JSON 读不出来：{error}',
  '第 {n} 项不是词条',
  '第 {n} 项「{word}」不是英文单词或短语',
  '第 {n} 项没有词头',
  '词库里已经有「{word}」了。',
  '没能生成「{word}」的词条：{problems}',
  '请求太频繁或余额不足。',
  '<1分钟',
  '<1天',
  '>1年'
])

describe('messages from the app logic', () => {
  beforeEach(() => setLanguage('en'))
  afterEach(() => setLanguage('zh'))

  it('are all translated', () => {
    // A fragment the lookup cuts out of a message, not a message.
    const fragments = new Set(['，稍后会自动重试'])
    const untranslated = scan(logicFiles())
      .literals.filter((l) => !fragments.has(l.text) && tm(l.text) === l.text)
      .map((l) => `${l.where}: ${l.text}`)
    expect(untranslated).toEqual([])
  })

  it('are translated with their values in them', () => {
    expect(tm('词库里已经有「wiggle」了。')).toBe('“wiggle” is already in the library.')
    expect(tm('连接成功，模型「deepseek-chat」可用。')).toBe(
      'Connected; the model “deepseek-chat” is available.'
    )
    expect(tm('第 3 项「你好」不是英文单词或短语')).toBe(
      'Item 3, “你好”, is not an English word or phrase'
    )
    expect(tm('没能生成「zzz」的词条：模型没有给出词条')).toBe(
      "Couldn't generate an entry for “zzz”: the model gave no entry"
    )
    expect(tm('请求太频繁或余额不足。')).toBe('Too many requests, or the balance has run out.')
  })

  it('include the intervals and stability ranges, with numbers', () => {
    expect(['<1分钟', '10分钟', '1天', '4天', '3.2个月', '1.5年'].map(tm)).toEqual([
      '<1 min',
      '10 min',
      '1 day',
      '4 days',
      '3.2 months',
      '1.5 years'
    ])
    expect(['<1天', '1–7天', '90–365天', '>1年'].map(tm)).toEqual([
      '<1 day',
      '1–7 days',
      '90–365 days',
      '>1 year'
    ])
  })

  it('pass through what has no translation, and anything in Chinese mode', () => {
    expect(tm('def_en is empty')).toBe('def_en is empty')
    setLanguage('zh')
    expect(tm('这个词已经不存在了。')).toBe('这个词已经不存在了。')
  })
})

describe('t()', () => {
  afterEach(() => setLanguage('zh'))

  it('is the Chinese itself in Chinese, with the values filled in', () => {
    expect(getLanguage()).toBe('zh')
    expect(t('共 {n} 个词', { n: 3 })).toBe('共 3 个词')
  })

  it('picks the English word form by number', () => {
    setLanguage('en')
    expect(t('共 {n} 个词', { n: 1 })).toBe('1 word')
    expect(t('共 {n} 个词', { n: 2 })).toBe('2 words')
    expect(t('不在词典里的话')).toBe('不在词典里的话')
  })

  it('shows the default list in the interface language and other lists as named', () => {
    setLanguage('en')
    expect(listName('生词本')).toBe('My Words')
    expect(listName('考研词汇')).toBe('考研词汇')
  })
})

describe('the language setting', () => {
  it('is Chinese until changed, also for settings saved before it existed', () => {
    const db = openDatabase(':memory:')
    db.prepare("INSERT INTO settings (key, value) VALUES ('app', ?)").run(
      JSON.stringify({ display: { chineseDisplay: 'always' } })
    )
    expect(loadSettings(db).display.language).toBe('zh')
    expect(saveSettings(db, { display: { language: 'en' } }).display).toMatchObject({
      language: 'en',
      chineseDisplay: 'always'
    })
  })
})
