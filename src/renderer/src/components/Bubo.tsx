import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PetItemId, PetTone } from '../../../shared/types'
import type { BuboView, Mood } from '../bubo/view'
import { petImage } from '../lib/pet'
import type { Reaction } from '../lib/reactions'

/**
 * The pet, live. The 3D code is loaded with the first one shown. Its size comes from
 * `className`.
 */
export function Bubo({
  tone,
  wear,
  mood = 'idle',
  zoom = 1,
  touch = true,
  reaction,
  onTap,
  label,
  className = ''
}: {
  tone: PetTone
  wear: readonly PetItemId[]
  /** Its face between reactions. */
  mood?: Mood
  zoom?: number
  /** Can be turned by dragging, and bounces when tapped. */
  touch?: boolean
  reaction?: Reaction | null
  onTap?(): void
  label: string
  className?: string
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<BuboView | null>(null)
  const [failed, setFailed] = useState(false)

  const latest = useRef({ tone, wear, mood, zoom, touch, reaction, onTap })
  useLayoutEffect(() => {
    latest.current = { tone, wear, mood, zoom, touch, reaction, onTap }
  })

  const play = (): void => {
    const r = latest.current.reaction
    if (r) view.current?.play(r.mood, { ms: r.ms, stars: r.sparks })
  }

  useEffect(() => {
    let gone = false
    import('../bubo/view')
      .then(({ mount }) => {
        if (gone || !canvas.current) return
        const { tone, wear, mood, zoom, touch } = latest.current
        view.current = mount(canvas.current, {
          tone,
          wear,
          mood,
          zoom,
          touch,
          onTap: () => latest.current.onTap?.()
        })
        play()
      })
      .catch((err) => {
        // No WebGL: a picture of it will do.
        console.warn('Bubo cannot be drawn in 3D', err)
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
      view.current?.dispose()
      view.current = null
    }
  }, [])

  const outfit = wear.join()
  useEffect(() => {
    view.current?.set({ tone, zoom, wear: latest.current.wear })
  }, [tone, zoom, outfit])
  useEffect(() => {
    view.current?.set({ mood })
  }, [mood])
  useEffect(play, [reaction?.id])

  if (failed) {
    return (
      <img
        src={petImage(`tone-${tone}`)}
        alt={label}
        onClick={onTap}
        className={`object-contain ${className}`}
      />
    )
  }
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      // Tapping it does not take the focus, and with it the iPad's keyboard, from an answer.
      onMouseDown={(e) => e.preventDefault()}
      className={`${touch ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
    />
  )
}
