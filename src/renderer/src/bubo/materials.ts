import * as THREE from 'three'
import type { PetTone } from '../../../shared/types'
import { TAU } from './shapes'

// What Bubo and its things are made of: the jelly, fluff, and textures drawn on a canvas.

interface ToneColors {
  light: string
  mid: string
  deep: string
  glow: string
  blush: string
}

export const TONES: Record<PetTone, ToneColors> = {
  milk: { light: '#fffdf6', mid: '#fbe8cb', deep: '#dfae78', glow: '#ffe3ac', blush: '#ff9d8a' },
  sky: { light: '#f2fbff', mid: '#aedcf8', deep: '#4f9bd8', glow: '#c6f3ff', blush: '#ff9fb0' },
  peach: { light: '#fff4ee', mid: '#ffc6b3', deep: '#e77c66', glow: '#ffdcba', blush: '#ff7f7a' }
}

// ---------- textures, drawn ----------
const cache = new Map<string, unknown>()
/** Made on first use, then shared by every pet drawn. */
export function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key) as T
}
/** Whether something is shared, and so outlives the pet that uses it. */
export const isShared = (x: unknown): boolean => [...cache.values()].includes(x)

function draw(
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  { repeat, srgb = true }: { repeat?: [number, number]; srgb?: boolean } = {}
): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}
let seed = 7
/** Random, but the same every time, so a texture always comes out alike. */
export const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

export const knitBump = (): THREE.CanvasTexture =>
  once('knit', () =>
    draw(
      64,
      64,
      (g) => {
        g.fillStyle = '#222'
        g.fillRect(0, 0, 64, 64)
        g.lineCap = 'round'
        for (const oy of [-64, 0, 64])
          for (const [x1, x2] of [
            [6, 30],
            [58, 34]
          ]) {
            const gr = g.createLinearGradient(x1, oy, x2, oy + 50)
            gr.addColorStop(0, '#aaa')
            gr.addColorStop(1, '#fff')
            g.strokeStyle = gr
            g.lineWidth = 21
            g.beginPath()
            g.moveTo(x1 + (x2 > x1 ? 5 : -5), oy + 8)
            g.quadraticCurveTo((x1 + x2) / 2, oy + 24, x2 + (x2 > x1 ? -6 : 6), oy + 52)
            g.stroke()
          }
      },
      { repeat: [1, -1], srgb: false }
    )
  )
export const strawMap = (): THREE.CanvasTexture =>
  once('straw', () =>
    draw(
      128,
      128,
      (g) => {
        g.fillStyle = '#d9ad63'
        g.fillRect(0, 0, 128, 128)
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 8; j++) {
            const up = (i + j) % 2
            g.fillStyle = up ? '#f3d695' : '#e6c078'
            g.beginPath()
            g.roundRect(
              i * 16 + (up ? 0.5 : 3),
              j * 16 + (up ? 3 : 0.5),
              up ? 15 : 10,
              up ? 10 : 15,
              4
            )
            g.fill()
          }
      },
      { repeat: [1, 1] }
    )
  )
export const nebulaMap = (): THREE.CanvasTexture =>
  once('nebula', () =>
    draw(1024, 512, (g, w, h) => {
      const base = g.createLinearGradient(0, 0, 0, h)
      base.addColorStop(0, '#2c2c8c')
      base.addColorStop(0.5, '#5d4cc4')
      base.addColorStop(1, '#b07ae0')
      g.fillStyle = base
      g.fillRect(0, 0, w, h)
      const cols = ['#ff9fd6', '#8fd6ff', '#b79bff', '#5a53cf', '#ffc7e6', '#4a8be8']
      for (let i = 0; i < 46; i++) {
        const x = rnd() * w,
          y = rnd() * h,
          r = 50 + rnd() * 130
        const gr = g.createRadialGradient(x, y, 0, x, y, r)
        const c = cols[i % cols.length]
        gr.addColorStop(0, c + '4d')
        gr.addColorStop(1, c + '00')
        g.fillStyle = gr
        g.fillRect(x - r, y - r, r * 2, r * 2)
      }
      for (let i = 0; i < 330; i++) {
        const r = rnd() ** 3 * 3.4 + 0.7
        g.fillStyle = `rgba(255,${240 + rnd() * 15},${215 + rnd() * 40},${0.55 + rnd() * 0.45})`
        g.beginPath()
        g.arc(rnd() * w, rnd() * h, r, 0, TAU)
        g.fill()
      }
    })
  )
