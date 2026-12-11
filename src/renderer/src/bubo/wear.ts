import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { PetItemId } from '../../../shared/types'
import { fur, glow, knitBump, lemonMap, nebulaMap, starMaterial, std, strawMap } from './materials'
import {
  mesh,
  OUTLINE,
  radiusAt,
  ring,
  smooth,
  starGeometry,
  surf,
  TAU,
  tube,
  type Vec3
} from './shapes'

// Everything Bubo can wear. Each one is shaped around the body, so it is made already in place.
// userData.float: hangs in the air and drifts, by this much. userData.twinkle: a glow that pulses.

export const MAKE: Record<PetItemId, () => THREE.Group> = {
  // 居家
  beanie() {
    const g = new THREE.Group()
    const wool = std('#e8785f', {
      bumpMap: knitBump(),
      bumpScale: 5,
      roughness: 0.95,
      sheen: 1,
      sheenColor: new THREE.Color('#ffc9b4'),
      sheenRoughness: 0.6
    })
    const ribs = 22
    const dome = surf(
      50,
      264,
      (u, v) => {
        const a = (u * Math.PI) / 2
        const phi = v * TAU
        const rib = 1 + 0.02 * Math.pow(Math.abs(Math.cos((phi * ribs) / 2)), 0.7) * Math.cos(a)
        return ring(phi, 0.95 * Math.cos(a) ** 0.78 * rib, 1.24 + 0.64 * Math.sin(a) ** 1.05)
      },
      { ru: 13, rv: ribs * 2 }
    )
    g.add(mesh(dome, wool))
    const cream = std('#fbe6cc', {
      roughness: 0.95,
      sheen: 1,
      sheenColor: new THREE.Color('#ffffff')
    })
    const cuff = surf(
      28,
      288,
      (u, v) => {
        const a = u * TAU,
          phi = v * TAU
        const rib = Math.pow(Math.abs(Math.cos(phi * 24)), 0.6)
        const k = 0.074 + 0.034 * rib
        return ring(
          phi,
          0.945 + k * Math.cos(a) - 0.04 * Math.sin(a),
          1.235 + 0.155 * Math.sin(a) * (1 - 0.18 * Math.cos(a) ** 2)
        )
      },
      { ru: 8, rv: 48 }
    )
    cream.side = THREE.DoubleSide
    g.add(mesh(cuff, cream))
    const pom = fur(new THREE.SphereGeometry(0.16, 40, 28), '#f7dfc4', '#fffaf0', {
      len: 0.11,
      shells: 24,
      density: [64, 34],
      droop: 0.15
    })
    pom.position.y = 1.96
    g.add(pom)
    g.rotation.set(-0.05, 0, -0.07)
    g.position.set(-0.02, 0.06, 0)
    return g
  },
  fluff() {
    const g = new THREE.Group()
    const y0 = 0.5
    const wrap = surf(36, 160, (u, v) => {
      const a = u * TAU,
        phi = v * TAU
      const lump = 1 + 0.07 * Math.sin(phi * 9) + 0.04 * Math.sin(phi * 5 + 1)
      return ring(
        phi,
        radiusAt(y0) + 0.045 + 0.115 * lump * Math.cos(a),
        y0 - 0.02 * Math.cos(phi) + 0.14 * lump * Math.sin(a)
      )
    })
    g.add(fur(wrap, '#fbe3cc', '#fffaf3', { len: 0.085, shells: 24, density: [290, 34] }))
    for (const s of [-1, 1]) {
      const cord = [
        new THREE.Vector3(0.04 * s, 0.47, 1.28),
        new THREE.Vector3(0.1 * s, 0.38, 1.33),
        new THREE.Vector3(0.13 * s, 0.27, 1.3)
      ]
      g.add(mesh(tube(cord, 16, 0.014, 8), std('#e8785f', { roughness: 0.9 })))
      const p = fur(new THREE.SphereGeometry(0.052, 24, 18), '#dd6f58', '#f69a82', {
        len: 0.04,
        shells: 14,
        density: [36, 20],
        droop: 0.1
      })
      p.position.set(0.13 * s, 0.22, 1.3)
      g.add(p)
    }
    return g
  },
  cushion() {
    const g = new THREE.Group()
    const half = (sgn: number): THREE.BufferGeometry =>
      surf(
        40,
        40,
        (u, v) => {
          const x = u * 2 - 1,
            z = v * 2 - 1
          const pinch = 1 - 0.13 * (1 - x * x) * Math.abs(z) ** 3
          const pinch2 = 1 - 0.13 * (1 - z * z) * Math.abs(x) ** 3
          const puff = Math.pow(Math.max(0, (1 - x ** 4) * (1 - z ** 4)), 0.5)
          return [x * 0.3 * pinch2, z * 0.27 * pinch, sgn * 0.135 * puff]
        },
        { closed: false, ru: 6, rv: 6 }
      )
    const cloth = std('#8fb9d8', {
      bumpMap: knitBump(),
      bumpScale: 1.6,
      roughness: 0.95,
      side: THREE.DoubleSide,
      sheen: 1,
      sheenColor: new THREE.Color('#e6f5ff')
    })
    g.add(mesh(half(1), cloth), mesh(half(-1), cloth))
    const h = new THREE.Shape()
    h.moveTo(0, -0.1)
    h.bezierCurveTo(-0.2, 0.03, -0.1, 0.15, 0, 0.07)
    h.bezierCurveTo(0.1, 0.15, 0.2, 0.03, 0, -0.1)
    const hg = new THREE.ExtrudeGeometry(h, {
      depth: 0.015,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.018,
      bevelSegments: 4,
      curveSegments: 16
    })
    const heart = mesh(hg, std('#fff4e6', { roughness: 0.9 }))
    heart.position.z = 0.122
    g.add(heart)
    g.position.set(-0.72, 0.3, 1.12)
    g.rotation.set(-0.2, -0.5, 0.2)
    g.userData.float = 0.4
    return g
  },
  // 星空
  starband() {
    const g = new THREE.Group()
    const side = OUTLINE.filter((p) => p.y > 1.02 && p.x > 0.04)
    const up = side.map((p) => new THREE.Vector3(-p.x - 0.02, p.y + 0.02, 0.1))
    const pts = [
      ...up,
      new THREE.Vector3(0, 1.69, 0.1),
      ...up.map((p) => new THREE.Vector3(-p.x, p.y, p.z)).reverse()
    ].filter((_, i, all) => i % 3 === 0 || i === all.length - 1)
    const band = tube(pts, 120, 0.036, 14)
    g.add(mesh(band, std('#5b55c4', { roughness: 0.25, clearcoat: 1, metalness: 0.1 })))
    const big = mesh(starGeometry(0.21, 0.08), starMaterial('#ffc233', 0.3))
    big.position.set(0, 1.88, 0.1)
    g.add(big)
    for (const s of [-1, 1]) {
      const st = mesh(starGeometry(0.12, 0.055), starMaterial(s < 0 ? '#ffc2e2' : '#a9deff', 0))
      st.material.emissive.set(s < 0 ? '#ff7fc0' : '#5fb8ff')
      st.material.emissiveIntensity = 0.25
      st.position.set(0.45 * s, 1.71, 0.1)
      st.rotation.z = -0.35 * s
      g.add(st)
      const t = mesh(new THREE.SphereGeometry(0.042, 18, 14), starMaterial('#fff1b8', 0.5))
      t.position.set(0.79 * s, 1.43, 0.1)
      g.add(t)
    }
    const gl = glow('#ffcf5a', 0.9, 0.38)
    gl.position.set(0, 1.9, 0.05)
    gl.userData.twinkle = 1
    g.add(gl)
    return g
  },
  cape() {
    const g = new THREE.Group()
    const open = 0.7
    const fold = (u: number, v: number): Vec3 => {
      const phi = open + v * (TAU - 2 * open)
      const c = Math.cos(phi)
      const back = (1 - c) / 2
      const top = 0.6 + 0.42 * back
      const y = top - u * (top - 0.03)
      const wave = Math.sin(v * TAU * 7) * 0.055 * u ** 1.2 + Math.sin(v * TAU * 3 + 1) * 0.03 * u
      const r =
        Math.max(radiusAt(top), radiusAt(Math.max(0.5, y))) +
        0.04 +
        (0.16 + 0.34 * Math.sin(v * Math.PI) ** 0.6) * u ** 1.1 +
        wave
      return ring(phi, r, y + 0.03 * Math.sin(v * TAU * 7) * u)
    }
    const sheet = surf(50, 220, fold, { closed: false })
    const m = new THREE.MeshPhysicalMaterial({
      map: nebulaMap(),
      emissiveMap: nebulaMap(),
      emissive: 0xffffff,
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      roughness: 0.35,
      envMapIntensity: 0.6,
      sheen: 1,
      sheenColor: new THREE.Color('#ffb8ec'),
      iridescence: 0.6,
      depthWrite: true
    })
    // the far side goes under the jelly, the near side over it
    const inside = m.clone()
    inside.side = THREE.FrontSide
    m.side = THREE.BackSide
    const c1 = mesh(sheet, m),
      c2 = mesh(sheet, inside)
    c1.renderOrder = 0
    c2.renderOrder = 2
    g.add(c1, c2)
    // a rolled collar along the top, open at the front
    const line: THREE.Vector3[] = []
    for (let i = 0; i <= 80; i++) line.push(new THREE.Vector3(...fold(0, i / 80)))
    const gold = std('#ffd977', { roughness: 0.25, metalness: 0.55, envMapIntensity: 1 })
    g.add(mesh(tube(line, 120, 0.036, 12), std('#8f7be6', { roughness: 0.4, sheen: 1 })))
    const hem: THREE.Vector3[] = []
    for (let i = 0; i <= 220; i++) hem.push(new THREE.Vector3(...fold(1, i / 220)))
    g.add(mesh(tube(hem, 320, 0.011, 6), gold))
    for (const e of [0, 1]) {
      const b = mesh(new THREE.SphereGeometry(0.06, 20, 16), gold)
      b.position.set(...fold(0, e))
      g.add(b)
    }
    return g
  },
  pendant() {
    const g = new THREE.Group()
    const gold = std('#ffd977', { roughness: 0.22, metalness: 0.6, envMapIntensity: 1 })
    const bead = new THREE.SphereGeometry(0.023, 12, 10)
    const n = 76
    const beads = new THREE.InstancedMesh(bead, gold, n)
    const M = new THREE.Matrix4()
    for (let i = 0; i < n; i++) {
      const phi = (i / n) * TAU
      const y = 0.64 - 0.13 * Math.pow(Math.max(0, Math.cos(phi)), 3)
      const r = radiusAt(y) + 0.02
      M.setPosition(r * Math.sin(phi), y, r * Math.cos(phi))
      beads.setMatrixAt(i, M)
    }
    g.add(beads)
    const st = mesh(starGeometry(0.15, 0.07), starMaterial('#ffc233', 0.3))
    st.position.set(0, 0.36, radiusAt(0.36) + 0.085)
    g.add(st)
    const gl = glow('#ffcf5a', 0.62, 0.32)
    gl.position.set(0, 0.36, radiusAt(0.36) + 0.14)
    gl.userData.twinkle = 2
    g.add(gl)
    return g
  },
  // 夏日
  strawhat() {
    const g = new THREE.Group()
    const t = strawMap()
    const straw = std('#ffffff', {
      map: t,
      bumpMap: t,
      bumpScale: 2.5,
      roughness: 0.85,
      side: THREE.DoubleSide
    })
    const brim = surf(
      26,
      180,
      (u, v) => {
        const phi = v * TAU
        const r = 0.8 + 0.62 * u
        return ring(
          phi,
          r,
          1.31 - 0.1 * u + 0.1 * u * u * Math.sin(phi * 2 + 0.6) * 0.7 + 0.07 * u ** 3
        )
      },
      { ru: 4, rv: 26 }
    )
    g.add(mesh(brim, straw))
    const edge: THREE.Vector3[] = []
    for (let i = 0; i < 120; i++) {
      const phi = (i / 120) * TAU
      edge.push(new THREE.Vector3(...ring(phi, 1.42, 1.28 + 0.07 * Math.sin(phi * 2 + 0.6))))
    }
    g.add(mesh(tube(edge, 180, 0.026, 8, true), std('#dcae62', { roughness: 0.9 })))
    const crown = surf(
      44,
      120,
      (u, v) => {
        const a = (u * Math.PI) / 2
        return ring(
          v * TAU,
          0.87 * Math.pow(Math.cos(a), 0.42) * (1 - 0.06 * Math.sin(a)),
          1.28 + 0.56 * Math.pow(Math.sin(a), 0.9)
        )
      },
      { ru: 5, rv: 15 }
    )
    g.add(mesh(crown, straw))
    const ribbon = surf(8, 120, (u, v) =>
      ring(v * TAU, 0.885 - 0.012 * u + 0.012 * Math.sin(u * Math.PI), 1.315 + 0.15 * u)
    )
    const blue = std('#3f9ccb', {
      roughness: 0.45,
      side: THREE.DoubleSide,
      sheen: 1,
      sheenColor: new THREE.Color('#bfe9ff')
    })
    g.add(mesh(ribbon, blue))
    const flower = new THREE.Group()
    for (let i = 0; i < 6; i++) {
      const p = mesh(new THREE.SphereGeometry(0.075, 20, 14), std('#fffdf6', { roughness: 0.6 }))
      const a = (i / 6) * TAU
      p.scale.set(1, 0.72, 0.34)
      p.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0)
      p.rotation.z = a
      flower.add(p)
    }
    const eye = mesh(new THREE.SphereGeometry(0.05, 18, 14), std('#ffc62e'))
    eye.scale.z = 0.6
    eye.position.z = 0.03
    flower.add(eye)
    flower.position.set(0.56, 1.42, 0.73)
    flower.rotation.set(0, 0.68, 0.2)
    g.add(flower)
    g.rotation.x = -0.1
    g.rotation.z = 0.05
    g.position.set(0, 0.03, -0.03)
    return g
  },
  lemon() {
    const g = new THREE.Group()
    const line: THREE.Vector3[] = []
    const at = (phi: number): [y: number, radius: number] => {
      const y = 0.8 - 0.07 * Math.pow(Math.max(0, Math.cos(phi)), 2)
      return [y, radiusAt(y)]
    }
    for (let i = 0; i < 90; i++) {
      const phi = (i / 90) * TAU
      const [y, r] = at(phi)
      line.push(new THREE.Vector3(...ring(phi, r + 0.016, y)))
    }
    g.add(mesh(tube(line, 160, 0.017, 8, true), std('#6cab4f', { roughness: 0.7 })))
    const slice = (phi: number, r: number): void => {
      const [y, R0] = at(phi)
      const rind = std('#f7c92b', { roughness: 0.45, clearcoat: 0.6 })
      const face = std('#ffffff', {
        map: lemonMap(),
        roughness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.2,
        emissive: new THREE.Color('#ffdf55'),
        emissiveIntensity: 0.08
      })
      const m = mesh(new THREE.CylinderGeometry(r, r, 0.05, 44), [rind, face, face])
      m.geometry.rotateX(Math.PI / 2)
      m.position.set((R0 + 0.06) * Math.sin(phi), y - r * 0.82, (R0 + 0.06) * Math.cos(phi))
      m.rotation.order = 'YXZ'
      m.rotation.set(0.06, phi, phi * 1.2)
      g.add(m)
    }
    slice(0, 0.15)
    slice(-0.36, 0.105)
    slice(0.36, 0.105)
    for (const phi of [-0.2, 0.2, -0.54, 0.54]) {
      const leaf = mesh(new THREE.SphereGeometry(0.075, 16, 12), std('#6dbb57', { roughness: 0.5 }))
      const [y, r] = at(phi)
      leaf.scale.set(0.42, 1, 0.22)
      leaf.position.set((r + 0.05) * Math.sin(phi), y - 0.04, (r + 0.05) * Math.cos(phi))
      leaf.rotation.order = 'YXZ'
      leaf.rotation.set(0, phi, phi > 0 ? 0.5 : -0.5)
      g.add(leaf)
    }
    return g
  },
  swimring() {
    const g = new THREE.Group()
    const geo = new THREE.TorusGeometry(1.17, 0.2, 36, 160)
    geo.rotateX(Math.PI / 2)
    const col = new Float32Array(geo.attributes.position.count * 3)
    const A = new THREE.Color('#ff7d6b'),
      B = new THREE.Color('#fffaf0'),
      C = new THREE.Color()
    for (let i = 0; i < geo.attributes.position.count; i++) {
      const phi = Math.atan2(geo.attributes.position.getX(i), geo.attributes.position.getZ(i))
      const s = Math.sin(phi * 5 + Math.PI / 2)
      C.copy(A).lerp(B, smooth(-0.06, 0.06, s))
      C.toArray(col, i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const r = mesh(
      geo,
      std('#ffffff', {
        vertexColors: true,
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.8
      })
    )
    r.position.y = 0.2
    g.add(r)
    const valve = mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.06, 18),
      std('#ffd04a', { clearcoat: 1 })
    )
    valve.position.set(0.86, 0.41, 0.8)
    g.add(valve)
    return g
  },
  // 小配饰
  glasses() {
    const frame = std('#7a4a2a', { roughness: 0.22, clearcoat: 1 })
    return spectacles(frame, () => {
      const l = new THREE.Group()
      l.add(mesh(new THREE.TorusGeometry(0.2, 0.024, 16, 60), frame))
      const lens = mesh(new THREE.CircleGeometry(0.195, 48), lensMaterial('#dff3ff', 0.1))
      lens.renderOrder = 3
      l.add(lens, glare())
      return l
    })
  },
  bow() {
    const g = new THREE.Group()
    const silk = std('#f26f8b', {
      roughness: 0.38,
      sheen: 1,
      sheenColor: new THREE.Color('#ffd0da'),
      side: THREE.DoubleSide
    })
    for (const s of [-1, 1]) {
      const lobe = surf(34, 40, (u, v) => {
        const a = v * TAU
        const w = 0.055 + 0.13 * Math.sin(u * Math.PI * 0.62) ** 1.1
        const cap = Math.sqrt(Math.max(0, 1 - smooth(0.8, 1, u) ** 2))
        const pleat = 1 + 0.1 * Math.cos(a * 2) * (1 - u) * Math.cos(a * 5)
        return [s * (0.03 + 0.25 * u), Math.sin(a) * w * cap * pleat, Math.cos(a) * 0.5 * w * cap]
      })
      const m = mesh(lobe, silk)
      m.rotation.z = 0.16 * s
      g.add(m)
      const tail = surf(
        16,
        12,
        (u, v) => {
          const w = 0.045 + 0.04 * u
          return [
            s * (0.02 + 0.14 * u) + (v - 0.5) * 2 * w * 0.8,
            -0.03 - 0.2 * u - (u > 0.9 ? 0.03 * (Math.abs(v - 0.5) * 2) : 0),
            0.015 + 0.02 * Math.sin(u * 5 + v * 2)
          ]
        },
        { closed: false }
      )
      g.add(mesh(tail, silk))
    }
    const knot = mesh(new THREE.SphereGeometry(0.065, 24, 18), silk)
    knot.scale.set(0.85, 1.05, 0.85)
    knot.position.z = 0.02
    g.add(knot)
    return g
  },
  umbrella() {
    const g = new THREE.Group()
    const n = 8
    const canopy = surf(30, 192, (u, v) => {
      const a = u * 1.32
      const seg = Math.abs(Math.sin((v * TAU * n) / 2))
      const puff = 1 + 0.05 * seg * u
      const y = Math.cos(a) * 0.5 - 0.5 + 0.06 * seg * u * u
      return ring(v * TAU, 0.52 * Math.sin(a) * puff, y * 0.82)
    })
    const col = new Float32Array(canopy.attributes.position.count * 3)
    const A = new THREE.Color('#5fb3e0'),
      B = new THREE.Color('#fffaf0'),
      C = new THREE.Color()
    for (let i = 0; i < canopy.attributes.position.count; i++) {
      const v = canopy.attributes.uv.getX(i)
      C.copy(Math.floor(v * n - 1e-6) % 2 ? A : B).toArray(col, i * 3)
    }
    canopy.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const top = mesh(
      canopy,
      std('#fff', { vertexColors: true, side: THREE.DoubleSide, roughness: 0.35, clearcoat: 0.6 })
    )
    top.position.y = 0.55
    g.add(top)
    const wood = std('#b9794a', { roughness: 0.4, clearcoat: 0.5 })
    const pole = [
      new THREE.Vector3(0, 0.64, 0),
      new THREE.Vector3(0, 0.2, 0),
      new THREE.Vector3(0, -0.24, 0),
      new THREE.Vector3(0.035, -0.34, 0),
      new THREE.Vector3(0.1, -0.35, 0),
      new THREE.Vector3(0.135, -0.27, 0)
    ]
    g.add(mesh(tube(pole, 50, 0.02, 12), wood))
    const tip = mesh(new THREE.SphereGeometry(0.035, 16, 12), std('#ffd04a', { clearcoat: 1 }))
    tip.position.y = 0.65
    g.add(tip)
    g.position.set(1.36, 1.3, 0.3)
    g.rotation.set(0.12, 0, -0.3)
    g.userData.float = 1
    return g
  },
  // 头饰
  crown() {
    const g = new THREE.Group()
    const gold = std('#ffcf4a', {
      roughness: 0.22,
      metalness: 0.65,
      envMapIntensity: 1.1,
      side: THREE.DoubleSide
    })
    const points = 5
    const height = (phi: number): number =>
      0.13 + 0.2 * Math.pow((Math.cos(phi * points) + 1) / 2, 3)
    const band = surf(20, 240, (u, v) => {
      const phi = v * TAU
      return ring(phi, 0.5 + 0.06 * u, u * height(phi))
    })
    g.add(mesh(band, gold))
    const base: THREE.Vector3[] = []
    const top: THREE.Vector3[] = []
    for (let i = 0; i < 240; i++) {
      const phi = (i / 240) * TAU
      base.push(new THREE.Vector3(...ring(phi, 0.505, 0.012)))
      top.push(new THREE.Vector3(...ring(phi, 0.56, height(phi))))
    }
    g.add(mesh(tube(base, 240, 0.032, 10, true), gold))
    g.add(mesh(tube(top, 480, 0.013, 6, true), gold))
    const velvet = std('#c8324a', {
      roughness: 0.9,
      sheen: 1,
      sheenColor: new THREE.Color('#ff9fb0')
    })
    const cap = mesh(new THREE.SphereGeometry(0.49, 40, 20, 0, TAU, 0, Math.PI / 2), velvet)
    cap.scale.y = 0.45
    g.add(cap)
    const pearl = std('#fff8ec', { roughness: 0.2, clearcoat: 1 })
    for (let k = 0; k < points; k++) {
      const phi = (k / points) * TAU
      const p = mesh(new THREE.SphereGeometry(0.036, 18, 14), pearl)
      p.position.set(...ring(phi, 0.56, height(phi) + 0.03))
      g.add(p)
      const between = phi + Math.PI / points
      const gem = mesh(
        new THREE.SphereGeometry(k === 0 ? 0.05 : 0.04, 24, 16),
        std(['#e8304f', '#3b7be8', '#2fb57a', '#3b7be8', '#2fb57a'][k], {
          roughness: 0.05,
          clearcoat: 1,
          clearcoatRoughness: 0.02,
          envMapIntensity: 1.2
        })
      )
      gem.scale.z = 0.55
      const at = k === 0 ? phi : between
      gem.position.set(...ring(at, 0.548, k === 0 ? 0.12 : 0.075))
      gem.rotation.y = at
      g.add(gem)
    }
    g.position.set(0.05, 1.49, 0.02)
    g.rotation.set(-0.1, 0, -0.15)
    return g
  },
  wreath() {
    const g = new THREE.Group()
    const y = 1.45
    const R = radiusAt(y) + 0.035
    const vine: THREE.Vector3[] = []
    for (let i = 0; i < 96; i++) {
      const phi = (i / 96) * TAU
      vine.push(
        new THREE.Vector3(
          ...ring(phi, R + 0.012 * Math.sin(phi * 7), y + 0.015 * Math.sin(phi * 5))
        )
      )
    }
    g.add(mesh(tube(vine, 200, 0.022, 8, true), std('#5a9a45', { roughness: 0.7 })))
    const green = std('#6dbb57', { roughness: 0.5 })
    const leafShape = new THREE.SphereGeometry(0.08, 14, 10)
    for (let i = 0; i < 28; i++) {
      const phi = (i / 28) * TAU + 0.11
      const side = i % 2 ? 1 : -1
      const leaf = mesh(leafShape, green)
      leaf.scale.set(0.42, 1, 0.2)
      const p = new THREE.Vector3(...ring(phi, R + 0.015, y + 0.02))
      leaf.position.copy(p)
      // Lies along the vine, tipped up and out.
      leaf.lookAt(p.clone().add(new THREE.Vector3(Math.sin(phi), 1.4, Math.cos(phi))))
      leaf.rotateZ(Math.PI / 2 + side * 0.5)
      g.add(leaf)
    }
    const kinds: [string, string, number][] = [
      ['#ffb3c7', '#ffd34d', 0.1],
      ['#fffaf2', '#ffc62e', 0.085],
      ['#c9b5ff', '#fff1a8', 0.09]
    ]
    for (let i = 0; i < 9; i++) {
      const phi = (i / 9) * TAU
      const [petal, middle, size] = kinds[i % kinds.length]
      const f = flower(petal, middle, size)
      const p = new THREE.Vector3(...ring(phi, R + 0.035, y + 0.045))
      f.position.copy(p)
      f.lookAt(p.clone().add(new THREE.Vector3(Math.sin(phi), 1.2, Math.cos(phi))))
      g.add(f)
    }
    g.rotation.x = -0.06
    return g
  },
  // 颈饰
  scarf() {
    const g = new THREE.Group()
    const red = new THREE.Color('#e4574f')
    const cream = new THREE.Color('#fff3df')
    const knit = std('#ffffff', {
      vertexColors: true,
      bumpMap: knitBump(),
      bumpScale: 3,
      roughness: 0.95,
      sheen: 1,
      sheenColor: new THREE.Color('#ffe1d6')
    })
    // A band of cloth snug round the body, creased here and there.
    const y0 = 0.64
    const wrap = surf(
      28,
      240,
      (u, v) => {
        const a = u * TAU,
          phi = v * TAU
        const tall = 0.13 * (1 + 0.08 * Math.sin(phi * 5 + 1))
        const y = y0 - 0.03 * Math.cos(phi) + tall * Math.sin(a)
        const crease = 0.018 * Math.sin(phi * 19) * Math.cos(a) ** 2
        return ring(phi, radiusAt(y) + 0.045 + 0.05 * Math.cos(a) + crease, y)
      },
      { ru: 6, rv: 40 }
    )
    // stripes round the wrap, uv.x running 0 to 40
    paint(wrap, (x) => (Math.floor(x / 2.5) % 2 ? cream : red))
    g.add(mesh(wrap, knit))
    const end = (phi0: number, len: number, swing: number): void => {
      const at = (u: number): [Vec3, number] => {
        const y = 0.55 - len * u
        const phi = phi0 + swing * u
        return [ring(phi, radiusAt(Math.max(0.05, y)) + 0.13 + 0.02 * u, y), phi]
      }
      const w = 0.11,
        th = 0.03
      const flat = surf(
        40,
        24,
        (u, v) => {
          const a = v * TAU
          const [[x, y, z], phi] = at(u)
          const across = w * Math.cos(a),
            out = th * Math.sin(a)
          return [
            x + Math.cos(phi) * across + Math.sin(phi) * out,
            y,
            z - Math.sin(phi) * across + Math.cos(phi) * out
          ]
        },
        { ru: 8, rv: 4 }
      )
      paint(flat, (_, y) => (Math.floor((y / 8) * 5) % 2 ? cream : red))
      g.add(mesh(flat, knit))
      const [[x, y, z], phi] = at(1)
      const yarn = std('#e4574f', { roughness: 0.95 })
      for (let k = -2; k <= 2; k++) {
        const sx = x + Math.cos(phi) * k * 0.044,
          sz = z - Math.sin(phi) * k * 0.044
        g.add(
          mesh(
            tube(
              [
                new THREE.Vector3(sx, y + 0.01, sz),
                new THREE.Vector3(sx, y - 0.035, sz + 0.004),
                new THREE.Vector3(sx + 0.004 * k, y - 0.075, sz + 0.01)
              ],
              6,
              0.01,
              6
            ),
            yarn
          )
        )
      }
    }
    end(0.36, 0.42, 0.06)
    end(0.56, 0.34, 0.12)
    // the knot the ends come out of
    const knot = mesh(new THREE.SphereGeometry(0.11, 28, 20), knit)
    paint(knot.geometry, () => red)
    knot.scale.set(1.2, 0.9, 0.7)
    knot.position.set(...ring(0.45, radiusAt(0.6) + 0.1, 0.6))
    knot.rotation.y = 0.45
    g.add(knot)
    return g
  },
  bowtie() {
    const g = new THREE.Group()
    const y = 0.64
    const collar: THREE.Vector3[] = []
    for (let i = 0; i < 100; i++) {
      collar.push(new THREE.Vector3(...ring((i / 100) * TAU, radiusAt(y) + 0.014, y)))
    }
    g.add(mesh(tube(collar, 200, 0.02, 8, true), std('#2f3f73', { roughness: 0.5, sheen: 1 })))
    const silk = std('#d9394f', {
      roughness: 0.35,
      sheen: 1,
      sheenColor: new THREE.Color('#ffc2cc'),
      side: THREE.DoubleSide
    })
    const tie = new THREE.Group()
    for (const s of [-1, 1]) {
      const lobe = surf(30, 40, (u, v) => {
        const a = v * TAU
        const w = 0.055 + 0.11 * u ** 0.8
        const cap = Math.sqrt(Math.max(0, 1 - smooth(0.82, 1, u) ** 2))
        const fold = 1 + 0.08 * Math.cos(a * 2) * Math.sin(u * Math.PI)
        return [
          s * (0.025 + 0.22 * u),
          Math.sin(a) * w * cap * fold,
          Math.cos(a) * (0.035 + 0.025 * u) * cap
        ]
      })
      const m = mesh(lobe, silk)
      m.rotation.z = -0.06 * s
      tie.add(m)
    }
    const knot = mesh(new THREE.SphereGeometry(0.064, 24, 18), silk)
    knot.scale.set(0.85, 1.1, 0.75)
    knot.position.z = 0.015
    tie.add(knot)
    tie.position.set(0, y - 0.005, radiusAt(y) + 0.06)
    g.add(tie)
    return g
  },
  // 身上
  backpack() {
    const g = new THREE.Group()
    const cloth = std('#f2a541', {
      roughness: 0.8,
      sheen: 1,
      sheenColor: new THREE.Color('#ffe2b0')
    })
    const pack = new THREE.Group()
    pack.add(mesh(new RoundedBoxGeometry(0.78, 0.82, 0.36, 6, 0.14), cloth))
    const flap = mesh(
      new RoundedBoxGeometry(0.82, 0.3, 0.4, 5, 0.1),
      std('#e08a2c', { roughness: 0.75, sheen: 1, sheenColor: new THREE.Color('#ffd09a') })
    )
    flap.position.set(0, 0.29, -0.01)
    pack.add(flap)
    const pocket = mesh(
      new RoundedBoxGeometry(0.52, 0.32, 0.12, 4, 0.05),
      std('#ffd98a', { roughness: 0.8, sheen: 1 })
    )
    pocket.position.set(0, -0.15, -0.2)
    pack.add(pocket)
    const buckle = mesh(
      new RoundedBoxGeometry(0.1, 0.08, 0.03, 2, 0.012),
      std('#ffd977', { roughness: 0.25, metalness: 0.6 })
    )
    buckle.position.set(0, 0.17, -0.215)
    pack.add(buckle)
    const star = mesh(starGeometry(0.075, 0.03), starMaterial('#ff8f6b', 0.1))
    star.position.set(0, -0.15, -0.27)
    star.rotation.y = Math.PI
    pack.add(star)
    pack.position.set(0, 0.78, -1.27)
    pack.rotation.x = 0.08
    g.add(pack)
    // Two straps, each a loop round one side: from the top of the pack, down the side and back
    // under to its bottom.
    const strap = std('#e08a2c', { roughness: 0.75, side: THREE.DoubleSide })
    const keys: [phi: number, y: number][] = [
      [2.85, 1.1],
      [2.0, 1.2],
      [1.38, 1.13],
      [1.22, 0.86],
      [1.3, 0.55],
      [1.9, 0.42],
      [2.5, 0.44],
      [2.85, 0.48]
    ]
    for (const s of [-1, 1])
      g.add(
        mesh(
          band(
            keys.map(([phi, y]) => [phi * s, y]),
            0.075
          ),
          strap
        )
      )
    return g
  },
  tutu() {
    const g = new THREE.Group()
    const waist = 0.58
    const layer = (
      color: string,
      hemR: number,
      hemY: number,
      waves: number,
      opacity: number
    ): ((u: number, phi: number) => Vec3) => {
      const at = (u: number, phi: number): Vec3 => {
        const r0 = radiusAt(waist) + 0.04
        const ruffle = Math.sin(phi * waves)
        return ring(
          phi,
          r0 + (hemR - r0) * u ** 0.75 + 0.05 * u * ruffle,
          waist + (hemY - waist) * u + 0.03 * u * Math.cos(phi * waves)
        )
      }
      const sheet = surf(22, 280, (u, v) => at(u, v * TAU))
      const m = new THREE.MeshPhysicalMaterial({
        color,
        transparent: true,
        opacity,
        roughness: 0.6,
        sheen: 0.6,
        sheenColor: new THREE.Color('#ffe3ee'),
        envMapIntensity: 0.4,
        depthWrite: true
      })
      // As with the cape: the far side under the jelly, the near side over it.
      const near = m.clone()
      near.side = THREE.FrontSide
      m.side = THREE.BackSide
      const far = mesh(sheet, m),
        front = mesh(sheet, near)
      far.renderOrder = 0
      front.renderOrder = 2
      g.add(far, front)
      return at
    }
    layer('#ffa6c9', 1.56, 0.36, 17, 0.7)
    const top = layer('#ff86b5', 1.45, 0.43, 14, 0.82)
    const band: THREE.Vector3[] = []
    for (let i = 0; i < 100; i++) {
      band.push(new THREE.Vector3(...ring((i / 100) * TAU, radiusAt(waist) + 0.035, waist)))
    }
    g.add(
      mesh(
        tube(band, 200, 0.04, 10, true),
        std('#ff8fb3', { roughness: 0.3, sheen: 1, sheenColor: new THREE.Color('#ffe0ea') })
      )
    )
    // a sprinkle of sequins on the top layer
    const sequin = std('#ffffff', {
      roughness: 0.1,
      metalness: 0.3,
      emissive: new THREE.Color('#fff1f6'),
      emissiveIntensity: 0.4
    })
    const dot = new THREE.SphereGeometry(0.014, 10, 8)
    for (let i = 0; i < 36; i++) {
      const s = mesh(dot, sequin)
      const [x, y, z] = top(0.3 + 0.6 * ((i * 0.618) % 1), (i / 36) * TAU + 0.3 * Math.sin(i))
      s.position.set(x, y + 0.012, z)
      g.add(s)
    }
    return g
  },
  // 小配饰
  heartglasses() {
    const frame = std('#ff5d8f', { roughness: 0.25, clearcoat: 1 })
    const heart = (k: number): THREE.Shape => {
      const h = new THREE.Shape()
      h.moveTo(0, -0.17 * k)
      h.bezierCurveTo(-0.3 * k, 0.02 * k, -0.17 * k, 0.24 * k, 0, 0.1 * k)
      h.bezierCurveTo(0.17 * k, 0.24 * k, 0.3 * k, 0.02 * k, 0, -0.17 * k)
      return h
    }
    return spectacles(frame, () => {
      const l = new THREE.Group()
      const outline = heart(1.08)
      outline.holes.push(heart(0.82))
      const rim = new THREE.ExtrudeGeometry(outline, {
        depth: 0.03,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 3,
        curveSegments: 24
      })
      rim.translate(0, 0, -0.015)
      l.add(mesh(rim, frame))
      const lens = mesh(new THREE.ShapeGeometry(heart(0.84), 24), lensMaterial('#8a2a5c', 0.55))
      lens.renderOrder = 3
      l.add(lens, glare())
      return l
    })
  },
  flowerclip() {
    const g = new THREE.Group()
    const green = std('#6dbb57', { roughness: 0.5 })
    for (const s of [-1, 1]) {
      const leaf = mesh(new THREE.SphereGeometry(0.095, 16, 12), green)
      leaf.scale.set(0.45, 1, 0.22)
      leaf.position.set(0.13 * s, -0.12, -0.03)
      leaf.rotation.z = 0.85 * s
      g.add(leaf)
    }
    g.add(flower('#ff9fbf', '#ffd34d', 0.11))
    const small = flower('#fffaf2', '#ffc62e', 0.065)
    small.position.set(0.19, 0.12, -0.015)
    g.add(small)
    return g
  },
  balloon() {
    const g = new THREE.Group()
    const shape = new THREE.SphereGeometry(0.27, 48, 32)
    const p = shape.attributes.position
    for (let i = 0; i < p.count; i++) {
      // a little narrower at the bottom
      const k = 1 - 0.16 * smooth(0, -0.27, p.getY(i))
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.12, p.getZ(i) * k)
    }
    shape.computeVertexNormals()
    const rubber = std('#ff4f64', {
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.9
    })
    const ball = mesh(shape, rubber)
    const center = new THREE.Vector3(0.35, 1.15, -0.15)
    ball.position.copy(center)
    g.add(ball)
    const knot = mesh(new THREE.ConeGeometry(0.035, 0.05, 16), rubber)
    knot.position.set(center.x, center.y - 0.3 - 0.015, center.z)
    g.add(knot)
    const string = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.12, 0.3, -0.02),
      new THREE.Vector3(0.2, 0.58, -0.08),
      new THREE.Vector3(0.31, 0.8, -0.13),
      new THREE.Vector3(center.x, center.y - 0.34, center.z)
    ]
    g.add(mesh(tube(string, 60, 0.006, 6), std('#fffaf0', { roughness: 0.6 })))
    // Held at the side; it sways from there.
    g.position.set(1.05, 0.7, 0.4)
    g.userData.float = 1
    return g
  },
  wand() {
    const g = new THREE.Group()
    const all = new THREE.Group()
    all.scale.setScalar(1.25)
    all.add(
      mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 0.7, 16),
        std('#fff4fb', { roughness: 0.3, clearcoat: 1 })
      )
    )
    const helix: THREE.Vector3[] = []
    for (let i = 0; i <= 80; i++) {
      const t = i / 80,
        a = t * TAU * 4
      helix.push(new THREE.Vector3(Math.cos(a) * 0.025, -0.35 + 0.7 * t, Math.sin(a) * 0.025))
    }
    all.add(mesh(tube(helix, 240, 0.009, 6), std('#b89cff', { roughness: 0.3 })))
    const end = mesh(new THREE.SphereGeometry(0.035, 16, 12), std('#ffd04a', { clearcoat: 1 }))
    end.position.y = -0.36
    all.add(end)
    const star = mesh(starGeometry(0.17, 0.07), starMaterial('#ffd447', 0.45))
    star.position.y = 0.5
    all.add(star)
    const ribbon = std('#ff8fb8', { roughness: 0.4, sheen: 1 })
    const knot = mesh(new THREE.SphereGeometry(0.03, 16, 12), ribbon)
    knot.position.set(0, 0.35, 0.02)
    all.add(knot)
    for (const s of [-1, 1]) {
      const tail = [
        new THREE.Vector3(0, 0.35, 0.02),
        new THREE.Vector3(0.06 * s, 0.28, 0.05),
        new THREE.Vector3(0.1 * s, 0.18, 0.03),
        new THREE.Vector3(0.08 * s, 0.08, 0.05)
      ]
      all.add(mesh(tube(tail, 24, 0.012, 8), ribbon))
    }
    for (const [x, y, r] of [
      [-0.2, 0.62, 0.045],
      [0.22, 0.4, 0.035],
      [0.17, 0.74, 0.03]
    ]) {
      const twinkle = mesh(starGeometry(r, r * 0.5), starMaterial('#fff3b0', 0.5))
      twinkle.position.set(x, y, 0.02)
      all.add(twinkle)
    }
    const gl = glow('#fff0a0', 1, 0.4)
    gl.position.y = 0.62
    gl.userData.twinkle = 3
    g.add(all, gl)
    g.position.set(1.34, 0.85, 0.42)
    g.rotation.set(0.1, 0, -0.35)
    g.userData.float = 1
    return g
  }
}

