import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Bubo is built in code, with no model files: a body turned from an outline, and things to wear
// shaped to fit it. Units: the body is about 2 wide and 2 tall, standing on y = 0, facing +z.

export const TAU = Math.PI * 2
export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x))
/** smoothstep */
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// ---------- the body's outline, as [radius, height] ----------
type Point = [radius: number, height: number]

// DROP has the curl on top; DOME is the same body under a hat.
export const DROP: Point[] = [
  [0, 0],
  [0.42, 0],
  [0.82, 0.05],
  [1.04, 0.28],
  [1.1, 0.6],
  [1.06, 0.92],
  [0.92, 1.2],
  [0.7, 1.43],
  [0.44, 1.6],
  [0.23, 1.73],
  [0.12, 1.86],
  [0.065, 1.97],
  [0, 2.02]
]
export const DOME: Point[] = [
  [0, 0],
  [0.42, 0],
  [0.82, 0.05],
  [1.04, 0.28],
  [1.1, 0.6],
  [1.06, 0.92],
  [0.93, 1.2],
  [0.72, 1.43],
  [0.42, 1.59],
  [0.001, 1.66]
]
const curve = (pts: Point[]): THREE.Vector2[] =>
  new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)))
    .getPoints(110)
    .map((p) => new THREE.Vector2(Math.max(0, p.x), Math.max(0, p.y)))
export const OUTLINE = curve(DOME)
/** The body's radius at a height. */
export function radiusAt(y: number): number {
  for (let i = 12; i < OUTLINE.length - 1; i++) {
    const a = OUTLINE[i],
      b = OUTLINE[i + 1]
    if (a.y <= y && b.y >= y) return a.x + ((b.x - a.x) * (y - a.y)) / Math.max(1e-5, b.y - a.y)
  }
  return 0
}
export function bodyGeometry(pts: Point[], bend: boolean): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.LatheGeometry(curve(pts), 96)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const p = g.attributes.position
  if (bend)
    for (let i = 0; i < p.count; i++) {
      const k = smooth(1.5, 2.06, p.getY(i))
      p.setX(i, p.getX(i) + 0.2 * k * k)
      p.setY(i, p.getY(i) - 0.07 * k * k)
    }
  g = mergeVertices(g, 1e-4)
  g.computeVertexNormals()
  return g
}

/** Puts an object on the body's surface, facing out. */
export function seat<T extends THREE.Object3D>(obj: T, theta: number, y: number, off = 0): T {
  const r = radiusAt(y) + off
  const slope = (radiusAt(y + 0.04) - radiusAt(y - 0.04)) / 0.08
  obj.position.set(r * Math.sin(theta), y, r * Math.cos(theta))
  obj.rotation.order = 'YXZ'
  obj.rotation.set(Math.atan(slope), theta, 0)
  return obj
}

export type Vec3 = [x: number, y: number, z: number]

/** A parametric surface over u and v, 0 to 1 each; closed ones are round in v. */
export function surf(
  nu: number,
  nv: number,
  fn: (u: number, v: number) => Vec3,
  { closed = true, ru = 1, rv = 1 }: { closed?: boolean; ru?: number; rv?: number } = {}
): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      pos.push(...fn(i / nu, j / nv))
      uv.push((j / nv) * rv, (i / nu) * ru)
    }
  const w = nv + 1
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * w + j
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  if (closed) {
    const n = g.attributes.normal
    for (let i = 0; i <= nu; i++) {
      const a = i * w,
        b = a + nv
      const v = new THREE.Vector3(
        n.getX(a) + n.getX(b),
        n.getY(a) + n.getY(b),
        n.getZ(a) + n.getZ(b)
      ).normalize()
      n.setXYZ(a, v.x, v.y, v.z)
      n.setXYZ(b, v.x, v.y, v.z)
    }
  }
  return g
}
/** A point on a circle around the upright axis; phi 0 is the front. */
export const ring = (phi: number, r: number, y: number): Vec3 => [
  r * Math.sin(phi),
  y,
  r * Math.cos(phi)
]

export function mesh<M extends THREE.Material | THREE.Material[]>(
  geometry: THREE.BufferGeometry,
  material: M
): THREE.Mesh<THREE.BufferGeometry, M> {
  return new THREE.Mesh(geometry, material)
}

export const tube = (
  points: THREE.Vector3[],
  segments: number,
  radius: number,
  sides: number,
  closed = false
): THREE.BufferGeometry =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points, closed),
    segments,
    radius,
    sides,
    closed
  )

/** A puffy five-pointed star with rounded points. */
export function starGeometry(r = 0.1, depth = 0.05, inner = 0.56): THREE.BufferGeometry {
  const s = new THREE.Shape()
  const pts: THREE.Vector2[] = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + Math.PI / 2
    const k = i % 2 ? r * inner : r
    pts.push(new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k))
  }
  // rounded points
  for (let i = 0; i < 10; i++) {
    const p = pts[i],
      a = pts[(i + 9) % 10],
      b = pts[(i + 1) % 10]
    const k = i % 2 ? 0.2 : 0.34
    const s1 = p.clone().lerp(a, k),
      s2 = p.clone().lerp(b, k)
    if (i === 0) s.moveTo(s1.x, s1.y)
    else s.lineTo(s1.x, s1.y)
    s.quadraticCurveTo(p.x, p.y, s2.x, s2.y)
  }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.7,
    bevelSize: r * 0.16,
    bevelSegments: 5,
    curveSegments: 6
  })
  g.translate(0, 0, -depth / 2)
  return g
}
