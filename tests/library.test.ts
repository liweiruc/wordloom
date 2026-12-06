import { describe, expect, it } from 'vitest'
import { exportCsv, exportJson } from '../src/main/data/export'
import { openDatabase, type DB } from '../src/main/db/connection'
import { migrate, SCHEMA_VERSION } from '../src/main/db/migrations'
import { DEFAULT_SETTINGS } from '../src/main/db/settings'
import { commitImport } from '../src/main/import/commit'
import { getWordDetail, listWords, saveEnrichment, updateSense } from '../src/main/library/words'
import type { SenseDraft } from '../src/main/llm/validate'
import { makeScheduler } from '../src/main/srs/scheduler'
import { loadCardContent } from '../src/main/srs/session'

const NOW = new Date(2026, 9, 25, 10, 0, 0).getTime()
const scheduler = makeScheduler({ ...DEFAULT_SETTINGS.study })
// The CSV starts with a byte-order mark so that Excel reads the Chinese as UTF-8.
const BOM = String.fromCharCode(0xfeff)

function sense(pos: string, defEn: string, synonyms: string[]): SenseDraft {
  return {
    pos,
    defEn,
    defZh: '释义',
    synonyms,
    register: 'neutral',
    exampleEn: 'Try not to wiggle during the photo.',
    exampleZh: '拍照时别乱动。',
    cloze: ['wiggle']
  }
}

// A word with two senses: one with synonyms and one without.
function wiggle(): { db: DB; wordId: number } {
  const db = openDatabase(':memory:')
  commitImport(db, { listName: 'l', sourceFile: null, items: [{ headword: 'wiggle' }] }, NOW)
  const { id } = db.prepare('SELECT id FROM words').get() as { id: number }
  saveEnrichment(
    db,
    id,
    {
      headword: 'wiggle',
      ipaUk: '/x/',
      ipaUs: '/x/',
      variants: [],
      senses: [
        sense('v.', 'to move with small quick movements', ['squirm', 'twist']),
        sense('n.', 'a small quick movement', [])
      ]
    },
    { model: 'm', promptVersion: 2, maxSenses: 4, now: NOW }
  )
  return { db, wordId: id }
}

describe('the library filtered by learning stage', () => {
  // Each word gets two cards, put in the given states: [state, stability, suspended?].
  type CardSetup = [number, number, boolean?]
  const words: Record<string, CardSetup[]> = {
    fresh: [
      [0, 0],
      [0, 0]
    ],
    learning: [
      [1, 1],
      [2, 30]
    ],
    relearning: [
      [3, 2],
      [0, 0]
    ],
    young: [
      [2, 5],
      [2, 30]
    ],
    halfway: [
      [2, 30],
      [0, 0]
    ],
    mastered: [
      [2, 30],
      [2, 21]
    ],
    // The suspended card counts for nothing.
    masteredRest: [
      [2, 40],
      [1, 1, true]
    ]
  }

  function library(): DB {
    const db = openDatabase(':memory:')
    const headwords = [...Object.keys(words), 'waiting']
    commitImport(
      db,
      { listName: 'l', sourceFile: null, items: headwords.map((headword) => ({ headword })) },
      NOW
    )
    for (const [headword, cards] of Object.entries(words)) {
      const { id } = db.prepare('SELECT id FROM words WHERE headword = ?').get(headword) as {
        id: number
      }
      saveEnrichment(
        db,
        id,
        {
          headword,
          ipaUk: '',
          ipaUs: '',
          variants: [],
          senses: [sense('v.', 'one', []), sense('n.', 'two', [])]
        },
        { model: 'm', promptVersion: 2, maxSenses: 4, now: NOW }
      )
      const ids = db
        .prepare(
          'SELECT c.id FROM cards c JOIN senses s ON s.id = c.sense_id WHERE c.word_id = ? ORDER BY s.ord'
        )
        .all(id) as { id: number }[]
      cards.forEach(([state, stability, suspended], i) =>
        db
          .prepare('UPDATE cards SET state = ?, stability = ?, suspended = ? WHERE id = ?')
          .run(state, stability, suspended ? 1 : 0, ids[i].id)
      )
    }
    return db
  }

  const stage = (db: DB, s: 'new' | 'learning' | 'young' | 'mature'): string[] =>
    listWords(db, { stage: s, sort: 'alpha' }).items.map((w) => w.headword)

  it('puts each word with cards in exactly one stage', () => {
    const db = library()
    expect(stage(db, 'new')).toEqual(['fresh'])
    expect(stage(db, 'learning')).toEqual(['learning', 'relearning'])
    expect(stage(db, 'young')).toEqual(['halfway', 'young'])
    expect(stage(db, 'mature')).toEqual(['mastered', 'masteredRest'])
    expect(listWords(db, { stage: 'all' }).total).toBe(8)
  })
})