// ---------- parts shared by several things ----------

/** A flower facing +z: petals round a middle. */
function flower(petal: string, middle: string, size: number, petals = 5): THREE.Group {
  const g = new THREE.Group()
  const soft = std(petal, { roughness: 0.6, sheen: 1, sheenColor: new THREE.Color('#ffffff') })
  const shape = new THREE.SphereGeometry(size, 20, 14)
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU + Math.PI / 2
    const p = mesh(shape, soft)
    p.scale.set(1, 0.72, 0.34)
    p.position.set(Math.cos(a) * size * 1.13, Math.sin(a) * size * 1.13, 0)
    p.rotation.z = a
    g.add(p)
  }
  const eye = mesh(new THREE.SphereGeometry(size * 0.66, 18, 14), std(middle, { roughness: 0.7 }))
  eye.scale.z = 0.6
  eye.position.z = size * 0.4
  g.add(eye)
  return g
}

const lensMaterial = (color: string, opacity: number): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({
    color,
    transparent: true,
    opacity,
    roughness: 0.04,
    envMapIntensity: 0.8,
    depthWrite: false
  })

/** The streak of light on a lens. */
function glare(): THREE.Mesh {
  const m = mesh(
    new THREE.PlaneGeometry(0.045, 0.17),
    new THREE.MeshBasicMaterial({
      color: '#fff',
      transparent: true,
      opacity: 0.5,
      depthWrite: false
    })
  )
  m.position.set(-0.09, 0.07, 0.006)
  m.rotation.z = -0.65
  m.renderOrder = 3
  return m
}

