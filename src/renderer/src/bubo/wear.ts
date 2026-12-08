import * as THREE from 'three'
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
    const g = new THREE.Group()
    const frame = std('#7a4a2a', { roughness: 0.22, clearcoat: 1 })
    const y = 0.985,
      th = 0.35
    const ends: THREE.Vector3[] = []
    for (const s of [-1, 1]) {
      const l = new THREE.Group()
      l.add(mesh(new THREE.TorusGeometry(0.2, 0.024, 16, 60), frame))
      const lens = mesh(
        new THREE.CircleGeometry(0.195, 48),
        new THREE.MeshPhysicalMaterial({
          color: '#dff3ff',
          transparent: true,
          opacity: 0.1,
          roughness: 0.04,
          envMapIntensity: 0.8,
          depthWrite: false
        })
      )
      lens.renderOrder = 3
      l.add(lens)
      const glare = mesh(
        new THREE.PlaneGeometry(0.045, 0.17),
        new THREE.MeshBasicMaterial({
          color: '#fff',
          transparent: true,
          opacity: 0.5,
          depthWrite: false
        })
      )
      glare.position.set(-0.09, 0.07, 0.006)
      glare.rotation.z = -0.65
      glare.renderOrder = 3
      l.add(glare)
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
    g.add(
      mesh(tube([ends[0], new THREE.Vector3(0, y + 0.065, 1.155), ends[1]], 20, 0.02, 10), frame)
    )
    return g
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
  }
}
