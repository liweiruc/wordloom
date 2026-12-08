import { Gift as GiftIcon } from 'lucide-react'
import { useState } from 'react'
import type { GiftOpened } from '../../../shared/types'
import { api, errorText } from '../lib/api'
import { t } from '../lib/i18n'
import { useSfx } from '../lib/sfx'
import { useApp } from '../lib/useApp'

/** The day's present, floating by the pet in a bubble of its own: tap to open. */
export function GiftBubble({
  onOpen,
  className = ''
}: {
  onOpen(gift: GiftOpened): void
  className?: string
}): React.JSX.Element {
  const { toast } = useApp()
  const sfx = useSfx()
  const [busy, setBusy] = useState(false)

  const open = async (): Promise<void> => {
    setBusy(true)
    try {
      const gift = await api.pet.openGift()
      sfx('badge')
      onOpen(gift)
    } catch (err) {
      toast(errorText(err), 'error')
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void open()}
      aria-label={t('打开今天的礼物')}
      className={`animate-bob flex h-24 w-24 cursor-pointer items-center justify-center rounded-full border-2 border-white/80 bg-[rgba(174,220,248,0.55)] shadow-[inset_9px_9px_0_-4px_rgba(255,255,255,0.65),0_8px_20px_rgba(79,155,216,0.25)] hover:brightness-105 ${className}`}
    >
      <GiftIcon size={42} className="fill-[#facc15] text-[#b06a00]" />
    </button>
  )
}