describe('synonyms in the library', () => {
  it('are stored with each sense and read back', () => {
    const { db, wordId } = wiggle()
    const detail = getWordDetail(db, scheduler, wordId, NOW)
    expect(detail.senses.map((s) => s.synonyms)).toEqual([['squirm', 'twist'], []])
  })

  it('can be replaced, tidied and cleared by hand', () => {
    const { db, wordId } = wiggle()
    const first = (): ReturnType<typeof getWordDetail>['senses'][number] =>
      getWordDetail(db, scheduler, wordId, NOW).senses[0]

    updateSense(db, first().id, { synonyms: ['rebuff', ' snub ', '扭动', 'Rebuff'] })
    expect(first().synonyms).toEqual(['rebuff', 'snub'])
    expect(first().userEdited).toBe(true)

    // Leaving the field out changes nothing; an empty list is a real edit.
    updateSense(db, first().id, { defZh: '别的释义' })
    expect(first().synonyms).toEqual(['rebuff', 'snub'])
    updateSense(db, first().id, { synonyms: [] })
    expect(first().synonyms).toEqual([])
  })

  it('go onto the study card, for its sense and for the other senses', () => {
    const { db } = wiggle()
    const { id } = db
      .prepare('SELECT c.id FROM cards c JOIN senses s ON s.id = c.sense_id WHERE s.ord = 0')
      .get() as { id: number }
    const card = loadCardContent(db, id)
    expect(card?.synonyms).toEqual(['squirm', 'twist'])
    expect(card?.otherSenses).toMatchObject([
      { pos: 'n.', defEn: 'a small quick movement', defZh: '释义', synonyms: [] }
    ])
  })
})

describe('the other senses on a study card', () => {
  const cardOf = (db: DB, ord: number): number =>
    (
      db
        .prepare('SELECT c.id FROM cards c JOIN senses s ON s.id = c.sense_id WHERE s.ord = ?')
        .get(ord) as { id: number }
    ).id

  it('come with their example sentence', () => {
    const { db } = wiggle()
    expect(loadCardContent(db, cardOf(db, 0))?.otherSenses[0].example).toEqual({
      en: 'Try not to wiggle during the photo.',
      zh: '拍照时别乱动。',
      cloze: ['wiggle']
    })
  })

  it('say whether they have been studied', () => {
    const { db } = wiggle()
    const studied = (): boolean | undefined =>
      loadCardContent(db, cardOf(db, 0))?.otherSenses[0].studied
    expect(studied()).toBe(false)
    db.prepare('UPDATE cards SET reps = 1, state = 2 WHERE id = ?').run(cardOf(db, 1))
    expect(studied()).toBe(true)
  })

  it('are in the exports', () => {
    const { db } = wiggle()
    const json = JSON.parse(exportJson(db)) as { words: { senses: { synonyms: string[] }[] }[] }
    expect(json.words[0].senses.map((s) => s.synonyms)).toEqual([['squirm', 'twist'], []])

    const [header, row] = exportCsv(db).replace(BOM, '').split('\r\n')
    expect(header.split(',')).toContain('synonyms')
    expect(row).toContain('squirm; twist')
  })

  it('start out empty for a database made before they existed', () => {
    const db = openDatabase(':memory:')
    // Put the database back the way version 1 left it, with a sense already in it.
    db.exec('ALTER TABLE senses DROP COLUMN synonyms')
    db.exec(
      'DROP TABLE lookups; DROP TABLE game_rounds; DROP TABLE badges; DROP TABLE pet; DROP TABLE pet_items'
    )
    db.pragma('user_version = 1')
    db.exec("INSERT INTO words (headword, norm, created_at) VALUES ('wiggle', 'wiggle', 0)")
    db.exec(
      "INSERT INTO senses (word_id, ord, pos, def_en, def_zh) VALUES (1, 0, 'v.', 'to move', '扭动')"
    )

    migrate(db)

    expect(db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    expect(db.prepare('SELECT synonyms FROM senses').get()).toEqual({ synonyms: '[]' })
  })
})
