/// <reference lib="dom" />
import type { Page } from 'playwright-core'

/** The pet is there and has been drawn: its canvas has a good share of solid pixels. */
export async function petDrawn(page: Page, name: string): Promise<boolean> {
  return page
    .getByRole('img', { name })
    .first()
    .evaluate(async (canvas: HTMLCanvasElement) => {
      for (let i = 0; i < 50; i++) {
        const { width, height } = canvas
        const data = canvas.getContext('2d')?.getImageData(0, 0, width, height).data
        let solid = 0
        for (let p = 3; data && p < data.length; p += 4) if (data[p] > 200) solid++
        if (solid > width * height * 0.1) return true
        await new Promise((done) => setTimeout(done, 100))
      }
      return false
    })
}