export const lemonMap = (): THREE.CanvasTexture =>
  once('lemon', () =>
    draw(256, 256, (g) => {
      const disc = (r: number, c: string): void => {
        g.fillStyle = c
        g.beginPath()
        g.arc(128, 128, r, 0, TAU)
        g.fill()
      }
      disc(128, '#f7c92b')
      disc(112, '#fffbe2')
      for (let i = 0; i < 8; i++) {
        g.save()
        g.translate(128, 128)
        g.rotate((i / 8) * TAU)
        const gr = g.createRadialGradient(0, 0, 10, 0, 0, 100)
        gr.addColorStop(0, '#fff0a0')
        gr.addColorStop(1, '#ffd84a')
        g.fillStyle = gr
        g.beginPath()
        g.moveTo(0, -14)
        g.quadraticCurveTo(42, -70, 33, -88)
        g.quadraticCurveTo(0, -106, -33, -88)
        g.quadraticCurveTo(-42, -70, 0, -14)
        g.fill()
        g.restore()
      }
    })
  )
export const glowMap = (): THREE.CanvasTexture =>
  once('glow', () =>
    draw(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
      gr.addColorStop(0, 'rgba(255,255,255,1)')
      gr.addColorStop(0.35, 'rgba(255,255,255,.45)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, 128, 128)
    })
  )

