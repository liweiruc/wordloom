import {
  PET_ITEMS,
  type PetItem,
  type PetItemId,
  type PetSetId,
  type PetSlot,
  type PetTone
} from '../../../shared/types'

// The pet's names and pictures. Names are Chinese, translated with t() where they are shown.
// The pictures are rendered from the 3D model: npm run bubo.

export const TONE_NAMES: Record<PetTone, string> = {
  milk: '奶白',
  sky: '浅蓝',
  peach: '淡桃'
}

export const SET_NAMES: Record<PetSetId, string> = {
  home: '居家',
  star: '星空',
  summer: '夏日'
}

export const ITEM_NAMES: Record<PetItemId, string> = {
  beanie: '针织小帽',
  fluff: '绒毛围脖',
  cushion: '小抱枕',
  starband: '星光发箍',
  cape: '薄星云披风',
  pendant: '星星挂件',
  strawhat: '遮阳草帽',
  lemon: '柠檬项链',
  swimring: '浮圈',
  glasses: '圆眼镜',
  bow: '小蝴蝶结',
  umbrella: '迷你雨伞',
  crown: '小皇冠',
  wreath: '花环',
  scarf: '条纹围巾',
  bowtie: '小领结',
  backpack: '小书包',
  tutu: '纱纱裙',
  heartglasses: '爱心墨镜',
  flowerclip: '小花发夹',
  balloon: '红气球',
  wand: '魔法棒'
}

/** The places, as the wardrobe groups them: the small accessories can all be worn at once. */
export const SLOT_GROUPS: { name: string; slots: readonly PetSlot[] }[] = [
  { name: '头饰', slots: ['head'] },
  { name: '颈饰', slots: ['neck'] },
  { name: '身上', slots: ['body'] },
  { name: '小配饰', slots: ['face', 'bow', 'hand'] }
]

const IMAGES = import.meta.glob<string>('../assets/bubo/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})

export const petImage = (
  name: `item-${PetItemId}` | `set-${PetSetId}` | `tone-${PetTone}`
): string => IMAGES[`../assets/bubo/${name}.webp`]

export const petItem = (id: PetItemId): PetItem => PET_ITEMS.find((i) => i.id === id)!

/** The outfit with one more thing on, in place of whatever was there. */
export function putOn(wearing: readonly PetItemId[], id: PetItemId): PetItemId[] {
  const { slot } = petItem(id)
  return [...wearing.filter((w) => petItem(w).slot !== slot), id]
}
