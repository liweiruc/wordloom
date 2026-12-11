import { Pencil, Star } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  PET_ITEMS,
  PET_NAME,
  PET_SETS,
  PET_TONES,
  type PetItemId,
  type PetSetId,
  type PetTone,
  type PetView
} from '../../../shared/types'
import { Bubo } from '../components/Bubo'
import { GiftBubble } from '../components/Gift'
import { StarsToday } from '../components/PetPanel'
import { StarCount } from '../components/StarCount'
import { Button, Page, Spinner, TextInput } from '../components/ui'
import { api, errorText } from '../lib/api'
import { t } from '../lib/i18n'
import {
  ITEM_NAMES,
  petImage,
  petItem,
  putOn,
  SET_NAMES,
  SLOT_GROUPS,
  TONE_NAMES
} from '../lib/pet'
import { tapReaction, useReactions, type Reaction } from '../lib/reactions'
import { useSfx } from '../lib/sfx'
import { useApp } from '../lib/useApp'
import { useAsync } from '../lib/useAsync'

const NAME_LENGTH = 12

const TONE_COLORS: Record<PetTone, string> = {
  milk: '#fbe8cb',
  sky: '#aedcf8',
  peach: '#ffc6b3'
}

function TonePicker({
  tone,
  onPick
}: {
  tone: PetTone
  onPick(tone: PetTone): void
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-3 gap-2">
      {PET_TONES.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={tone === id}
          onClick={() => onPick(id)}
          className={`flex h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 transition ${
            tone === id ? 'border-accent' : 'border-transparent hover:bg-surface-2'
          }`}
        >
          <span
            aria-hidden
            className="h-6 w-6 rounded-full border border-black/15"
            style={{ background: TONE_COLORS[id] }}
          />
          {t(TONE_NAMES[id])}
        </button>
      ))}
    </div>
  )
}

/** The pet on its floor, with what it says above it. */
function Stage({
  tone,
  wear,
  asleep = false,
  reaction,
  onTap,
  label,
  children
}: {
  tone: PetTone
  wear: readonly PetItemId[]
  asleep?: boolean
  reaction: Reaction | null
  onTap(): void
  label: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      className="relative h-[360px] transition-colors duration-300 lg:h-[400px]"
      style={{ background: `var(--floor-${tone})` }}
    >
      <Bubo
        tone={tone}
        wear={wear}
        mood={asleep ? 'sleep' : 'idle'}
        zoom={1.04}
        reaction={reaction}
        onTap={onTap}
        label={label}
        className="absolute inset-0 h-full w-full"
      />
      <div
        aria-live="polite"
        className="pointer-events-none absolute inset-x-3 top-3 flex justify-center"
      >
        {reaction?.line && (
          <span
            key={reaction.id}
            className="animate-pop rounded-2xl bg-ink px-4 py-1.5 text-[15px] text-page"
          >
            {reaction.line}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

// ---------- no pet yet ----------

function Adopt({ onAdopted }: { onAdopted(view: PetView): void }): React.JSX.Element {
  const { toast } = useApp()
  const sfx = useSfx()
  const { reaction, react } = useReactions()
  const [tone, setTone] = useState<PetTone>('milk')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const adopt = async (): Promise<void> => {
    setBusy(true)
    try {
      const view = await api.pet.adopt(tone, name.trim() || PET_NAME)
      sfx('cheer')
      onAdopted(view)
    } catch (err) {
      toast(errorText(err), 'error')
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-[560px] overflow-hidden rounded-3xl border border-[var(--border)] bg-surface">
      <Stage
        tone={tone}
        wear={[]}
        reaction={reaction}
        onTap={() => react({ mood: 'happy', line: t('带我回家吧！') })}
        label={PET_NAME}
      />
      <div className="p-6">
        <h2 className="text-xl font-semibold">{t('领养一只泡泡团子')}</h2>
        <p className="mt-1 text-sm text-ink-2">
          {t('它会陪你学单词。复习答对、玩游戏都能赚星星，用星星给它买装扮。')}
        </p>
        <div className="mt-4">
          <TonePicker
            tone={tone}
            onPick={(id) => {
              sfx('tap')
              setTone(id)
              react({ mood: 'happy', ms: 1200 })
            }}
          />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <TextInput
            value={name}
            maxLength={NAME_LENGTH}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) void adopt()
            }}
            placeholder={t('给它起个名字，或者就叫 {name}', { name: PET_NAME })}
            aria-label={t('名字')}
          />
          <Button variant="primary" size="lg" busy={busy} onClick={() => void adopt()}>
            {t('领养')}
          </Button>
        </div>
      </div>
    </div>
  )
}

// ---------- the wardrobe ----------

function Rename({
  name,
  onRename
}: {
  name: string
  onRename(name: string): Promise<boolean>
}): React.JSX.Element {
  const [value, setValue] = useState<string | null>(null)
  if (value === null) {
    return (
      <span className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('{name}的衣橱', { name })}</h1>
        <button
          type="button"
          onClick={() => setValue(name)}
          aria-label={t('改名')}
          title={t('改名')}
          className="cursor-pointer rounded p-2 text-ink-3 hover:bg-surface-2 hover:text-ink"
        >
          <Pencil size={15} />
        </button>
      </span>
    )
  }
  const save = async (): Promise<void> => {
    if (await onRename(value)) setValue(null)
  }
  return (
    <span className="flex items-center gap-2">
      <TextInput
        value={value}
        maxLength={NAME_LENGTH}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) void save()
          if (e.key === 'Escape') setValue(null)
        }}
        aria-label={t('名字')}
        className="max-w-[200px]"
      />
      <Button variant="primary" onClick={() => void save()}>
        {t('保存')}
      </Button>
    </span>
  )
}