// ---------- shaders ----------
export function bodyMaterial(tone: PetTone): THREE.ShaderMaterial {
  const c = TONES[tone]
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uLight: { value: new THREE.Color(c.light) },
      uMid: { value: new THREE.Color(c.mid) },
      uDeep: { value: new THREE.Color(c.deep) },
      uGlow: { value: new THREE.Color(c.glow) },
      uTime: { value: 0 },
      uWobble: { value: 0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uWobble;
      varying vec3 vN, vP; varying float vY;
      void main(){
        vec3 p = position;
        float w = uWobble * .035 * smoothstep(0., .5, p.y);
        p += normal * w * sin(p.y*5. + uTime*13.) ;
        vec4 mv = modelViewMatrix * vec4(p,1.);
        vP = mv.xyz; vN = normalMatrix * normal; vY = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight, uMid, uDeep, uGlow;
      varying vec3 vN, vP; varying float vY;
      float box(vec2 p, vec2 b, float r, float s){
        vec2 q = abs(p)-b+r; float d = length(max(q,0.))+min(max(q.x,q.y),0.)-r;
        return 1.-smoothstep(-s, s, d);
      }
      void main(){
        vec3 N = normalize(vN), V = normalize(-vP);
        vec3 L = normalize(vec3(-.55,.85,.65));
        vec3 Lw = normalize(vec3(-.62,1.35,.45));
        float nv = clamp(dot(N,V),0.,1.);
        float wrap = dot(N,L)*.5+.5;
        // light scatters through the jelly: no hard shade side
        vec3 col = mix(uDeep, uMid, smoothstep(.0,.7,wrap));
        col = mix(col, uLight, smoothstep(.6,1.,wrap)*.8);
        // and gathers on the far side, low down, where it leaves again
        float exitGlow = pow(clamp(dot(N, normalize(vec3(.55,-.45,.55))),0.,1.), 2.2);
        col = mix(col, uGlow*1.06, exitGlow*.62);
        float fres = pow(1.-nv, 2.6);
        // a thin saturated edge, then a bright rim
        float edge = smoothstep(.0,.5,1.-nv)*(1.-smoothstep(.62,.95,1.-nv));
        col = mix(col, uDeep, edge*.3);
        col = mix(col, vec3(1.), fres*.62);
        col *= mix(.86, 1., smoothstep(-.05,.3,vY));
        // window light on the wet skin
        vec3 hl = normalize(Lw+V);
        float s = pow(clamp(dot(N,hl),0.,1.), 190.);
        vec3 t1 = normalize(cross(hl, vec3(.25,1.,0.))), t2 = cross(t1,hl);
        vec2 w = vec2(dot(N,t1), dot(N,t2));
        float win = box(w-vec2(.0,.0), vec2(.15,.082), .07, .03) * step(0., dot(N,hl));
        float dot2 = 1.-smoothstep(.025,.05,length(w-vec2(.235,-.03)));
        float low = pow(clamp(dot(N, normalize(normalize(vec3(.8,-.25,.35))+V)),0.,1.), 34.);
        col += vec3(1.)*(win*.62 + s*.25 + dot2*.5*step(0.,dot(N,hl)) + low*.28);
        float a = mix(.83,.96, fres) + win*.2;
        a = mix(a, .93, smoothstep(.7,.0,vY)*.5);
        gl_FragColor = vec4(col, clamp(a,0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

/** Fluff: the same surface drawn many times, each a little further out with fewer strands. */
export function fur(
  geometry: THREE.BufferGeometry,
  color: string,
  tip: string,
  {
    len,
    shells = 24,
    density,
    droop = 0.35
  }: { len: number; shells?: number; density: [number, number]; droop?: number }
): THREE.InstancedMesh {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uC: { value: new THREE.Color(color) },
      uT: { value: new THREE.Color(tip) },
      uLen: { value: len },
      uD: { value: new THREE.Vector2(...density) },
      uN: { value: shells },
      uDroop: { value: droop }
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uLen, uN, uDroop; varying vec2 vUv; varying float vK; varying vec3 vN, vP;
      void main(){
        vK = float(gl_InstanceID)/(uN-1.);
        vec3 n = normalize(normal);
        vec3 p = position + (n + vec3(0.,-uDroop,0.)*vK) * uLen * vK;
        vUv = uv; vN = normalMatrix*n; vec4 mv = modelViewMatrix*vec4(p,1.); vP = mv.xyz;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uC, uT; uniform vec2 uD; varying vec2 vUv; varying float vK; varying vec3 vN, vP;
      float h(vec2 p){ return fract(sin(dot(mod(p,uD), vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec2 u = vUv*uD; u += vec2(sin(u.y*1.7), cos(u.x*1.3))*.35*vK;
        vec2 id = floor(u), f = fract(u)-.5;
        float H = h(id); f -= (vec2(h(id+9.), h(id+21.))-.5)*.4;
        if (vK > .02 && length(f) > .62*(1.-vK*.75) ) discard;
        if (vK > .35 + H*.65) discard;
        vec3 N = normalize(vN), L = normalize(vec3(-.55,.85,.65));
        float d = dot(N,L)*.5+.5;
        float rim = pow(1.-abs(dot(N,normalize(-vP))),2.);
        vec3 c = mix(uC*.8, uT, smoothstep(0.,.8,vK));
        c *= mix(.72,1.08,d) ; c += rim*.14*vK;
        gl_FragColor = vec4(c*(.93+.12*H),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh = new THREE.InstancedMesh(geometry, m, shells)
  const I = new THREE.Matrix4()
  for (let i = 0; i < shells; i++) mesh.setMatrixAt(i, I)
  mesh.frustumCulled = false
  return mesh
}

export const std = (
  color: string,
  o: THREE.MeshPhysicalMaterialParameters = {}
): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, envMapIntensity: 0.55, ...o })
export const starMaterial = (c = '#ffc233', e = 0.3): THREE.MeshPhysicalMaterial =>
  std(c, {
    emissive: new THREE.Color('#ff9a10'),
    emissiveIntensity: e,
    roughness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.15
  })
export function glow(color: string, size: number, opacity: number): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowMap(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
  s.scale.setScalar(size)
  s.renderOrder = 4
  return s
}