/** Glasses: two lenses over the eyes, with arms round the sides and a bridge. */
function spectacles(frame: THREE.Material, lens: () => THREE.Object3D): THREE.Group {
  const g = new THREE.Group()
  const y = 0.985,
    th = 0.35
  const ends: THREE.Vector3[] = []
  for (const s of [-1, 1]) {
    const l = lens()
    l.position.set(Math.sin(th) * 0.99 * s * 0.96, y, 1.075)
    l.rotation.set(-0.16, 0.2 * s, 0)
    g.add(l)
    const arm: THREE.Vector3[] = []
    for (let i = 0; i <= 8; i++) {
      const th2 = 0.53 + i * 0.16,
        yy = y + 0.035 + 0.02 * Math.sin(i / 3)
      arm.push(new THREE.Vector3(...ring(th2 * s, radiusAt(yy) + (i ? 0.028 : 0.07), yy)))
    }
    g.add(mesh(tube(arm, 30, 0.017, 10), frame))
    ends.push(new THREE.Vector3(0.135 * s, y + 0.03, 1.12))
  }
  g.add(mesh(tube([ends[0], new THREE.Vector3(0, y + 0.065, 1.155), ends[1]], 20, 0.02, 10), frame))
  return g
}

/**
 * A flat band lying on the body along a path of [phi, y] points: a strap. It is `width` wide
 * and stands a little off the surface.
 */
