import { Pencil, Star } from 'lucide-react'
import { useState } from 'react'
import {
  PET_ITEMS,
  PET_SLOTS,
  PET_SPECIES,
  type PetSlot,
  type PetSpecies,
  type PetView
} from '../../../../shared/types'
import { Confetti } from '../../components/Confetti'
import { Button, TextInput } from '../../components/ui'
import { api, errorText } from '../../lib/api'
import { t } from '../../lib/i18n'
import { useSfx } from '../../lib/sfx'
import { useApp } from '../../lib/useApp'

const SPECIES: Record<PetSpecies, { emoji: string; name: string }> = {
  cat: { emoji: '🐱', name: '小猫' },
  dog: { emoji: '🐶', name: '小狗' },
  rabbit: { emoji: '🐰', name: '小兔' },
  fox: { emoji: '🦊', name: '小狐狸' },
  panda: { emoji: '🐼', name: '熊猫' },
  penguin: { emoji: '🐧', name: '企鹅' }
}

const ITEM_NAMES: Record<string, string> = {
  bow: '蝴蝶结',
  cap: '棒球帽',
  'top-hat': '礼帽',
  'grad-cap': '学士帽',
  crown: '皇冠',
  glasses: '眼镜',
  sunglasses: '墨镜',
  scarf: '围巾',
  beads: '项链',
  medal: '奖牌',
  lollipop: '棒棒糖',
  balloon: '气球',
  ball: '足球',
  kite: '风筝',
  wand: '魔法棒',
  garden: '花园',
  snow: '雪地',
  beach: '海边',
  castle: '城堡',
  space: '星空'
}

const SLOT_NAMES: Record<PetSlot, string> = {
  hat: '帽子',
  face: '眼镜',
  neck: '脖子',
  hand: '手里',
  background: '背景'
}

const BACKGROUNDS: Record<string, string> = {
  garden: 'linear-gradient(160deg, #fde2e4, #d8f3dc)',
  snow: 'linear-gradient(160deg, #e0f2fe, #f8fafc)',
  beach: 'linear-gradient(180deg, #fef3c7 0%, #fde68a 55%, #7dd3fc 56%, #38bdf8 100%)',
  castle: 'linear-gradient(160deg, #ede9fe, #fbcfe8)',
  space: 'linear-gradient(160deg, #1e1b4b, #4c1d95)'
}

type Place = [x: number, y: number, size: number]
type Worn = Exclude<PetSlot, 'background'>

// Where each slot sits on the pet, as a share of the picture: centre x, centre y, size. The
// animals are faces, except the penguin, which is a whole body with its eyes higher up.
const PLACE: Record<Worn, Place> = {
  hat: [0.5, 0.25, 0.3],
  face: [0.5, 0.55, 0.22],
  neck: [0.5, 0.82, 0.2],
  hand: [0.8, 0.7, 0.22]
}
const PLACE_FOR: Partial<Record<PetSpecies, Partial<Record<Worn, Place>>>> = {
  penguin: { hat: [0.5, 0.25, 0.26], face: [0.5, 0.45, 0.19], neck: [0.5, 0.6, 0.18] }
}

const itemEmoji = (id: string | undefined): string | undefined =>
  PET_ITEMS.find((i) => i.id === id)?.emoji

const CHEERS_AWAKE = ['你真棒！', '今天学得好认真！', '再玩一局吧！', '我最喜欢学单词了！']

