import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { PET_ITEMS, type PetItemId, type PetSlot, type PetTone } from '../../../shared/types'
import { EYE_ANGLE, EYE_HEIGHT, makeFace, type Eyes, type Face, type Mouth } from './face'
import { bodyMaterial, glowMap, isShared, once, rnd, starMaterial } from './materials'
import { bodyGeometry, clamp, DOME, DROP, mesh, seat, starGeometry, TAU } from './shapes'
import { MAKE } from './wear'

// Bubo on a canvas: mount() gives a view that breathes, blinks, reacts and changes clothes.
//
// Every view on the page is drawn by one WebGL renderer and copied to its own 2D canvas, since
// a page may only have a few WebGL contexts. With reduced motion asked for, a view is a still
// picture that is drawn again when its face or clothes change.

export type Mood = 'idle' | 'happy' | 'cheer' | 'excited' | 'comfort' | 'think' | 'sleep'

interface MoodLook {
  eyes: Eyes
  mouth: Mouth
  /** Leaning to one side, in radians. */
  tilt?: number
  /** Slumped (below 0) or stretched. */
  squash?: number
  /** Where the eyes look, -1 to 1 each way; towards the pointer otherwise. */
  look?: [x: number, y: number]
}

const MOODS: Record<Mood, MoodLook> = {
  idle: { eyes: 'open', mouth: 'smile' },
  happy: { eyes: 'happy', mouth: 'smile' },
  cheer: { eyes: 'happy', mouth: 'open' },
  excited: { eyes: 'open', mouth: 'open' },
  comfort: { eyes: 'open', mouth: 'smile', tilt: 0.16 },
  think: { eyes: 'open', mouth: 'o', tilt: -0.13, look: [0.5, 0.8] },
  sleep: { eyes: 'sleep', mouth: 'o', squash: -0.13, tilt: 0.08 }
}

export interface ViewOptions {
  tone: PetTone
  wear: readonly PetItemId[]
  /** The face between reactions. */
  mood: Mood
  zoom: number
  /** The way it faces, and turns back to after being turned. */
  yaw: number
  /** Can be turned by dragging, and bounces when tapped. */
  touch: boolean
  still: boolean
  /** Its shadow on the floor. */
  shadow: boolean
  /** Just this thing, without the pet: for its picture. */
  only?: PetItemId
  /** How high `only` is looked at from, in radians. */
  elevation?: number
  /** The size to draw at, for a canvas that is not on the page. */
  size?: number
  onTap?(): void
}

const DEFAULTS: ViewOptions = {
  tone: 'milk',
  wear: [],
  mood: 'idle',
  zoom: 1,
  yaw: 0,
  touch: false,
  still: false,
  shadow: true
}

const inSlot = (slot: PetSlot): Set<PetItemId> =>
  new Set(PET_ITEMS.filter((i) => i.slot === slot).map((i) => i.id))
const HEADWEAR = inSlot('head')
/** Clipped on the head, out of the way of any hat. */
const CLIPS = inSlot('bow')
/** Held to one side. */
const HELD = inSlot('hand')

// ---------- the renderer ----------

interface Shared {
  renderer: THREE.WebGLRenderer
  environment: THREE.Texture
}
let shared: Shared | null = null

function getShared(): Shared {
  if (shared) return shared
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true
  })
  renderer.setPixelRatio(1)
  renderer.setClearColor(0, 0)
  // iPadOS takes the context away from an app in the background. The next frame starts over
  // with a new renderer, which uploads the same scenes again.
  renderer.domElement.addEventListener('webglcontextlost', () => {
    if (shared?.renderer === renderer) shared = null
    for (const v of views) v.dirty = true
  })
  const pmrem = new THREE.PMREMGenerator(renderer)
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  pmrem.dispose()
  shared = { renderer, environment }
  return shared
}

/** Frees what a part of the scene holds on the graphics card, except what other pets share. */
function discard(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose()
    if (o instanceof THREE.Mesh && !isShared(o.geometry)) o.geometry.dispose()
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
      for (const m of [o.material].flat()) if (!isShared(m)) m.dispose()
    }
  })
}