function band(path: [phi: number, y: number][], width: number): THREE.BufferGeometry {
  const steps = 12
  const along: [number, number][] = []
  path.slice(1).forEach(([phi2, y2], i) => {
    const [phi, y] = path[i]
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      along.push([phi + (phi2 - phi) * t, y + (y2 - y) * t])
    }
  })
  along.push(path[path.length - 1])
  const centre = new THREE.CatmullRomCurve3(
    along.map(([phi, y]) => new THREE.Vector3(...ring(phi, radiusAt(y) + 0.03, y)))
  )
  const n = 200
  return surf(
    n,
    10,
    (u, v) => {
      const p = centre.getPointAt(u)
      const t = centre.getTangentAt(u)
      const y = p.y
      const slope = (radiusAt(y + 0.02) - radiusAt(y - 0.02)) / 0.04
      const phi = Math.atan2(p.x, p.z)
      const normal = new THREE.Vector3(Math.sin(phi), -slope, Math.cos(phi)).normalize()
      const across = new THREE.Vector3().crossVectors(t, normal).normalize()
      const a = v * TAU
      return p
        .clone()
        .addScaledVector(across, (Math.cos(a) * width) / 2)
        .addScaledVector(normal, Math.sin(a) * 0.012)
        .toArray() as Vec3
    },
    { closed: true }
  )
}

/** Colours a surface by its uv, which surf() runs 0 to rv across and 0 to ru along. */
function paint(geometry: THREE.BufferGeometry, color: (x: number, y: number) => THREE.Color): void {
  const uv = geometry.attributes.uv
  const col = new Float32Array(uv.count * 3)
  for (let i = 0; i < uv.count; i++) color(uv.getX(i), uv.getY(i)).toArray(col, i * 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3))
}