/** The pet in its decorations: bouncing when today has been studied, asleep otherwise. */
export function PetAvatar({
  view,
  size = 200,
  talk = true
}: {
  view: PetView
  size?: number
  /** Tapping makes it hop and say something. */
  talk?: boolean
}): React.JSX.Element | null {
  const sfx = useSfx()
  const [hop, setHop] = useState(0)
  const [bubble, setBubble] = useState<string | null>(null)
  const pet = view.pet
  if (!pet) return null
  const awake = view.studiedToday
  const background = pet.equipped.background
  const backdrop = background ? BACKGROUNDS[background] : undefined

  const tap = (): void => {
    if (!talk) return
    sfx('tap')
    setHop((n) => n + 1)
    setBubble(
      awake ? CHEERS_AWAKE[Math.floor(Math.random() * CHEERS_AWAKE.length)] : '我们去复习吧！'
    )
    setTimeout(() => setBubble(null), 2200)
  }

  const at = (slot: Worn, emoji: string): React.JSX.Element => {
    const [x, y, s] = PLACE_FOR[pet.species]?.[slot] ?? PLACE[slot]
    return (
      <span
        key={slot}
        className="pointer-events-none absolute leading-none"
        style={{
          left: `${x * 100}%`,
          top: `${y * 100}%`,
          fontSize: size * s,
          transform: 'translate(-50%, -50%)'
        }}
      >
        {emoji}
      </span>
    )
  }

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <button
        type="button"
        onClick={tap}
        aria-label={pet.name}
        className={`relative h-full w-full overflow-hidden rounded-3xl border border-[var(--border)] ${
          talk ? 'cursor-pointer' : 'cursor-default'
        } ${backdrop ? '' : 'bg-surface-2'}`}
        style={backdrop ? { background: backdrop } : undefined}
      >
        {background && (
          <span
            className="pointer-events-none absolute bottom-[4%] left-[6%] leading-none opacity-40"
            style={{ fontSize: size * 0.32 }}
          >
            {itemEmoji(background)}
          </span>
        )}
        <span
          key={hop}
          className={`absolute inset-0 ${hop > 0 ? 'animate-pop' : ''}`}
          style={awake ? undefined : { transform: 'rotate(-8deg)', opacity: 0.85 }}
        >
          <span className={`absolute inset-0 ${awake ? 'animate-bob' : ''}`}>
            <span
              className="pointer-events-none absolute leading-none"
              style={{
                left: '50%',
                top: '55%',
                fontSize: size * 0.5,
                transform: 'translate(-50%, -50%)'
              }}
            >
              {SPECIES[pet.species].emoji}
            </span>
            {(['neck', 'face', 'hat', 'hand'] as const).map((slot) => {
              const emoji = itemEmoji(pet.equipped[slot])
              return emoji ? at(slot, emoji) : null
            })}
          </span>
        </span>
        {!awake && (
          <span
            className="pointer-events-none absolute top-[8%] right-[10%] leading-none"
            style={{ fontSize: size * 0.16 }}
          >
            💤
          </span>
        )}
      </button>
      {bubble && (
        <span className="animate-pop absolute -top-3 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-2xl bg-ink px-3 py-1.5 text-sm whitespace-nowrap text-page shadow-md">
          {t(bubble)}
        </span>
      )}
    </div>
  )
}

