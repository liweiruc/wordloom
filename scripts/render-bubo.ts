// Renders the pet's pictures from its 3D model (src/renderer/src/bubo):
//   npm run bubo
// The clothes, sets and colours shown in the wardrobe go to src/renderer/src/assets/bubo. Run it
// after changing the model. Uses Microsoft Edge, like the e2e scripts.
/// <reference lib="dom" />
import { mkdirSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import type { ViewOptions } from '../src/renderer/src/bubo/view'
import { PET_ITEMS, PET_SETS, PET_TONES, type PetItemId, type PetTone } from '../src/shared/types'

const root = resolve(__dirname, '..')
const out = join(root, 'src/renderer/src/assets/bubo')

interface Picture {
  options: Partial<ViewOptions>
  size: number
}

// The side each thing is best seen from; the rest share one.
const ANGLES: Partial<Record<PetItemId, Partial<ViewOptions>>> = {
  fluff: { elevation: 0.4 },
  cushion: { yaw: 0.3 },
  cape: { yaw: 0.5 },
  pendant: { yaw: 0.3, elevation: 0.45, zoom: 0.5 },
  starband: { zoom: 0.8 },
  lemon: { elevation: 0.5 },
  swimring: { elevation: 0.5 },
  glasses: { yaw: -0.35 },
  bow: { yaw: 0 },
  umbrella: { yaw: -0.2 },
  crown: { elevation: 0.3 },
  wreath: { elevation: 0.7 },
  scarf: { elevation: 0.35 },
  bowtie: { yaw: 0, elevation: 0.15 },
  backpack: { yaw: 2.6 },
  tutu: { elevation: 0.3 },
  heartglasses: { yaw: -0.35 },
  flowerclip: { yaw: 0 },
  balloon: { yaw: -0.2 },
  wand: { yaw: -0.2 }
}
const SET_TONES: Record<keyof typeof PET_SETS, PetTone> = {
  home: 'milk',
  star: 'sky',
  summer: 'peach'
}

const pictures: Record<string, Picture> = {}
for (const { id } of PET_ITEMS) {
  const options = { only: id, yaw: 0.35, elevation: 0.25, zoom: 0.95, ...ANGLES[id] }
  pictures[`item-${id}`] = { options, size: 240 }
}
for (const tone of PET_TONES) {
  pictures[`tone-${tone}`] = { options: { tone, zoom: 1.12 }, size: 440 }
}
for (const [id, wear] of Object.entries(PET_SETS)) {
  const tone = SET_TONES[id as keyof typeof PET_SETS]
  pictures[`set-${id}`] = { options: { tone, wear, yaw: 0.15 }, size: 240 }
}

/** Runs in the page: draws one picture, cut to what is on it, as a data URL. */
async function render({ options, size }: Picture): Promise<string> {
  const url = '/src/renderer/src/bubo/view.ts'
  const { BuboView } = (await import(
    /* @vite-ignore */ url
  )) as typeof import('../src/renderer/src/bubo/view')
  const big = 1400
  const canvas = document.createElement('canvas')
  const view = new BuboView(canvas, { still: true, shadow: false, size: big, ...options })
  view.settle()

  const { data } = canvas.getContext('2d')!.getImageData(0, 0, big, big)
  let left = big
  let top = big
  let right = 0
  let bottom = 0
  for (let i = 0; i < big * big; i++) {
    if (data[i * 4 + 3] <= 40) continue
    left = Math.min(left, i % big)
    right = Math.max(right, i % big)
    top = Math.min(top, Math.floor(i / big))
    bottom = Math.max(bottom, Math.floor(i / big))
  }
  const side = Math.max(right - left, bottom - top) * 1.08
  const picture = document.createElement('canvas')
  picture.width = picture.height = size
  const g = picture.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  const x = (left + right - side) / 2
  const y = (top + bottom - side) / 2
  g.drawImage(canvas, x, y, side, side, 0, 0, size, size)
  view.dispose()
  return picture.toDataURL('image/webp', 0.9)
}

async function main(): Promise<void> {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'warn',
    optimizeDeps: { entries: ['src/renderer/src/bubo/view.ts'] }
  })
  await server.listen()
  // With a real graphics card, for the same edges the app has.
  const browser = await chromium.launch({
    channel: 'msedge',
    args: ['--enable-gpu', '--ignore-gpu-blocklist']
  })
  try {
    const page = await browser.newPage()
    page.on('pageerror', (err) => console.error(err))
    // Any page of the server's will do; this one runs nothing of its own.
    await page.goto(`${server.resolvedUrls!.local[0]}package.json`)
    // tsx names functions with a helper that the page does not have.
    await page.evaluate('globalThis.__name = (f) => f')
    mkdirSync(out, { recursive: true })
    for (const [name, picture] of Object.entries(pictures)) {
      const url = await page.evaluate(render, picture)
      const file = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
      writeFileSync(join(out, `${name}.webp`), file)
      console.log(name, `${(file.length / 1024).toFixed(0)} KB`)
    }
  } finally {
    await browser.close()
    await server.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
