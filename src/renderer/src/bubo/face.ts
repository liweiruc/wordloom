import * as THREE from 'three'
import type { PetTone } from '../../../shared/types'
import { glowMap, std, TONES } from './materials'
import { mesh, radiusAt, ring, seat, surf, tube } from './shapes'

/** Where the eyes sit: either side of the front, and how high. */
export const EYE_ANGLE = 0.35
export const EYE_HEIGHT = 0.985

/** A picture laid on the body's skin. */
function decal(
  theta: number,
  y0: number,
  w: number,
  h: number,
  material: THREE.Material,
  off = 0.008
): THREE.Mesh {
  const g = surf(
    14,
    14,
    (u, v) => {
      const y = y0 + (u - 0.5) * h
      const r = radiusAt(y) + off
      return ring(theta + ((v - 0.5) * w) / radiusAt(y0), r, y)
    },
    { closed: false }
  )
  const m = mesh(g, material)
  m.renderOrder = 2
  return m
}
/** A line with round ends: shut eyes and the small smile. */
function stroke(points: [number, number][], r: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  g.add(
    mesh(
      tube(
        points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
        24,
        r,
        10
      ),
      mat
    )
  )
  for (const p of [points[0], points[points.length - 1]]) {
    const s = mesh(new THREE.SphereGeometry(r, 12, 10), mat)
    s.position.set(p[0], p[1], 0)
    g.add(s)
  }
  return g
}
export type Eyes = 'open' | 'happy' | 'sleep'
export type Mouth = 'smile' | 'open' | 'o'

export interface Face {
  group: THREE.Group
  eyes: Record<Eyes, THREE.Object3D[]>
  mouths: Record<Mouth, THREE.Object3D>
}

/** Every eye and mouth there is; the view shows one pair and one mouth at a time. */
export function makeFace(tone: PetTone): Face {
  const g = new THREE.Group()
  const ink = std('#33241f', {
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 0.8
  })
  const shine = new THREE.MeshBasicMaterial({ color: '#fff' })
  const eyes: Face['eyes'] = { open: [], happy: [], sleep: [] }
  for (const s of [-1, 1]) {
    const e = new THREE.Group()
    const ball = mesh(new THREE.SphereGeometry(0.094, 32, 24), ink)
    ball.scale.set(1, 1.12, 0.42)
    const h1 = mesh(new THREE.SphereGeometry(0.031, 14, 12), shine)
    h1.position.set(-0.03, 0.042, 0.034)
    h1.scale.z = 0.35
    const h2 = mesh(new THREE.SphereGeometry(0.015, 12, 10), shine)
    h2.position.set(0.032, -0.036, 0.036)
    h2.scale.z = 0.35
    e.add(ball, h1, h2)
    seat(e, EYE_ANGLE * s, EYE_HEIGHT, 0.0)
    eyes.open.push(e)
    const hap = stroke(
      [
        [-0.095, -0.035],
        [-0.055, 0.032],
        [0, 0.056],
        [0.055, 0.032],
        [0.095, -0.035]
      ],
      0.021,
      ink
    )
    seat(hap, EYE_ANGLE * s, EYE_HEIGHT, 0.012)
    eyes.happy.push(hap)
    const sl = stroke(
      [
        [-0.095, 0.015],
        [-0.05, -0.028],
        [0, -0.04],
        [0.05, -0.028],
        [0.095, 0.015]
      ],
      0.018,
      ink
    )
    seat(sl, EYE_ANGLE * s, EYE_HEIGHT - 0.01, 0.012)
    eyes.sleep.push(sl)
    g.add(e, hap, sl)
  }
  const blushMat = new THREE.MeshBasicMaterial({
    map: glowMap(),
    color: TONES[tone].blush,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  })
  g.add(decal(-0.62, 0.83, 0.36, 0.24, blushMat), decal(0.62, 0.83, 0.36, 0.24, blushMat))
  const MY = 0.855
  const smile = stroke(
    [
      [-0.06, 0.022],
      [-0.032, -0.014],
      [0, -0.024],
      [0.032, -0.014],
      [0.06, 0.022]
    ],
    0.0145,
    ink
  )
  const open = new THREE.Group()
  const ms = new THREE.Shape()
  ms.moveTo(-0.088, 0.035)
  ms.quadraticCurveTo(0, 0.052, 0.088, 0.035)
  ms.bezierCurveTo(0.09, -0.1, -0.09, -0.1, -0.088, 0.035)
  open.add(
    mesh(
      new THREE.ExtrudeGeometry(ms, {
        depth: 0.004,
        bevelEnabled: true,
        bevelSize: 0.008,
        bevelThickness: 0.008,
        bevelSegments: 4,
        curveSegments: 20
      }),
      std('#8c3340', { roughness: 0.4 })
    )
  )
  const tongue = mesh(new THREE.SphereGeometry(0.045, 20, 14), std('#ff8f8f', { roughness: 0.35 }))
  tongue.scale.set(1.05, 0.6, 0.28)
  tongue.position.set(0, -0.037, 0.01)
  open.add(tongue)
  const o = mesh(new THREE.SphereGeometry(0.034, 20, 16), std('#8c3340', { roughness: 0.4 }))
  o.scale.set(0.85, 1.1, 0.35)
  const mouths: Face['mouths'] = { smile, open, o: new THREE.Group().add(o) }
  for (const m of Object.values(mouths)) g.add(seat(m, 0, MY, 0.01))
  return { group: g, eyes, mouths }
}