/** Picking a pet and naming it. */
function Adopt({ onAdopted }: { onAdopted(view: PetView): void }): React.JSX.Element {
  const { toast } = useApp()
  const sfx = useSfx()
  const [species, setSpecies] = useState<PetSpecies>('cat')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const adopt = async (): Promise<void> => {
    setBusy(true)
    try {
      const view = await api.pet.adopt(species, name || t(SPECIES[species].name))
      sfx('cheer')
      onAdopted(view)
    } catch (err) {
      toast(errorText(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-surface p-6">
      <h2 className="text-xl font-semibold">{t('领养一只小精灵')}</h2>
      <p className="mt-1 text-sm text-ink-2">
        {t('它会陪你学单词。复习答对、玩游戏都能赚星星，用星星给它买装扮。')}
      </p>
      <div className="mt-5 grid grid-cols-6 gap-3">
        {PET_SPECIES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              sfx('tap')
              setSpecies(s)
            }}
            className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 py-3 transition ${
              species === s
                ? 'border-accent bg-accent-soft'
                : 'border-[var(--border)] hover:bg-surface-2'
            }`}
          >
            <span className="text-5xl! leading-none">{SPECIES[s].emoji}</span>
            <span className="text-sm!">{t(SPECIES[s].name)}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-3">
        <TextInput
          value={name}
          maxLength={12}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('给它起个名字')}
          aria-label={t('名字')}
          className="max-w-xs"
        />
        <Button variant="primary" size="lg" busy={busy} onClick={() => void adopt()}>
          {t('领养')}
        </Button>
      </div>
    </div>
  )
}

/** Items for one slot at a time: buy, put on, take off. */
function Shop({
  view,
  onChange
}: {
  view: PetView
  onChange(v: PetView): void
}): React.JSX.Element {
  const { toast } = useApp()
  const sfx = useSfx()
  const [slot, setSlot] = useState<PetSlot>('hat')
  const [burst, setBurst] = useState(0)
  const equipped = view.pet?.equipped ?? {}

  const run = async (action: () => Promise<PetView>, bought = false): Promise<void> => {
    try {
      onChange(await action())
      if (bought) {
        sfx('cheer')
        setBurst((n) => n + 1)
      } else sfx('tap')
    } catch (err) {
      toast(errorText(err), 'error')
    }
  }

  return (
    <div className="mt-6">
      {burst > 0 && <Confetti key={burst} />}
      <div className="flex gap-2">
        {PET_SLOTS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSlot(s)}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-sm! transition ${
              slot === s
                ? 'bg-accent font-medium! text-accent-ink'
                : 'bg-surface-2 text-ink-2 hover:text-ink'
            }`}
          >
            {t(SLOT_NAMES[s])}
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3 lg:grid-cols-5">
        {PET_ITEMS.filter((i) => i.slot === slot).map((item) => {
          const owned = view.owned.includes(item.id)
          const wearing = equipped[item.slot] === item.id
          const short = item.price - view.stars.balance
          return (
            <div
              key={item.id}
              className={`flex flex-col items-center rounded-2xl border px-3 py-4 text-center ${
                wearing ? 'border-accent bg-accent-soft' : 'border-[var(--border)] bg-surface'
              }`}
            >
              <span className="text-4xl leading-none">{item.emoji}</span>
              <span className="mt-2 font-medium">{t(ITEM_NAMES[item.id])}</span>
              {owned ? (
                <Button
                  size="sm"
                  variant={wearing ? 'ghost' : 'secondary'}
                  className="mt-2"
                  onClick={() => void run(() => api.pet.equip(item.slot, wearing ? null : item.id))}
                >
                  {wearing ? t('取下') : t('戴上')}
                </Button>
              ) : short > 0 ? (
                <span className="mt-2 flex h-7 items-center gap-1 text-xs text-ink-3">
                  <Star size={12} className="fill-current" />
                  {t('{price}，还差 {n}', { price: item.price, n: short })}
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  className="mt-2"
                  icon={<Star size={13} className="fill-current" />}
                  onClick={() => void run(() => api.pet.buy(item.id), true)}
                >
                  {t('{price} 买', { price: item.price })}
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Rename({
  name,
  onChange
}: {
  name: string
  onChange(v: PetView): void
}): React.JSX.Element {
  const { toast } = useApp()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  if (!editing) {
    return (
      <span className="flex items-center gap-2">
        <h2 className="text-2xl font-semibold">{name}</h2>
        <button
          type="button"
          onClick={() => {
            setValue(name)
            setEditing(true)
          }}
          aria-label={t('改名')}
          className="cursor-pointer rounded p-1 text-ink-3 hover:bg-surface-2 hover:text-ink"
        >
          <Pencil size={15} />
        </button>
      </span>
    )
  }
  const save = async (): Promise<void> => {
    try {
      onChange(await api.pet.rename(value))
      setEditing(false)
    } catch (err) {
      toast(errorText(err), 'error')
    }
  }
  return (
    <span className="flex items-center gap-2">
      <TextInput
        value={value}
        maxLength={12}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) void save()
          if (e.key === 'Escape') setEditing(false)
        }}
        aria-label={t('名字')}
        className="max-w-[200px]"
      />
      <Button size="sm" variant="primary" onClick={() => void save()}>
        {t('保存')}
      </Button>
    </span>
  )
}

/** The pet on 乐园: adopting it, or the pet with its stars and the shop. */
export function PetSection({
  view,
  onChange
}: {
  view: PetView
  onChange(v: PetView): void
}): React.JSX.Element {
  if (!view.pet) return <Adopt onAdopted={onChange} />
  const { stars } = view
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-surface p-6">
      <div className="flex items-center gap-6">
        <PetAvatar view={view} size={200} />
        <div className="min-w-0 flex-1">
          <Rename name={view.pet.name} onChange={onChange} />
          <div className="mt-3 flex items-center gap-2 text-3xl font-semibold tabular">
            <Star size={28} className="fill-[#facc15] text-[#eab308]" />
            {stars.balance}
          </div>
          <p className="mt-2 text-sm text-ink-2">
            {t('今天赚了 {n} 颗星星。', { n: stars.today })}{' '}
            {stars.gameRoundsLeft > 0
              ? t('今天还有 {n} 局游戏能赚星星。', { n: stars.gameRoundsLeft })
              : t('今天的游戏星星领完啦，复习还能继续赚星星。')}
          </p>
          <p className="mt-1 text-sm text-ink-3">
            {view.studiedToday
              ? t('{name}今天很开心！', { name: view.pet.name })
              : t('{name}在睡觉，复习一下它就醒啦。', { name: view.pet.name })}
          </p>
        </div>
      </div>
      <Shop view={view} onChange={onChange} />
    </div>
  )
}