// ---------- one pet ----------

interface Skin {
  tone: PetTone
  group: THREE.Group
  material: THREE.ShaderMaterial
  drop: THREE.Mesh
  dome: THREE.Mesh
  face: Face
  bubbles: { mesh: THREE.Mesh; y: number }[]
}

interface Worn {
  group: THREE.Group
  /** When it was put on, by the view's clock. */
  since: number
  home: { y: number; tilt: number }
}

interface Spark {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  life: number
  size: number
}

const BUBBLES = [
  [-0.62, 0.42, 0.42, 0.06],
  [-0.48, 0.28, 0.6, 0.034],
  [0.6, 1.2, 0.1, 0.045],
  [0.68, 0.5, 0.3, 0.042],
  [0.2, 1.42, 0.2, 0.03],
  [0.5, 0.32, 0.55, 0.028]
]

function makeSkin(tone: PetTone): Skin {
  const group = new THREE.Group()
  const material = bodyMaterial(tone)
  const drop = mesh(
    once('drop', () => bodyGeometry(DROP, true)),
    material
  )
  const dome = mesh(
    once('dome', () => bodyGeometry(DOME, false)),
    material
  )
  drop.renderOrder = dome.renderOrder = 1
  const face = makeFace(tone)
  // Little bubbles hanging in the jelly.
  const air = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.6 })
  const bubbles = BUBBLES.map(([x, y, z, r]) => {
    const b = mesh(new THREE.SphereGeometry(r, 18, 14), air)
    b.position.set(x, y, z)
    return { mesh: b, y }
  })
  group.add(drop, dome, face.group, ...bubbles.map((b) => b.mesh))
  return { tone, group, material, drop, dome, face, bubbles }
}

/** Where the bow or clip goes: out of the way of whatever is on the head. */
function placeBow(bow: THREE.Group, wearing: ReadonlySet<PetItemId>): void {
  if (wearing.has('strawhat')) {
    bow.position.set(-0.52, 1.43, 0.66)
    bow.rotation.set(-0.1, -0.65, 0.25)
  } else if (wearing.has('beanie')) {
    bow.position.set(0.56, 1.37, 0.88)
    bow.rotation.set(-0.12, 0.56, -0.25)
  } else if (wearing.has('starband') || wearing.has('crown') || wearing.has('wreath')) {
    bow.position.set(0.72, 1.27, 0.5)
    bow.rotation.set(-0.5, 0.75, -0.35)
  } else {
    bow.position.set(0.5, 1.52, 0.36)
    bow.rotation.set(-0.55, 0.55, -0.5)
  }
}

export class BuboView {
  /** A still picture is out of date. */
  dirty = true