/** What a thing tried on costs, and buying it. */
function TryingOn({
  id,
  balance,
  busy,
  onBuy
}: {
  id: PetItemId
  balance: number
  busy: boolean
  onBuy(): void
}): React.JSX.Element {
  const { price } = petItem(id)
  const short = price - balance
  return (
    <div className="flex h-16 items-center justify-between gap-3 px-2">
      <div className="min-w-0">
        <div className="text-lg font-semibold">{t(ITEM_NAMES[id])}</div>
        <div className="text-sm text-ink-2">
          {short > 30 ? t('继续攒星星吧') : short > 0 ? t('复习几张卡就够了') : t('正在试穿')}
        </div>
      </div>
      {short > 0 ? (
        <Button size="lg" disabled>
          {t('还差 {n} 颗星星', { n: short })}
        </Button>
      ) : (
        <Button
          size="lg"
          variant="primary"
          busy={busy}
          icon={<Star size={16} className="fill-current" />}
          onClick={onBuy}
        >
          {t('{n} 颗星星买下', { n: price })}
        </Button>
      )}
    </div>
  )
}

function ItemTile({
  id,
  on,
  note,
  onClick
}: {
  id: PetItemId
  on: boolean
  note: React.ReactNode
  onClick(): void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 px-1 py-3 transition active:scale-[0.97] ${
        on ? 'border-accent bg-accent-soft' : 'border-[var(--border)] bg-surface hover:bg-surface-2'
      }`}
    >
      <img src={petImage(`item-${id}`)} alt="" className="h-20 w-20 object-contain" />
      <span className="text-[15px] font-semibold">{t(ITEM_NAMES[id])}</span>
      <span className={`text-xs ${on ? 'text-accent-text' : 'text-ink-2'}`}>{note}</span>
    </button>
  )
}

function Dressing({
  view,
  onChange,
  onFail
}: {
  view: PetView
  onChange(view: PetView): void
  /** A change did not go through: show what is true again. */
  onFail(): void
}): React.JSX.Element {
  const { toast } = useApp()
  const sfx = useSfx()
  const { reaction, react } = useReactions()
  const [tab, setTab] = useState<'mine' | 'shop'>(view.owned.length > 0 ? 'mine' : 'shop')
  const [group, setGroup] = useState<string | null>(null)
  const [trying, setTrying] = useState<PetItemId | null>(null)
  const [buying, setBuying] = useState(false)
  const changes = useRef(0)
  const pet = view.pet!
  const { wearing } = pet
  // Asleep until something is studied, or until it is dressed.
  const asleep = !view.studiedToday && (reaction === null || reaction.mood === 'sleep')
  const wear = trying ? putOn(wearing, trying) : wearing

  /** Shows a change at once and saves it; of several in a row, the last answer counts. */
  const save = async (
    next: Partial<NonNullable<PetView['pet']>>,
    call: () => Promise<PetView>
  ): Promise<boolean> => {
    const change = ++changes.current
    onChange({ ...view, pet: { ...pet, ...next } })
    try {
      const saved = await call()
      if (change === changes.current) onChange(saved)
      return true
    } catch (err) {
      toast(errorText(err), 'error')
      onFail()
      return false
    }
  }
  const dress = (next: PetItemId[]): void => void save({ wearing: next }, () => api.pet.wear(next))

  const toggle = (id: PetItemId): void => {
    sfx('tap')
    if (wearing.includes(id)) return dress(wearing.filter((w) => w !== id))
    dress(putOn(wearing, id))
    react({ mood: 'happy', line: t('我喜欢这个！'), ms: 1600 })
  }

  const wearSet = (id: PetSetId): void => {
    sfx('tap')
    // The rest comes off, except the small accessories, which go with everything.
    const small = wearing.filter((w) => ['face', 'bow', 'hand'].includes(petItem(w).slot))
    const pieces = PET_SETS[id].filter((i) => view.owned.includes(i))
    dress(pieces.reduce<PetItemId[]>(putOn, small))
    react({ mood: 'cheer', line: t('{set}装扮，好看吗？', { set: t(SET_NAMES[id]) }), ms: 2000 })
  }

  const tryOn = (id: PetItemId): void => {
    sfx('tap')
    const next = trying === id ? null : id
    setTrying(next)
    if (next) react({ mood: 'excited', ms: 1400 })
  }

  const buy = async (id: PetItemId): Promise<void> => {
    setBuying(true)
    try {
      changes.current++
      onChange(await api.pet.buy(id))
      setTrying(null)
      sfx('cheer')
      react({ mood: 'cheer', line: t('谢谢你！已经放进衣橱了。'), ms: 2200, sparks: 9 })
    } catch (err) {
      toast(errorText(err), 'error')
    } finally {
      setBuying(false)
    }
  }

  const go = (next: 'mine' | 'shop'): void => {
    setTab(next)
    setGroup(null)
    setTrying(null)
  }

  const mine = tab === 'mine'
  const inTab = PET_ITEMS.filter((i) => view.owned.includes(i.id) === mine)
  const slots = SLOT_GROUPS.find((g) => g.name === group)?.slots
  const shown = slots ? inTab.filter((i) => slots.includes(i.slot)) : inTab

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <Rename name={pet.name} onRename={(name) => save({}, () => api.pet.rename(name))} />
          <p className="mt-1 text-sm text-ink-2">
            <StarsToday stars={view.stars} />
          </p>
        </div>
        <StarCount n={view.stars.balance} size={24} className="text-2xl" />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <section
          aria-label={pet.name}
          className="overflow-hidden rounded-3xl border border-[var(--border)] bg-surface lg:sticky lg:top-6"
        >
          <Stage
            tone={pet.tone}
            wear={wear}
            asleep={asleep}
            reaction={reaction}
            onTap={() => {
              sfx('tap')
              react(tapReaction(!asleep))
            }}
            label={pet.name}
          >
            {view.giftReady && (
              <GiftBubble
                className="absolute top-12 left-4"
                onOpen={(gift) => {
                  onChange(gift.view)
                  react({
                    mood: 'cheer',
                    line: t('礼物里有 {n} 颗星星！', { n: gift.stars }),
                    ms: 2600,
                    sparks: 12
                  })
                }}
              />
            )}
          </Stage>
          <div className="p-3">
            {trying ? (
              <TryingOn
                id={trying}
                balance={view.stars.balance}
                busy={buying}
                onBuy={() => void buy(trying)}
              />
            ) : (
              <TonePicker
                tone={pet.tone}
                onPick={(tone) => {
                  sfx('tap')
                  void save({ tone }, () => api.pet.paint(tone))
                  react({ mood: 'happy', ms: 1200 })
                }}
              />
            )}
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-3 p-1">
            {(['mine', 'shop'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => go(id)}
                className={`h-10 cursor-pointer rounded-lg text-base! font-medium! transition ${
                  tab === id ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
                }`}
              >
                {id === 'mine' ? t('我的衣橱') : t('小店')}{' '}
                <span className="text-ink-3 tabular">
                  {id === 'mine' ? view.owned.length : PET_ITEMS.length - view.owned.length}
                </span>
              </button>
            ))}
          </div>

          {mine && view.owned.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              {(Object.keys(PET_SETS) as PetSetId[]).map((id) => {
                const pieces = PET_SETS[id]
                const have = pieces.filter((i) => view.owned.includes(i))
                const on = have.length > 0 && have.every((i) => wearing.includes(i))
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    disabled={have.length === 0}
                    onClick={() => wearSet(id)}
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 px-2 py-1.5 text-left transition active:scale-[0.97] disabled:cursor-default disabled:opacity-50 ${
                      on ? 'border-accent' : 'border-transparent'
                    }`}
                    style={{ background: `var(--set-${id})` }}
                  >
                    <img
                      src={petImage(`set-${id}`)}
                      alt=""
                      className="h-[68px] w-[68px] object-contain"
                    />
                    <span className="min-w-0">
                      <span className="block text-base font-semibold">{t(SET_NAMES[id])}</span>
                      <span className="block text-xs text-ink-2">
                        {have.length === pieces.length
                          ? t('整套穿上')
                          : t('有 {n} / {total} 件', { n: have.length, total: pieces.length })}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {[null, ...SLOT_GROUPS.map((g) => g.name)].map((name) => (
              <button
                key={name ?? 'all'}
                type="button"
                aria-pressed={group === name}
                onClick={() => setGroup(name)}
                className={`h-10 cursor-pointer rounded-full px-4 text-[15px]! transition ${
                  group === name
                    ? 'bg-accent font-medium! text-accent-ink'
                    : 'bg-surface-3 text-ink-2 hover:text-ink'
                }`}
              >
                {name ? t(name) : t('全部')}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(116px,1fr))] gap-3">
            {shown.map(({ id, price }) => {
              const on = mine ? wearing.includes(id) : trying === id
              return (
                <ItemTile
                  key={id}
                  id={id}
                  on={on}
                  note={mine ? on ? t('穿着') : t('收着') : <StarCount n={price} size={12} />}
                  onClick={() => (mine ? toggle(id) : tryOn(id))}
                />
              )
            })}
          </div>
          {shown.length === 0 && (
            <p className="py-3 text-ink-2">
              {mine ? t('这里还空着，去小店看看。') : t('这一类都买齐了。')}
            </p>
          )}
        </section>
      </div>
    </>
  )
}

/** 衣橱: the pet, everything bought for it, and the shop. */
export default function Wardrobe(): React.JSX.Element {
  const { data: view, error, setData, reload } = useAsync(() => api.pet.get(), [])
  return (
    <Page>
      {error ? (
        <p className="text-bad-ink">{error}</p>
      ) : !view ? (
        <Spinner />
      ) : view.pet ? (
        <Dressing view={view} onChange={setData} onFail={reload} />
      ) : (
        <Adopt onAdopted={setData} />
      )}
    </Page>
  )
}
