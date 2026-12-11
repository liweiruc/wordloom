// End-to-end run of the web app (`npm run build:web` first):
//   npm run e2e:web -- [screenshot-dir]
// Serves dist-web under /wordloom/, as GitHub Pages does, and drives it in Microsoft Edge at
// iPad sizes: restores a database written the way the Windows app writes it through 设置 →
// 从文件恢复, with the pet adopted there, dresses the pet, studies, imports a GBK file and pastes an entry, looks a word up, backs up and
// restores, exports, reloads offline, opens a second tab, and checks that the API key never
// reaches an export.
/// <reference lib="dom" />
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import iconv from 'iconv-lite'
import { chromium, type Page } from 'playwright-core'
import { preview } from 'vite'
import { openDatabase } from '../src/main/db/connection'
import type { WordloomApi } from '../src/shared/api'
import { GIFT_STARS, type PetView } from '../src/shared/types'
import { petDrawn } from './e2e-pet'
import { bringPet, CHAT_ENTRIES, chatReply, seed } from './e2e-seed'

// The API the web app's bridge puts on window. page.evaluate callbacks run inside the page,
// so each one reaches it through window itself; only this type crosses over.
type Bridge = { api: WordloomApi }

const root = resolve(__dirname, '..')
const shots = resolve(process.argv[2] ?? join(root, 'out', 'e2e-web'))
mkdirSync(shots, { recursive: true })

// An 11-inch iPad Air, both ways round.
const LANDSCAPE = { width: 1180, height: 820 }
const PORTRAIT = { width: 820, height: 1180 }

const failures: string[] = []
function check(ok: boolean, failure: string): void {
  if (!ok) failures.push(failure)
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(350)
  await page.screenshot({ path: join(shots, `${name}.png`) })
  console.log('screenshot', name)
}

function countWords(file: string): number {
  const db = openDatabase(file)
  const { n } = db.prepare('SELECT count(*) AS n FROM words').get() as { n: number }
  db.close()
  return n
}

const getPet = (page: Page): Promise<PetView> =>
  page.evaluate(() => (window as unknown as Bridge).api.pet.get())

async function wordTotal(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const api = (window as unknown as Bridge).api
    return (await api.words.list({ limit: 1 })).total
  })
}

// After a restore the worker swaps the database in, then has the page reload.
async function reloadAfter(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load', { timeout: 30_000 }), action()])
}

async function download(page: Page, button: string | RegExp): Promise<[string, Buffer]> {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click()
  ])
  return [file.suggestedFilename(), readFileSync(await file.path())]
}

