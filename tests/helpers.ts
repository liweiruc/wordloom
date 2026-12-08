import type { DB } from '../src/main/db/connection'
import { commitImport } from '../src/main/import/commit'
import { saveEnrichment } from '../src/main/library/words'
import type { LlmClient, LlmReply } from '../src/main/llm/client'
import type { SenseDraft } from '../src/main/llm/validate'

export interface FakeCall {
  system: string
  user: string
}

/** Stands in for the DeepSeek client: each request gets the next scripted reply. */
type Scripted = string | Partial<LlmReply>

export function fakeClient(replies: (Scripted | ((call: FakeCall) => Scripted))[]): {
  client: LlmClient
  calls: FakeCall[]
} {
  const calls: FakeCall[] = []
  const client = {
    model: 'fake-model',
    async completeJson(system: string, user: string): Promise<LlmReply> {
      const call = { system, user }
      calls.push(call)
      const next = replies.shift()
      if (next === undefined) throw new Error(`unexpected LLM call #${calls.length}: ${user}`)
      const value = typeof next === 'function' ? next(call) : next
      const reply = typeof value === 'string' ? { text: value } : value
      return {
        text: '',
        finishReason: 'stop',
        usage: { promptTokens: 100, completionTokens: 50, cacheHitTokens: 80 },
        durationMs: 5,
        model: 'fake-model',
        ...reply
      }
    }
  } as unknown as LlmClient
  return { client, calls }
}

export function sense(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    pos: 'v.',
    def_en: 'to move with small quick movements from side to side',
    def_zh: '扭动；摆动',
    synonyms: ['squirm', 'twist'],
    register: 'neutral',
    example_en: 'The baby giggled and tried to wiggle out of her jacket.',
    example_zh: '宝宝咯咯笑着，想扭动着从外套里钻出来。',
    cloze: ['wiggle'],
    ...overrides
  }
}

export function entry(
  input: string,
  senses: Record<string, unknown>[],
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    input,
    headword: input,
    ipa_uk: '/ˈwɪɡ.əl/',
    ipa_us: '/ˈwɪɡ.əl/',
    variants: [],
    senses,
    ...extra
  }
}

export const reply = (entries: unknown[]): string => JSON.stringify({ entries })

function draft(headword: string, defs: string[]): SenseDraft[] {
  return defs.map((def, i) => ({
    pos: 'n.',
    defEn: def,
    defZh: `${headword}的意思${i + 1}`,
    synonyms: [],
    register: 'neutral',
    exampleEn: `Here is the ${headword} number ${i + 1}.`,
    exampleZh: '例句',
    cloze: [headword]
  }))
}

/**
 * Adds words with finished entries: `words` maps each headword to its number of senses. The
 * Chinese definition of each sense is "<headword>的意思<n>", so tests can tell them apart.
 */
export function seedWords(
  db: DB,
  words: Record<string, number>,
  now: number
): Record<string, number> {
  commitImport(
    db,
    {
      listName: 'l',
      sourceFile: null,
      items: Object.keys(words).map((headword) => ({ headword }))
    },
    now
  )
  const ids: Record<string, number> = {}
  for (const [headword, senses] of Object.entries(words)) {
    const { id } = db.prepare('SELECT id FROM words WHERE norm = ?').get(headword) as { id: number }
    ids[headword] = id
    saveEnrichment(
      db,
      id,
      {
        headword,
        ipaUk: '/x/',
        ipaUs: '/x/',
        variants: [],
        senses: draft(
          headword,
          Array.from({ length: senses }, (_, i) => `meaning ${i} of something`)
        )
      },
      { model: 'm', promptVersion: 1, maxSenses: 4, now }
    )
  }
  return ids
}

/** Takes away what migrations 4 to 6 added (games, stickers, the pet), to migrate from before. */
export function dropFun(db: DB): void {
  db.exec(`
    DROP TABLE game_rounds; DROP TABLE badges;
    DROP TABLE pet; DROP TABLE pet_items; DROP TABLE pet_gifts;
    ALTER TABLE review_logs DROP COLUMN bonus;
  `)
}
