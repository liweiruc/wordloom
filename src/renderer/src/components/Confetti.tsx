import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// A burst of confetti over the whole window, drawn on a canvas when it mounts; it takes
// itself away once the pieces have fallen. Mount it with a new key to burst again. It is drawn
// into <body>: inside an animated element (animate-fade-in), "fixed" would mean that element.
// Nothing is drawn for someone who asked the system for reduced motion.

const COLORS = ['#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6']
const PIECES = 140
const LIFE_MS = 3200

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  angle: number
  spin: number
}

export function Confetti(): React.JSX.Element | null {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [done, setDone] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  )

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = window.innerWidth
    const h = window.innerHeight
    el.width = w * dpr
    el.height = h * dpr
    ctx.scale(dpr, dpr)

    // Two cannons, one at each lower corner, firing up and inwards.
    const pieces: Piece[] = Array.from({ length: PIECES }, (_, i) => {
      const left = i % 2 === 0
      const angle = (left ? -60 : -120) + (Math.random() - 0.5) * 40
      const speed = 11 + Math.random() * 9
      const rad = (angle * Math.PI) / 180
      return {
        x: left ? w * 0.1 : w * 0.9,
        y: h * 0.95,
        vx: Math.cos(rad) * speed,
        vy: Math.sin(rad) * speed,
        size: 6 + Math.random() * 6,
        color: COLORS[i % COLORS.length],
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3
      }
    })

    const start = performance.now()
    let frame = 0
    const tick = (now: number): void => {
      const elapsed = now - start
      ctx.clearRect(0, 0, w, h)
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - LIFE_MS * 0.6) / (LIFE_MS * 0.4))
      for (const p of pieces) {
        p.vy += 0.32
        p.vx *= 0.99
        p.vy *= 0.99
        p.x += p.vx
        p.y += p.vy
        p.angle += p.spin
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.angle)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        ctx.restore()
      }
      if (elapsed < LIFE_MS) frame = requestAnimationFrame(tick)
      else setDone(true)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  if (done) return null
  return createPortal(
    <canvas
      ref={canvas}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />,
    document.body
  )
}