async function main(): Promise<void> {
  const work = mkdtempSync(join(tmpdir(), 'wordloom-e2e-web-'))
  // What someone moving to the iPad brings along: a database from the Windows app.
  const seeded = join(work, 'wordloom-seeded.db')
  seed(seeded)
  const petStars = bringPet(seeded, '团团')
  const seededWords = countWords(seeded)
  console.log('seeded', seededWords, 'words in', seeded)

  const server = await preview({
    configFile: join(root, 'vite.web.config.mts'),
    base: '/wordloom/',
    logLevel: 'warn'
  })
  const url = server.resolvedUrls!.local[0]
  const browser = await chromium.launch({ channel: 'msedge' })
  const context = await browser.newContext({ viewport: LANDSCAPE })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(String(err)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('dialog', (dialog) => void dialog.accept())

  try {
    console.log('open', url)
    await page.goto(url)
    // The app opens on 查词.
    await page.getByLabel('要查的词').waitFor()
    await page.getByRole('link', { name: '设置' }).click()
    await page.waitForSelector('text=DeepSeek')
    await shot(page, '01-settings-empty')

    // ---- move in: the Windows database through 从文件恢复 ----
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: '从文件恢复…' }).click()
    ])
    await reloadAfter(page, () => chooser.setFiles(seeded))
    check((await wordTotal(page)) === seededWords, 'the restored database lacks words')
    await page.getByRole('link', { name: '复习', exact: true }).click()
    await page.waitForSelector('text=/开始学习|继续学习/')
    await shot(page, '02-today')

    // ---- the pet, brought along: paint it, try a cape on and spend its stars on a bow ----
    await page.getByRole('link', { name: '衣橱', exact: true }).click()
    await page.getByRole('heading', { name: '团团的衣橱' }).waitFor()
    check(await petDrawn(page, '团团'), 'the pet that came along was not drawn')
    check((await getPet(page)).stars.balance === petStars, 'the pet lost its stars on the way')
    await page.getByRole('button', { name: '浅蓝' }).click()
    await shot(page, '02a-paint')
    await page.getByRole('button', { name: /薄星云披风/ }).click()
    await page.getByRole('button', { name: `还差 ${700 - petStars} 颗星星` }).waitFor()
    await page.waitForTimeout(900)
    await shot(page, '02b-try-on')
    await page.getByRole('button', { name: /小蝴蝶结/ }).click()
    await page.getByRole('button', { name: '150 颗星星买下' }).click()
    await page.waitForSelector('text=谢谢你！已经放进衣橱了。')
    const bought = await getPet(page)
    check(
      bought.pet?.tone === 'sky' &&
        bought.pet.wearing.join() === 'bow' &&
        bought.stars.balance === petStars - 150,
      `the bow was not bought and worn: ${JSON.stringify(bought)}`
    )
    await page.getByRole('button', { name: /我的衣橱/ }).click()
    await page.getByRole('button', { name: /小蝴蝶结/ }).click()
    await page.waitForSelector('text=收着')
    check((await getPet(page)).pet?.wearing.length === 0, 'the bow did not come off')
    await page.getByRole('button', { name: /小蝴蝶结/ }).click()
    await page.waitForSelector('text=穿着')
    check((await getPet(page)).pet?.wearing.join() === 'bow', 'the bow did not go back on')
    const broken = await page.evaluate(
      () => [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length
    )
    check(broken === 0, `${broken} pictures in the wardrobe did not load`)
    await page.waitForTimeout(1500)
    await shot(page, '02c-wardrobe')
    await page.emulateMedia({ colorScheme: 'dark' })
    await shot(page, '02d-wardrobe-dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.getByRole('link', { name: '复习', exact: true }).click()
    await page.waitForSelector('text=/开始学习|继续学习/')
    check(await petDrawn(page, '团团'), 'the pet was not drawn on the review page')
    await shot(page, '02e-today-pet')

    // ---- study the round to its end, every answer right ----
    await page.getByRole('button', { name: /开始学习|继续学习/ }).click()
    await page.waitForFunction(
      () =>
        document.body.innerText.includes('记住了，开始测试') ||
        document.querySelector('input[aria-label="答案"]') !== null
    )
    let answered = 0
    for (let guard = 0; guard < 60; guard++) {
      const step = await page.evaluate(() => (window as unknown as Bridge).api.study.current())
      if (!step || step.kind === 'done') break
      if (step.kind === 'intro') {
        await page.waitForSelector('text=记住了，开始测试')
        await page.keyboard.press('Enter')
        await page.waitForTimeout(150)
        continue
      }
      if (answered === 0) {
        check(await petDrawn(page, '团团'), 'the pet was not drawn beside the card')
        await shot(page, '03-cloze')
      }
      await page.getByLabel('答案').fill(step.card.example.cloze.join(' '))
      await page.keyboard.press('Enter')
      await page.waitForSelector('text=建议 · Enter')
      if (answered === 4) {
        await page.waitForSelector('text=连对 5 个，太厉害了！')
        await page.waitForSelector('text=/再送你 \\d 颗星星/')
        await shot(page, '04c-five-in-a-row')
      }
      if (answered === 0) {
        await shot(page, '04-verdict')
        await page.setViewportSize(PORTRAIT)
        await shot(page, '04a-verdict-portrait')
        await page.setViewportSize(LANDSCAPE)
      }
      await page.keyboard.press('Enter')
      await page.waitForTimeout(150)
      answered++
    }
    check(answered >= 5, `answered ${answered} cards, expected at least 5`)

    // ---- the present for studying today ----
    // The seed's six weeks of study earn stickers the first time they are checked.
    const keepStickers = async (): Promise<boolean> => {
      const dialog = page.getByRole('dialog', { name: '获得新贴纸！' })
      const shown = await dialog
        .waitFor({ timeout: 3000 })
        .then(() => true)
        .catch(() => false)
      if (shown) {
        await page.waitForTimeout(500)
        await shot(page, `06-stickers-${Date.now()}`)
        await dialog.getByRole('button', { name: /收下/ }).click()
        await dialog.waitFor({ state: 'detached' })
      }
      return shown
    }
    const before = await getPet(page)
    check(
      before.stars.balance >= petStars - 150 + answered + 1,
      'the right answers brought too few stars'
    )
    await page.waitForSelector('text=这一轮完成了')
    check(await keepStickers(), 'studying earned no stickers')
    await page.getByRole('button', { name: '打开今天的礼物' }).waitFor()
    await page.waitForTimeout(500)
    await shot(page, '04b-present')
    // It floats up and down, which a plain click would wait out.
    await page.getByRole('button', { name: '打开今天的礼物' }).click({ force: true })
    await page.waitForSelector('text=/礼物里有 \\d 颗星星！/')
    const after = await getPet(page)
    const gift = after.stars.balance - before.stars.balance
    check(
      gift >= GIFT_STARS.min && gift <= GIFT_STARS.max && !after.giftReady,
      `the present brought ${gift} stars`
    )
    await page.waitForTimeout(3000) // the confetti
    await shot(page, '04d-done')
    await page.getByRole('link', { name: '给团团换装' }).click()
    await page.getByRole('heading', { name: '团团的衣橱' }).waitFor()

    // ---- import a GBK file through 选择文件 ----
    const gbk = join(work, 'gbk-words.txt')
    writeFileSync(
      gbk,
      iconv.encode(
        '1, thresholds    英译中\nn.阈值\n20261025\n2, harass    英译中\nv.骚扰\n',
        'gbk'
      )
    )
    await page.getByRole('link', { name: '导入' }).click()
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: '选择文件' }).click()
    ])
    await picker.setFiles(gbk)
    await page.waitForSelector('text=导入预览')
    check((await page.getByText('GB18030').count()) > 0, 'the GBK file was not read as GB18030')
    await shot(page, '05-import-gbk')

    // ---- paste a chat reply with the entry for the seed's pending word ----
    // It adds no word, so the totals checked below stay the seed's.
    await page.getByRole('button', { name: '重新选择' }).click()
    await page.getByPlaceholder(/每行一个单词/).fill(chatReply([CHAT_ENTRIES.serendipity]))
    await page.getByRole('button', { name: '解析' }).click()
    await page.waitForSelector('text=词条文件（JSON）')
    await page.getByRole('button', { name: /^导入 \d+ 个词$/ }).click()
    await page.waitForSelector('text=用了文件里的词条')
    await shot(page, '05b-import-entries')
    const filled = await page.evaluate(async () => {
      const api = (window as unknown as Bridge).api
      const found = await api.words.list({ search: 'serendipity' })
      return found.items.find((w) => w.headword === 'serendipity')
    })
    check(
      filled?.status === 'ready' && filled.senseCount === 1,
      `serendipity did not take the pasted entry: ${JSON.stringify(filled)}`
    )

    // ---- lookup: a library word, so no model is needed ----
    await page.getByRole('link', { name: '查词' }).click()
    const box = page.getByLabel('要查的词')
    await box.fill('wiggle')
    await box.press('Enter')
    await page.getByRole('heading', { name: 'wiggle', exact: true }).waitFor()
    await page.waitForSelector('text=已在词库')
    await shot(page, '06-lookup')

    // ---- 乐园: each game started and played to its end screen, wrong answers and all ----
    await page.getByRole('link', { name: '乐园' }).click()
    await page.waitForSelector('text=60秒挑战')

    check(await petDrawn(page, '团团'), 'the pet was not drawn on 乐园')
    await shot(page, '06-play-top')
    await page.waitForSelector('text=贴纸册')
    await page.mouse.wheel(0, 2000)
    await shot(page, '06a-play')
    const start = async (name: string): Promise<void> => {
      await page.getByRole('link', { name: new RegExp(name) }).click()
      await page.getByRole('button', { name: /开始/ }).click()
    }
    const ended = async (game: string): Promise<void> => {
      const ok = await page
        .waitForSelector('text=再玩一次', { timeout: 15_000 })
        .then(() => true)
        .catch(() => false)
      check(ok, `the ${game} game did not reach its end screen`)
      await keepStickers()
    }

    // 听写: two wrong tries a word, then on to the next.
    await start('听写')
    await page.getByLabel('答案').waitFor()
    await shot(page, '06b-listen')
    for (let i = 0; i < 10 && (await page.getByLabel('答案').count()) > 0; i++) {
      for (let attempt = 0; attempt < 2; attempt++) {
        await page.getByLabel('答案').fill('qqq')
        await page.getByLabel('答案').press('Enter')
      }
      await page.keyboard.press('Enter')
      await page.waitForTimeout(100)
    }
    await ended('listen')
    await shot(page, '06c-listen-end')
    await page.getByRole('link', { name: '回乐园' }).click()

    // 配对: try each English word against the meanings until it pairs.
    await start('配对')
    await page.waitForSelector('text=已配对 0')
    await shot(page, '06d-match')
    const columns = page.locator('.grid-cols-2 > div')
    const english = columns.nth(0).locator('button')
    const chinese = columns.nth(1).locator('button')
    for (let i = 0; i < (await english.count()); i++) {
      for (let j = 0; j < (await chinese.count()); j++) {
        if (await chinese.nth(j).isDisabled()) continue
        await english.nth(i).click()
        await chinese.nth(j).click()
        if (await english.nth(i).isDisabled()) break
        await page.waitForTimeout(650)
      }
    }
    await ended('match')
    await page.getByRole('link', { name: '回乐园' }).click()

    // 拼字母: the tiles in their shuffled order, which is never the word, twice a word.
    await start('拼字母')
    await page.waitForSelector('text=退一格')
    await shot(page, '06e-scramble')
    for (let i = 0; i < 8 && (await page.getByText('退一格').count()) > 0; i++) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const tiles = page.locator('button.h-16.w-14:not([disabled])')
        while ((await tiles.count()) > 0 && (await page.getByText('退一格').count()) > 0) {
          await tiles.first().click()
        }
        await page.waitForTimeout(450)
      }
      await page.keyboard.press('Enter')
      await page.waitForTimeout(100)
    }
    await ended('scramble')
    await page.getByRole('link', { name: '回乐园' }).click()

    // 60秒挑战: a few answers by number key; the minute itself is not waited out.
    await start('60秒挑战')
    await page.waitForSelector('text=/答对 \\d+ 个/')
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('1')
      await page.waitForTimeout(1000)
    }
    await shot(page, '06f-sprint')
    await page.getByRole('button', { name: /结束/ }).click()
    await page.waitForSelector('text=60秒挑战')

    // ---- library and statistics, then every page in portrait ----
    await page.getByRole('link', { name: '词库' }).click()
    await page.waitForSelector('text=义项进度')
    await shot(page, '07-library')
    await page.getByRole('link', { name: '统计' }).click()
    await page.waitForSelector('text=学习日历')
    await page.waitForTimeout(600)
    await shot(page, '08-stats')
    await page.setViewportSize(PORTRAIT)
    const pages: [string, string, string][] = [
      ['复习', 'text=/开始学习|继续学习|今天已复习/', '09-portrait-today'],
      ['乐园', 'text=贴纸册', '09a-portrait-play'],
      ['衣橱', 'text=团团的衣橱', '09b-portrait-wardrobe'],
      ['词库', 'text=义项进度', '10-portrait-library'],
      ['统计', 'text=学习日历', '11-portrait-stats'],
      ['设置', 'text=DeepSeek', '12-portrait-settings']
    ]
    for (const [link, ready, name] of pages) {
      await page.getByRole('link', { name: link, exact: true }).click()
      await page.waitForSelector(ready)
      await shot(page, name)
    }
    await page.setViewportSize(LANDSCAPE)

    // ---- back up, then restore that backup from the list ----
    await page.getByRole('button', { name: '立即备份' }).click()
    await page.waitForSelector('text=已备份')
    const backups = await page.evaluate(() => (window as unknown as Bridge).api.data.listBackups())
    console.log('backups:', backups.map((b) => b.name).join(', '))
    check(
      backups.some((b) => b.name.startsWith('pre-restore-')),
      'no backup was made before the restore'
    )
    await shot(page, '13-backups')
    const row = page.getByText(backups[0].name, { exact: true }).locator('..')
    await reloadAfter(page, () => row.getByRole('button', { name: '恢复' }).click())
    check((await wordTotal(page)) === seededWords, 'restoring the backup lost words')

    // ---- export: a database file, as the Windows app's 从文件恢复 takes it, and JSON ----
    const [dbName, dbBytes] = await download(page, '导出数据库文件')
    check(/^wordloom-\d{4}-\d{2}-\d{2}\.db$/.test(dbName), `export named ${dbName}`)
    check(
      dbBytes.subarray(0, 16).toString('latin1') === 'SQLite format 3\0',
      'the exported file is not a SQLite database'
    )
    const exported = join(work, 'exported.db')
    writeFileSync(exported, dbBytes)
    check(countWords(exported) === seededWords, 'the exported database lacks words')
    const [, json] = await download(page, /导出 JSON/)
    check(json.toString('utf8').includes('"wiggle"'), 'the JSON export lacks words')

    // ---- offline: the service worker serves the whole app ----
    check(
      await page.evaluate(() => navigator.serviceWorker.controller !== null),
      'the page is not controlled by the service worker'
    )
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('link', { name: '词库' }).click()
    await page.waitForSelector('text=义项进度')
    check((await wordTotal(page)) === seededWords, 'offline, the library lacks words')
    await shot(page, '14-offline-library')
    await context.setOffline(false)

    // ---- a second tab gets a message, and leaves the data alone ----
    const second = await context.newPage()
    await second.goto(url)
    await second.waitForSelector('text=打不开这台设备上的数据', { timeout: 20_000 })
    await shot(second, '15-second-tab')
    await second.close()
    await page.reload()
    check((await wordTotal(page)) === seededWords, 'after the second tab, the library lacks words')

    // ---- the API key survives a reload but never reaches an export ----
    const seenErrors = [...errors]
    const FAKE_KEY = 'sk-e2e-not-a-real-key'
    await page.evaluate(async (key) => {
      const api = (window as unknown as Bridge).api
      // A dead local address, so the fake key never travels anywhere.
      await api.settings.update({ llm: { baseUrl: 'https://127.0.0.1:9' } })
      await api.settings.setApiKey(key)
    }, FAKE_KEY)
    await page.reload()
    const view = await page.evaluate(() => (window as unknown as Bridge).api.settings.get())
    check(view.hasApiKey, 'the API key was lost on reload')
    check(view.storage.kind === 'browser', `storage is ${JSON.stringify(view.storage)}`)
    await page.getByRole('link', { name: '设置' }).click()
    const [, keyed] = await download(page, '导出数据库文件')
    check(!keyed.includes(FAKE_KEY), 'the API key is in the exported database')

    for (const err of seenErrors) failures.push(`page error: ${err}`)
  } finally {
    await browser.close()
    await server.close()
  }
  if (failures.length > 0) {
    console.error('FAILED:\n' + failures.join('\n'))
    process.exitCode = 1
  } else {
    console.log('all checks passed')
  }
}

void main().catch((err) => {
  console.error(err)
  process.exit(1)
})