  private readonly options: ViewOptions
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60)
  /** Turned by dragging. */
  private readonly turn = new THREE.Group()
  /** Squashed, hopping and leaning. */
  private readonly body = new THREE.Group()
  private readonly shadow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private skin: Skin | null = null
  private readonly worn = new Map<PetItemId, Worn>()
  private sparks: Spark[] = []

  private mood: Mood
  private reacting = false
  private calmDown: ReturnType<typeof setTimeout> | undefined
  private time = rnd() * 10
  private lastFrame = 0
  private drawnSize = ''
  private squash = 0
  private squashSpeed = 0
  private height = 0
  private heightSpeed = 0
  private hopsLeft = 0
  private lean = 0
  private spin = 0
  private spinTo: number | null = null
  private nodSince = -10
  private yaw: number
  private yawSpeed = 0
  private blinkIn = 2
  private eyes: [number, number] = [0, 0]
  private pointer: [number, number] = [0, 0]
  private side: number | null = null
  private dragFrom: number | null = null
  private dragged = 0
  private readonly listeners = new AbortController()

  constructor(
    readonly canvas: HTMLCanvasElement,
    options: Partial<ViewOptions>
  ) {
    this.options = { ...DEFAULTS, ...options }
    this.mood = this.options.mood
    this.yaw = this.options.yaw

    this.scene.environmentIntensity = 0.5
    const key = new THREE.DirectionalLight('#fff4e4', 1.45)
    key.position.set(-2.6, 4.2, 3.4)
    const fill = new THREE.DirectionalLight('#dcecff', 0.45)
    fill.position.set(3.5, 1.5, 2.5)
    const back = new THREE.DirectionalLight('#ffffff', 0.9)
    back.position.set(1.5, 3, -4)
    this.scene.add(key, fill, back, new THREE.HemisphereLight('#ffffff', '#e8cdb4', 0.55))

    this.shadow = mesh(
      new THREE.PlaneGeometry(3.1, 3.1),
      new THREE.MeshBasicMaterial({
        map: glowMap(),
        color: '#6b4a30',
        transparent: true,
        opacity: 0.4,
        depthWrite: false
      })
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.position.y = -0.01
    this.shadow.renderOrder = -2
    this.shadow.visible = this.options.shadow && !this.options.only
    this.turn.add(this.body)
    this.scene.add(this.turn, this.shadow)

    // Fails here, before anything is shown, where there is no WebGL.
    getShared()
    this.dress()
    if (this.options.touch) this.listen()
  }

  /** Changes its colour, clothes, resting mood and so on. */
  set(change: Partial<ViewOptions>): void {
    Object.assign(this.options, change)
    // A reaction runs to its end first.
    if (change.mood && !this.reacting) this.mood = change.mood
    if (this.dress()) this.squashSpeed -= 2.4
  }

  /** A reaction; the face goes back to the resting mood after it. */
  play(mood: Mood, { ms = 1800, stars = 0 }: { ms?: number; stars?: number } = {}): void {
    this.mood = mood
    this.reacting = true
    this.dirty = true
    clearTimeout(this.calmDown)
    this.calmDown = setTimeout(() => {
      this.reacting = false
      this.mood = this.options.mood
      this.dirty = true
    }, ms)
    if (this.options.still) return
    if (mood === 'cheer') {
      // As high as there is room for with a hat on.
      this.heightSpeed = 3.5
      this.squashSpeed = 3
      this.spinTo = this.spin + TAU
      this.hopsLeft = 1
    } else if (mood === 'happy' || mood === 'excited') {
      this.heightSpeed = 2.7
      this.squashSpeed = 2.4
    } else if (mood === 'comfort') {
      this.squashSpeed = -1.4
      this.nodSince = this.time
    } else {
      this.squashSpeed = -2
    }
    this.throwStars(stars)
  }

  private throwStars(count: number): void {
    for (let i = 0; i < count; i++) {
      const m = mesh(
        once('spark', () => starGeometry(0.11, 0.05)),
        once('spark-material', () => starMaterial())
      )
      const a = (i / count) * TAU + 0.4
      m.position.set(Math.cos(a) * 0.6, 1.2, 0.5 + Math.sin(a) * 0.4)
      this.turn.add(m)
      this.sparks.push({
        mesh: m,
        velocity: new THREE.Vector3(Math.cos(a) * 1.15, 2.6 + rnd() * 1.1, Math.sin(a) * 0.6 + 0.3),
        life: 1.5,
        size: 0.7 + rnd() * 0.7
      })
    }
  }

  dispose(): void {
    views.delete(this)
    clearTimeout(this.calmDown)
    this.listeners.abort()
    discard(this.scene)
  }

  /** One turn of the page's animation loop. */
  tick(now: number): void {
    if (!this.canvas.isConnected) return
    const box = this.canvas.getBoundingClientRect()
    if (box.bottom < -50 || box.top > window.innerHeight + 50) return
    if (this.options.still) {
      const size = `${this.canvas.clientWidth}x${this.canvas.clientHeight}`
      if (!this.dirty && this.drawnSize === size) return
      this.settle()
      this.drawnSize = size
      this.dirty = false
      return
    }
    // Breathing looks the same at half the frames, and spares the battery.
    if (!this.lively() && now - this.lastFrame < 30) return
    this.step(Math.min(0.04, (now - this.lastFrame) / 1000))
    this.lastFrame = now
    this.draw()
  }

  /** Runs on until nothing moves any more, then draws. */
  settle(): void {
    for (let i = 0; i < 90; i++) this.step(0.016)
    this.draw()
  }

  private lively(): boolean {
    return (
      this.height > 0 ||
      this.sparks.length > 0 ||
      this.spinTo !== null ||
      this.dragFrom !== null ||
      Math.abs(this.squashSpeed) > 0.05 ||
      Math.abs(this.yawSpeed) > 0.05 ||
      [...this.worn.values()].some((w) => this.time - w.since < 0.6)
    )
  }

  /** Brings the model in line with the options; true when something was put on. */
  private dress(): boolean {
    const { tone, only, wear, still } = this.options
    this.dirty = true
    if (!only && this.skin?.tone !== tone) {
      if (this.skin) {
        this.body.remove(this.skin.group)
        discard(this.skin.group)
      }
      this.skin = makeSkin(tone)
      this.body.add(this.skin.group)
    }
    const wearing = new Set(only ? [only] : wear)
    for (const [id, { group }] of this.worn) {
      if (wearing.has(id)) continue
      this.body.remove(group)
      discard(group)
      this.worn.delete(id)
    }
    let added = false
    for (const id of wearing) {
      if (this.worn.has(id)) continue
      const group = MAKE[id]()
      this.body.add(group)
      this.worn.set(id, {
        group,
        since: still ? -10 : this.time,
        home: { y: group.position.y, tilt: group.rotation.z }
      })
      added = true
    }
    for (const id of CLIPS) {
      const clip = this.worn.get(id)
      if (!clip) continue
      placeBow(clip.group, wearing)
      clip.home = { y: clip.group.position.y, tilt: clip.group.rotation.z }
    }
    if (this.skin) {
      // The curl on top would poke through a hat.
      const hat = [...wearing].some((id) => HEADWEAR.has(id))
      this.skin.drop.visible = !hat
      this.skin.dome.visible = hat
    }
    return added
  }

  private listen(): void {
    const { canvas } = this
    const { signal } = this.listeners
    canvas.style.touchAction = 'pan-y'
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        this.dragFrom = e.clientX
        this.dragged = 0
        canvas.setPointerCapture(e.pointerId)
      },
      { signal }
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const b = canvas.getBoundingClientRect()
        this.pointer = [
          clamp(((e.clientX - b.left) / b.width) * 2 - 1, -1, 1),
          clamp(1 - ((e.clientY - b.top) / b.height) * 2, -1, 1)
        ]
        if (this.dragFrom === null) return
        const d = e.clientX - this.dragFrom
        this.dragFrom = e.clientX
        this.dragged += Math.abs(d)
        this.yaw += d * 0.011
        this.yawSpeed = d * 0.011 * 60
        this.dirty = true
      },
      { signal }
    )
    canvas.addEventListener(
      'pointerup',
      () => {
        if (this.dragFrom !== null && this.dragged < 5) {
          if (!this.options.still) {
            this.squashSpeed = -3.6
            this.heightSpeed = 1.6
          }
          this.options.onTap?.()
        }
        this.dragFrom = null
      },
      { signal }
    )
    canvas.addEventListener('pointercancel', () => (this.dragFrom = null), { signal })
    canvas.addEventListener('pointerleave', () => (this.pointer = [0, 0]), { signal })
  }

  // ---------- movement ----------

  private step(dt: number): void {
    this.time += dt
    const look = MOODS[this.mood]
    this.moveBody(look, dt)
    if (this.skin) this.moveFace(this.skin, look, dt)
    this.moveClothes()
    this.moveSparks(dt)
  }

  private moveBody(look: MoodLook, dt: number): void {
    const { still } = this.options
    const t = this.time
    this.squashSpeed += (((look.squash ?? 0) - this.squash) * 190 - this.squashSpeed * 9.5) * dt
    this.squash = clamp(this.squash + this.squashSpeed * dt, -0.34, 0.3)

    if (this.height > 0 || this.heightSpeed > 0) {
      this.heightSpeed -= 13.5 * dt
      this.height += this.heightSpeed * dt
      if (this.height <= 0) {
        this.height = 0
        this.squashSpeed = Math.min(this.squashSpeed, -2.8)
        this.heightSpeed = this.hopsLeft > 0 ? 2.6 : 0
        this.hopsLeft = Math.max(0, this.hopsLeft - 1)
      }
    }
    if (this.spinTo !== null) {
      this.spin += (this.spinTo - this.spin) * Math.min(1, dt * 5.5)
      if (Math.abs(this.spinTo - this.spin) < 0.004) {
        this.spin = 0
        this.spinTo = null
      }
    }
    if (this.dragFrom === null && !still) {
      this.yaw += this.yawSpeed * dt
      this.yawSpeed *= Math.exp(-dt * 3.2)
      if (Math.abs(this.yawSpeed) < 0.25) {
        const front = this.options.yaw
        const home = front + Math.round((this.yaw - front) / TAU) * TAU
        this.yaw += (home - this.yaw) * Math.min(1, dt * 1.4)
      }
    }
    this.lean += ((look.tilt ?? 0) - this.lean) * Math.min(1, dt * 6)

    const asleep = this.mood === 'sleep'
    const breath = still ? 0 : Math.sin(t * (asleep ? 1.2 : 2.1)) * (asleep ? 0.03 : 0.016)
    const tall = 1 + this.squash + breath
    const wide = 1 / Math.sqrt(tall)
    const sinceNod = t - this.nodSince
    const nod = sinceNod < 1.3 ? Math.sin(sinceNod * 10) * 0.07 * (1 - sinceNod / 1.3) : 0
    this.body.scale.set(wide, tall, wide)
    this.body.position.y = this.height
    this.body.rotation.set(nod, 0, (still ? 0 : Math.sin(t * 1.05) * 0.016) - this.lean)
    this.turn.rotation.y = this.yaw + this.spin

    const broad = ['swimring', 'cape', 'tutu'].some((id) => this.worn.has(id as PetItemId))
      ? 0.2
      : 0
    this.shadow.material.opacity = 0.42 / (1 + this.height * 1.7)
    this.shadow.scale.setScalar((wide + broad) * (1 + this.height * 0.15))
  }

  private moveFace(skin: Skin, look: MoodLook, dt: number): void {
    const { still } = this.options
    skin.material.uniforms.uTime.value = this.time
    skin.material.uniforms.uWobble.value = clamp(Math.abs(this.squashSpeed) * 0.22)
    this.blinkIn -= dt
    if (this.blinkIn < -0.13) this.blinkIn = 1.8 + rnd() * 3
    const blinking = !still && this.blinkIn < 0

    for (const [name, pair] of Object.entries(skin.face.eyes)) {
      for (const eye of pair) eye.visible = name === look.eyes
    }
    for (const [name, mouth] of Object.entries(skin.face.mouths)) {
      mouth.visible = name === look.mouth
    }
    const target = look.look ?? (still ? [0, 0] : this.pointer)
    this.eyes[0] += (target[0] - this.eyes[0]) * Math.min(1, dt * 8)
    this.eyes[1] += (target[1] - this.eyes[1]) * Math.min(1, dt * 8)
    skin.face.eyes.open.forEach((eye, i) => {
      const side = i === 0 ? -1 : 1
      seat(eye, EYE_ANGLE * side + this.eyes[0] * 0.05, EYE_HEIGHT + this.eyes[1] * 0.035)
      eye.scale.y = blinking ? 0.1 : 1
    })
    if (still) return
    skin.bubbles.forEach((b, i) => {
      b.mesh.position.y = b.y + Math.sin(this.time * 0.9 + i * 2) * 0.035
    })
  }

  private moveClothes(): void {
    const t = this.time
    for (const { group, since, home } of this.worn.values()) {
      // New things drop on from above, a little large, and settle.
      const age = t - since
      const fall = age > 0.6 ? 0 : (1 - age / 0.6) ** 2 * Math.cos(age * 9)
      group.scale.setScalar(1 + 0.28 * fall)
      group.position.y = home.y + 0.75 * fall
      if (this.options.still) continue
      const drift = group.userData.float as number | undefined
      if (drift && fall === 0) {
        group.position.y = home.y + Math.sin(t * 1.6) * 0.035 * drift
        group.rotation.z = home.tilt + Math.sin(t * 1.1) * 0.05 * drift
      }
      for (const part of group.children) {
        const phase = part.userData.twinkle as number | undefined
        if (phase && part instanceof THREE.Sprite) {
          part.material.opacity = 0.3 + 0.14 * Math.sin(t * 3 + phase * 2)
        }
      }
    }
  }

  private moveSparks(dt: number): void {
    for (const s of this.sparks) {
      s.life -= dt
      s.velocity.y -= 4.6 * dt
      s.mesh.position.addScaledVector(s.velocity, dt)
      s.mesh.rotation.y += dt * 5
      s.mesh.rotation.z += dt * 2
      s.mesh.scale.setScalar(s.size * clamp(s.life * 2.5))
      if (s.life <= 0) this.turn.remove(s.mesh)
    }
    this.sparks = this.sparks.filter((s) => s.life > 0)
  }

  // ---------- drawing ----------

  /** The whole pet with its hat and room to hop, or one thing close up. */
  private frame(aspect: number): void {
    const { camera, options } = this
    camera.aspect = aspect
    const far = 1 / Math.min(1, aspect) / options.zoom
    if (options.only) {
      this.scene.updateMatrixWorld(true)
      const { center, radius } = new THREE.Box3()
        .setFromObject(this.body)
        .getBoundingSphere(new THREE.Sphere())
      const d = ((radius * 0.94) / Math.sin((camera.fov * Math.PI) / 360)) * far
      const up = options.elevation ?? 0.3
      camera.position.set(center.x, center.y + Math.sin(up) * d, center.z + Math.cos(up) * d)
      camera.lookAt(center)
    } else {
      // The umbrella, balloon or wand hangs to one side: move over and back for it.
      const side = [...this.worn.keys()].some((id) => HELD.has(id)) ? 0.3 : 0
      const from = this.side ?? side
      this.side = options.still ? side : from + (side - from) * 0.08
      const d = 7.6 * far * (1 + this.side * 0.5)
      camera.position.set(this.side, 1.02 + d * 0.15, d)
      camera.lookAt(this.side, 1.02, 0)
    }
    camera.updateProjectionMatrix()
  }

  private draw(): void {
    const { canvas } = this
    const scale = this.options.size ? 1 : Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round((this.options.size ?? canvas.clientWidth) * scale)
    const h = Math.round((this.options.size ?? canvas.clientHeight) * scale)
    if (!w || !h) return
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const { renderer, environment } = getShared()
    this.scene.environment = environment
    const full = renderer.getSize(new THREE.Vector2())
    if (full.x < w || full.y < h) {
      full.max(new THREE.Vector2(w, h))
      renderer.setSize(full.x, full.y, false)
    }
    // Drawn in the top left corner of the shared canvas, then copied.
    renderer.setViewport(0, full.y - h, w, h)
    renderer.setScissor(0, full.y - h, w, h)
    renderer.setScissorTest(true)
    renderer.clear()
    this.frame(w / h)
    renderer.render(this.scene, this.camera)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(renderer.domElement, 0, 0, w, h, 0, 0, w, h)
  }
}

// ---------- the animation loop ----------

const views = new Set<BuboView>()
let running = false

function loop(now: number): void {
  for (const v of views) v.tick(now)
  running = views.size > 0
  if (running) requestAnimationFrame(loop)
}

/** Shows Bubo on a canvas. Throws where there is no WebGL. */
export function mount(canvas: HTMLCanvasElement, options: Partial<ViewOptions>): BuboView {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const view = new BuboView(canvas, { still, ...options })
  views.add(view)
  if (!running) {
    running = true
    requestAnimationFrame(loop)
  }
  return view
}
