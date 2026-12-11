/**
 * three.js 场景：皂膜气泡、星尘星云、标签、相机、拾取、键盘焦点、开场、巡游。
 * 不 import game.ts / vue，也不碰 localStorage —— 状态机与界面都在外壳里。
 * 主题只有一处真相：theme.ts 读到的 CSS 变量。
 */

import * as THREE from 'three'
import { CATEGORIES, HELLO, type BubbleNode } from './data.ts'
import { readTheme, type SceneTheme } from './theme.ts'

export type LevelName = 'L0' | 'L1' | 'L2'
export type OpenVia = 'mouse' | 'key' | 'auto'

export type SceneEvent =
  | { type: 'open'; node: BubbleNode; via: OpenVia }
  | { type: 'collapse'; level: 'L1' | 'L0' }
  | { type: 'focus'; node: BubbleNode | null; index: number; total: number }
  | { type: 'hover'; node: BubbleNode | null }
  | { type: 'blank' }
  | { type: 'escape' }
  | { type: 'level'; level: LevelName }
  | { type: 'intro-done' }
  | { type: 'tour'; on: boolean }

export interface SceneStats {
  stars: number
  nebula: number
  bubbles: number
  lowEnd: boolean
}

export interface BubbleScene {
  start(): void
  stop(): void
  resume(): void
  destroy(): void
  reset(): void
  /** 收回一层 */
  collapse(): void
  /** 直接回到 L0 */
  toRoot(): void
  addEgg(node: BubbleNode): void
  hideEgg(): void
  /** 深链：['skill'] / ['skill','rag']，非法返回 false */
  openPath(path: string[], via?: OpenVia): boolean
  openCore(via: OpenVia): void
  skipIntro(): void
  setTheme(theme: SceneTheme): void
  /** 字体加载完之后重绘所有标签 */
  refreshLabels(): void
  intro(): void
  startTour(): void
  stopTour(): void
  debugStats(): SceneStats
  on(cb: (e: SceneEvent) => void): void
}

const SIZE_R: Record<NonNullable<BubbleNode['size']>, number> = { lg: 1.15, md: 0.86, sm: 0.56 }
const HOME = { azimuth: 0.42, polar: 1.3 }
const GOAL_RADIUS: Record<LevelName, number> = { L0: 6.2, L1: 7.2, L2: 7.6 }
const MIN_RADIUS = 3.2
const MAX_RADIUS = 26
const SPAWN_MS = 260
const DIE_MS = 600
const L1_SPREAD = 2.6
const L2_SPREAD = 1.85
const TOUR_STEP_MS = 2800
const LABEL_FONT_FAMILY = '"LXGW WenKai", system-ui, -apple-system, "Segoe UI", "Noto Sans SC", sans-serif'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3)

/** 等距黄金角分布，保证同一层的子气泡不重叠 */
function fibonacciSphere(n: number, radius: number): THREE.Vector3[] {
  // n=1 时往上错开半个半径：单叶子分类把中心留给彩蛋气泡
  if (n <= 1) return [new THREE.Vector3(0, radius * 0.55, 0)]
  const golden = Math.PI * (3 - Math.sqrt(5))
  const out: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = golden * i
    out.push(
      new THREE.Vector3(Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius)
    )
  }
  return out
}

function wrapText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text]
  const lines: string[] = []
  let rest = text
  while (rest.length > maxChars && lines.length < 2) {
    const chunk = rest.slice(0, maxChars + 1)
    const space = chunk.lastIndexOf(' ')
    // 有空格且不在开头就在空格处断，避免把 "Agent" / "RAG" 拆开
    const cut = space > 2 ? space : maxChars
    lines.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) lines.push(rest)
  return lines
}

/** 共享的径向渐变纹理：气泡光晕与星云都用它 */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,0.42)')
  grad.addColorStop(0.7, 'rgba(255,255,255,0.10)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

interface Live {
  node: BubbleNode
  mesh: THREE.Mesh
  material: THREE.ShaderMaterial
  glow: THREE.Sprite
  label: THREE.Sprite
  labelAspect: number
  base: THREE.Vector3
  radius: number
  phase: number
  /** 0–1，生长与消失都走这个值 */
  scale: number
  hover: number
  state: 'spawning' | 'alive' | 'dying'
  bornAt: number
  dieAt: number
  dieFrom: number
}

interface LevelFrame {
  name: LevelName
  nodes: BubbleNode[]
  origin: THREE.Vector3
  spread: number
  parent: BubbleNode | null
}

interface Burst {
  points: THREE.Points
  geo: THREE.BufferGeometry
  material: THREE.PointsMaterial
  vel: Float32Array
  bornAt: number
  life: number
}

/**
 * 皂膜：菲涅耳外环 + 漂移薄膜色散 + 镜面高光 + 内缘色散。
 * 为什么不用 transmission：每颗气泡要多一次 render target，十几颗移动端直接掉到个位数帧。
 * 这里无灯光、无贴图、无后处理，全部解析式。
 */
const VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocal;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - world.xyz);
  vLocal = position;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uHover;
uniform vec3 uTone;
uniform vec3 uRim;
uniform vec3 uFill;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocal;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.4);

  // 漂移薄膜：色相沿球面与时间缓慢流动
  float phase = 0.5 + 0.5 * sin(uTime * 0.35 + vLocal.y * 2.6 + vLocal.x * 1.4);
  vec3 film = mix(uTone, uRim, phase);
  film = mix(film, uFill, 0.4 * smoothstep(0.4, 1.0, phase));
  vec3 col = mix(uTone * 0.32, film, smoothstep(0.35, 1.0, fres));

  // 镜面高光：让球面读得出体积
  vec3 L = normalize(vec3(-0.45, 0.72, 0.6));
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 42.0);
  col += spec * 0.85;

  // 内缘色散
  col = mix(col, uFill, smoothstep(0.65, 0.98, fres) * 0.35);

  float alpha = clamp(0.18 + fres * 0.85 + spec * 0.5, 0.0, 1.0) * (1.0 + 0.6 * uHover);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0) * uOpacity);
}
`

export function createScene(canvas: HTMLCanvasElement): BubbleScene {
  const listeners: ((e: SceneEvent) => void)[] = []
  let quiet = 0
  const emit = (e: SceneEvent) => {
    if (quiet && (e.type === 'collapse' || e.type === 'level' || e.type === 'focus')) return
    for (const cb of listeners) cb(e)
  }

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reduced = motionQuery.matches
  let wanted = false
  let pageVisible = true

  const deviceMemory = (navigator as { deviceMemory?: number }).deviceMemory
  const lowEnd =
    (deviceMemory ?? 8) <= 4 ||
    (navigator.hardwareConcurrency ?? 8) <= 4 ||
    window.matchMedia('(max-width: 720px)').matches

  let theme: SceneTheme = readTheme()
  const dprCap = () => (lowEnd ? 1.5 : 2)
  const labelDpr = () => (lowEnd ? 1.5 : 2)

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap()))

  const world = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 160)

  // 共享几何：L0/L1 用高分球，L2 用低分球
  const geoHi = new THREE.SphereGeometry(1, 40, 28)
  const geoLo = new THREE.SphereGeometry(1, 24, 18)
  const ringGeo = new THREE.RingGeometry(0.94, 1, 72)
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(theme.rim),
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.visible = false
  ring.renderOrder = 4
  world.add(ring)

  const glowTexture = makeGlowTexture()

  // ---------- 背景：星尘 + 星云 ----------
  const starCount = lowEnd ? 280 : 700
  const starGeo = new THREE.BufferGeometry()
  {
    const positions = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 24
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi)
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  }
  const starMat = new THREE.PointsMaterial({
    color: new THREE.Color(theme.star),
    size: lowEnd ? 0.07 : 0.06,
    sizeAttenuation: true,
    transparent: true,
    opacity: theme.light ? 0.5 : 0.6,
    depthWrite: false,
    blending: theme.light ? THREE.NormalBlending : THREE.AdditiveBlending,
  })
  const stars = new THREE.Points(starGeo, starMat)
  world.add(stars)

  const nebulaSprites: THREE.Sprite[] = []
  if (!lowEnd) {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({
        map: glowTexture,
        color: new THREE.Color(theme.nebula),
        transparent: true,
        opacity: theme.light ? 0.05 : 0.16,
        depthWrite: false,
        depthTest: false,
        blending: theme.light ? THREE.NormalBlending : THREE.AdditiveBlending,
      })
      const sprite = new THREE.Sprite(mat)
      const angle = (i / 3) * Math.PI * 2 + 0.4
      const radius = 12 + i * 3
      sprite.position.set(Math.cos(angle) * radius, Math.sin(angle * 1.7) * 6, Math.sin(angle) * radius)
      sprite.scale.setScalar(26 + i * 6)
      sprite.renderOrder = -2
      world.add(sprite)
      nebulaSprites.push(sprite)
    }
  }

  const camState = { ...HOME, radius: GOAL_RADIUS.L0 }
  const cam = { ...camState }
  const camGoal = { ...camState }
  const lookAt = new THREE.Vector3()
  const lookGoal = new THREE.Vector3()

  const lives: Live[] = []
  let current: Live[] = []
  const meshToLive = new Map<THREE.Object3D, Live>()

  const levels: LevelFrame[] = []
  let level: LevelName = 'L0'
  const levelOrigin = new THREE.Vector3()
  let eggNode: BubbleNode | null = null

  let focusIndex = -1
  let hovered: Live | null = null

  const bursts: Burst[] = []
  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()
  const plane = new THREE.Plane()
  const camDir = new THREE.Vector3()
  const pointerWorld = new THREE.Vector3()
  let pointerActive = false
  let pointerNdcX = 0
  let pointerNdcY = 0
  const tmpA = new THREE.Vector3()
  const tmpB = new THREE.Vector3()

  // ---------- 标签（canvas 胶囊贴图） ----------

  function paintLabel(text: string, sub: string | undefined, tone: string) {
    const dpr = labelDpr()
    const mainSize = 64
    const subSize = 34
    const padX = 34
    const padY = 22
    const maxChars = 7
    const lines = wrapText(text, maxChars)

    const measure = document.createElement('canvas').getContext('2d')!
    const mainFont = `600 ${mainSize}px ${LABEL_FONT_FAMILY}`
    const subFont = `500 ${subSize}px ${LABEL_FONT_FAMILY}`
    measure.font = mainFont
    const mainWidth = Math.max(...lines.map((l) => measure.measureText(l).width))
    measure.font = subFont
    const subWidth = sub ? measure.measureText(sub).width : 0

    const lineHeight = mainSize * 1.18
    const width = Math.ceil(Math.max(mainWidth, subWidth) + padX * 2)
    const height = Math.ceil(
      lines.length * lineHeight + (sub ? subSize * 1.5 : 0) + padY * 2
    )

    const surface = document.createElement('canvas')
    surface.width = Math.ceil(width * dpr)
    surface.height = Math.ceil(height * dpr)
    const ctx = surface.getContext('2d')!
    ctx.scale(dpr, dpr)

    // 胶囊底
    const r = height * 0.42
    ctx.beginPath()
    ctx.moveTo(r, 0)
    ctx.lineTo(width - r, 0)
    ctx.quadraticCurveTo(width, 0, width, r)
    ctx.lineTo(width, height - r)
    ctx.quadraticCurveTo(width, height, width - r, height)
    ctx.lineTo(r, height)
    ctx.quadraticCurveTo(0, height, 0, height - r)
    ctx.lineTo(0, r)
    ctx.quadraticCurveTo(0, 0, r, 0)
    ctx.closePath()
    ctx.fillStyle = theme.labelBg
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = theme.labelBorder
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = theme.labelFg
    ctx.font = mainFont
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], width / 2, padY + lineHeight * (i + 0.5))
    }
    if (sub) {
      ctx.font = subFont
      ctx.fillStyle = tone
      ctx.fillText(sub, width / 2, padY + lines.length * lineHeight + subSize * 0.72)
    }

    const texture = new THREE.CanvasTexture(surface)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return { texture, aspect: width / height }
  }

  function applyLabel(live: Live) {
    const surface = paintLabel(
      live.node.label,
      live.node.eyebrow,
      theme.tones[live.node.tone ?? 'basic']
    )
    const mat = live.label.material as THREE.SpriteMaterial
    mat.map?.dispose()
    mat.map = surface.texture
    mat.needsUpdate = true
    live.labelAspect = surface.aspect
  }

  // ---------- 气泡 ----------

  function makeBubbleMaterial(toneKey: NonNullable<BubbleNode['tone']>) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uHover: { value: 0 },
        uTone: { value: new THREE.Color(theme.tones[toneKey]) },
        uRim: { value: new THREE.Color(theme.rim) },
        uFill: { value: new THREE.Color(theme.fill) },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: theme.light ? THREE.NormalBlending : THREE.AdditiveBlending,
    })
  }

  function makeLive(node: BubbleNode, base: THREE.Vector3, delay: number): Live {
    const radius = SIZE_R[node.size ?? 'md']
    const material = makeBubbleMaterial(node.tone ?? 'basic')
    const mesh = new THREE.Mesh(node.size === 'sm' ? geoLo : geoHi, material)
    mesh.position.copy(base)
    mesh.scale.setScalar(0.0001)
    mesh.renderOrder = 1

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: new THREE.Color(theme.tones[node.tone ?? 'basic']),
        transparent: true,
        opacity: theme.light ? 0.07 : 0.14,
        depthWrite: false,
        depthTest: false,
        blending: theme.light ? THREE.NormalBlending : THREE.AdditiveBlending,
      })
    )
    glow.renderOrder = 0
    glow.position.copy(base)

    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false })
    )
    label.renderOrder = 3
    label.position.copy(base)

    const live: Live = {
      node,
      mesh,
      material,
      glow,
      label,
      labelAspect: 1,
      base: base.clone(),
      radius,
      phase: Math.random() * Math.PI * 2,
      scale: 0,
      hover: 0,
      state: 'spawning',
      bornAt: performance.now() + delay,
      dieAt: 0,
      dieFrom: 0,
    }
    applyLabel(live)
    return live
  }

  function spreadScale() {
    return clamp(camera.aspect / 1.1, 0.55, 1)
  }

  function spawn(nodes: BubbleNode[], origin: THREE.Vector3, spread: number): Live[] {
    const spots = fibonacciSphere(nodes.length, spread)
    return nodes.map((node, i) => {
      const live = makeLive(node, tmpA.copy(origin).add(spots[i]), i * 40)
      lives.push(live)
      meshToLive.set(live.mesh, live)
      world.add(live.mesh)
      world.add(live.glow)
      world.add(live.label)
      return live
    })
  }

  function disposeLive(live: Live) {
    world.remove(live.mesh)
    world.remove(live.glow)
    world.remove(live.label)
    meshToLive.delete(live.mesh)
    live.material.dispose()
    const glowMat = live.glow.material as THREE.SpriteMaterial
    glowMat.dispose()
    const labelMat = live.label.material as THREE.SpriteMaterial
    labelMat.map?.dispose()
    labelMat.dispose()
    const i = lives.indexOf(live)
    if (i >= 0) lives.splice(i, 1)
  }

  function killCurrent(nowMs: number) {
    for (const live of current) {
      if (live.state === 'dying') continue
      live.state = 'dying'
      live.dieAt = nowMs
      live.dieFrom = live.scale
      meshToLive.delete(live.mesh)
    }
    current = []
  }

  function setFocus(index: number) {
    focusIndex = index >= 0 && index < current.length ? index : -1
    emitFocus()
  }

  function emitFocus() {
    const live = focusIndex >= 0 ? current[focusIndex] : null
    ring.visible = !!live
    emit({
      type: 'focus',
      node: live ? live.node : null,
      index: focusIndex + 1,
      total: current.length,
    })
  }

  const hasChildren = (node: BubbleNode) => node.id === 'hello' || (node.children?.length ?? 0) > 0

  function burstAt(at: THREE.Vector3, toneKey: NonNullable<BubbleNode['tone']>) {
    if (reduced || bursts.length >= 3) return
    const count = lowEnd ? 24 : 48
    const pos = new Float32Array(count * 3)
    const vel = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      tmpB.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
      if (tmpB.lengthSq() < 1e-4) tmpB.set(1, 0, 0)
      tmpB.normalize().multiplyScalar(0.9 + Math.random() * 1.9)
      vel[i * 3] = tmpB.x
      vel[i * 3 + 1] = tmpB.y
      vel[i * 3 + 2] = tmpB.z
      pos[i * 3] = at.x
      pos[i * 3 + 1] = at.y
      pos[i * 3 + 2] = at.z
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const material = new THREE.PointsMaterial({
      color: new THREE.Color(theme.tones[toneKey]),
      size: lowEnd ? 0.12 : 0.1,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: theme.light ? THREE.NormalBlending : THREE.AdditiveBlending,
    })
    const points = new THREE.Points(geo, material)
    points.renderOrder = 5
    world.add(points)
    bursts.push({ points, geo, material, vel, bornAt: performance.now(), life: 520 })
  }

  function radiusFor(lv: LevelName, spread: number): number {
    const vHalf = THREE.MathUtils.degToRad(camera.fov) / 2
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect)
    const need = (spread + 1.25) / Math.tan(Math.min(vHalf, hHalf))
    return clamp(Math.max(GOAL_RADIUS[lv], need), MIN_RADIUS, MAX_RADIUS)
  }

  function expandFrom(live: Live, via: OpenVia) {
    emit({ type: 'open', node: live.node, via })
    const now = performance.now()

    if (level === 'L0') {
      levels.push({ name: 'L0', nodes: [HELLO], origin: levelOrigin.clone(), spread: 0, parent: null })
      level = 'L1'
      levelOrigin.copy(live.base)
      killCurrent(now)
      current = spawn(CATEGORIES, levelOrigin, L1_SPREAD * spreadScale())
    } else if (level === 'L1') {
      levels.push({
        name: 'L1',
        nodes: CATEGORIES,
        origin: levelOrigin.clone(),
        spread: L1_SPREAD * spreadScale(),
        parent: live.node,
      })
      level = 'L2'
      levelOrigin.copy(live.base)
      killCurrent(now)
      current = spawn(live.node.children ?? [], levelOrigin, L2_SPREAD * spreadScale())
      if (eggNode) current = current.concat(spawn([eggNode], levelOrigin, 0))
    }

    focusIndex = -1
    emitFocus()
    burstAt(live.base, live.node.tone ?? 'basic')
    camGoal.radius = radiusFor(level, spreadOf(level))
    emit({ type: 'level', level })
  }

  function activate(live: Live, via: OpenVia) {
    if (level === 'L2' || !hasChildren(live.node)) {
      emit({ type: 'open', node: live.node, via })
      return
    }
    expandFrom(live, via)
  }

  function collapseTo() {
    const frame = levels.pop()
    if (!frame) return
    const now = performance.now()
    killCurrent(now)
    level = frame.name
    levelOrigin.copy(frame.origin)
    current = spawn(frame.nodes, frame.origin, frame.spread)
    if (frame.parent) {
      const index = current.findIndex((l) => l.node.id === frame.parent!.id)
      focusIndex = index
    } else {
      focusIndex = -1
    }
    if (focusIndex < 0) focusIndex = -1
    emitFocus()
    camGoal.radius = radiusFor(level, spreadOf(level))
    emit({ type: 'collapse', level: level as 'L1' | 'L0' })
    emit({ type: 'level', level })
  }

  function toRoot() {
    if (level === 'L0') return
    quiet++
    while (levels.length) collapseTo()
    quiet--
    emit({ type: 'collapse', level: 'L0' })
    emit({ type: 'level', level })
    emitFocus()
  }

  function resetCamera() {
    camGoal.azimuth = HOME.azimuth
    camGoal.polar = HOME.polar
    camGoal.radius = radiusFor(level, spreadOf(level))
  }

  /** 当前层在三维里占的半径（含气泡本身大小） */
  function spreadOf(lv: LevelName): number {
    if (lv === 'L0') return SIZE_R.lg
    return (lv === 'L1' ? L1_SPREAD : L2_SPREAD) * spreadScale()
  }

  function openPath(path: string[], via: OpenVia = 'auto'): boolean {
    const cat = CATEGORIES.find((c) => c.id === path[0])
    if (!cat) return false
    const leaf = path[1] ? (cat.children ?? []).find((n) => n.id === path[1]) : null
    if (path[1] && !leaf) return false

    quiet++
    while (levels.length) collapseTo()
    quiet--
    const hello = current.find((l) => l.node.id === 'hello')
    if (!hello) return false
    expandFrom(hello, 'auto')
    const catLive = current.find((l) => l.node.id === cat.id)
    if (!catLive) return false
    expandFrom(catLive, leaf ? 'auto' : via)
    if (leaf) {
      const leafLive = current.find((l) => l.node.id === leaf.id)
      if (!leafLive) return false
      const index = current.indexOf(leafLive)
      if (index >= 0) {
        focusIndex = index
        emitFocus()
      }
      activate(leafLive, via)
    }
    return true
  }

  // ---------- 开场 / 巡游 ----------

  let introActive = false
  let introStart = 0
  const introFrom = { radius: 10.4, polar: 1.62 }
  let introToRadius = GOAL_RADIUS.L0

  function intro() {
    introToRadius = radiusFor('L0', SIZE_R.lg)
    if (reduced) {
      cam.radius = introToRadius
      camGoal.radius = introToRadius
      cam.polar = 1.48
      camGoal.polar = 1.48
      emit({ type: 'intro-done' })
      return
    }
    introActive = true
    introStart = performance.now()
    cam.radius = introFrom.radius
    cam.polar = introFrom.polar
    camGoal.polar = 1.48
  }

  let tourOn = false
  let tourStep = 0
  let tourTimer: number | undefined

  function stopTour() {
    if (!tourOn) return
    tourOn = false
    if (tourTimer !== undefined) {
      window.clearTimeout(tourTimer)
      tourTimer = undefined
    }
    emit({ type: 'tour', on: false })
  }

  function tourAdvance() {
    if (!tourOn) return
    const step = tourStep++
    if (step === 0) {
      // 回到根源，从核心气泡重新开始
      quiet++
      while (levels.length) collapseTo()
      quiet--
      emit({ type: 'level', level })
    } else if (step === 1) {
      const hello = current.find((l) => l.node.id === 'hello')
      if (hello) expandFrom(hello, 'auto')
    } else {
      const pair = step - 2
      const catIndex = Math.floor(pair / 2)
      if (catIndex >= CATEGORIES.length) {
        stopTour()
        return
      }
      if (pair % 2 === 0) {
        if (level === 'L2') collapseTo()
        const cat = current.find((l) => l.node.id === CATEGORIES[catIndex].id)
        if (cat) expandFrom(cat, 'auto')
      } else {
        const leaf = current.find((l) => l.state !== 'dying' && l.node.id !== 'egg')
        if (leaf) {
          focusIndex = current.indexOf(leaf)
          emitFocus()
          activate(leaf, 'auto')
        }
      }
    }
    if (!reduced) camGoal.azimuth += 0.12
    tourTimer = window.setTimeout(tourAdvance, TOUR_STEP_MS)
  }

  function startTour() {
    if (tourOn) return
    tourOn = true
    tourStep = 0
    emit({ type: 'tour', on: true })
    tourAdvance()
  }

  // ---------- 主题 ----------

  function applyTheme(next: SceneTheme) {
    theme = next
    for (const live of lives) {
      const uniforms = live.material.uniforms
      uniforms.uTone.value.set(next.tones[live.node.tone ?? 'basic'])
      uniforms.uRim.value.set(next.rim)
      uniforms.uFill.value.set(next.fill)
      live.material.blending = next.light ? THREE.NormalBlending : THREE.AdditiveBlending
      live.material.needsUpdate = true
      const glowMat = live.glow.material as THREE.SpriteMaterial
      glowMat.color.set(next.tones[live.node.tone ?? 'basic'])
      glowMat.blending = next.light ? THREE.NormalBlending : THREE.AdditiveBlending
      glowMat.needsUpdate = true
      applyLabel(live)
    }
    ringMat.color.set(next.rim)
    starMat.color.set(next.star)
    starMat.blending = next.light ? THREE.NormalBlending : THREE.AdditiveBlending
    starMat.needsUpdate = true
    for (const sprite of nebulaSprites) {
      const mat = sprite.material as THREE.SpriteMaterial
      mat.color.set(next.nebula)
      mat.blending = next.light ? THREE.NormalBlending : THREE.AdditiveBlending
      mat.needsUpdate = true
    }
  }

  function refreshLabels() {
    for (const live of lives) applyLabel(live)
  }

  // ---------- 输入 ----------

  function setPointer(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    pointerNdcX = ((clientX - rect.left) / rect.width) * 2 - 1
    pointerNdcY = -((clientY - rect.top) / rect.height) * 2 + 1
    pointerNdc.set(pointerNdcX, pointerNdcY)
  }

  function pick(clientX: number, clientY: number): Live | null {
    setPointer(clientX, clientY)
    raycaster.setFromCamera(pointerNdc, camera)
    const meshes = current.filter((l) => l.state !== 'dying').map((l) => l.mesh)
    if (!meshes.length) return null
    const hits = raycaster.intersectObjects(meshes, false)
    return hits.length ? meshToLive.get(hits[0].object) ?? null : null
  }

  const pressed = new Set<string>()
  let dragging = false
  const down = { x: 0, y: 0, t: 0, moved: false }
  const lastXY = { x: 0, y: 0 }
  let touchCount = 0
  let pinchDist = 0

  function interrupt() {
    stopTour()
  }

  function onPointerDown(e: PointerEvent) {
    interrupt()
    introSkip()
    canvas.focus()
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // 老 Safari 不支持指针捕获，退化为普通拖拽
    }
    dragging = true
    touchCount = e.pointerType === 'touch' ? Math.max(touchCount, 1) : 0
    down.x = e.clientX
    down.y = e.clientY
    down.t = performance.now()
    down.moved = false
    lastXY.x = e.clientX
    lastXY.y = e.clientY
    pointerActive = true
    setPointer(e.clientX, e.clientY)
    canvas.style.cursor = 'grabbing'
  }

  function onPointerMove(e: PointerEvent) {
    pointerActive = true
    setPointer(e.clientX, e.clientY)
    if (!dragging || touchCount >= 2) {
      lastXY.x = e.clientX
      lastXY.y = e.clientY
      return
    }
    const dx = e.clientX - lastXY.x
    const dy = e.clientY - lastXY.y
    lastXY.x = e.clientX
    lastXY.y = e.clientY
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true
    if (down.moved) {
      camGoal.azimuth -= dx * 0.005
      camGoal.polar = clamp(camGoal.polar - dy * 0.005, 0.32, Math.PI - 0.32)
    }
  }

  function onPointerUp(e: PointerEvent) {
    const tap = dragging && !down.moved && performance.now() - down.t < 350 && touchCount < 2
    dragging = false
    if (e.pointerType === 'touch') touchCount = 0
    canvas.style.cursor = 'grab'
    if (!tap) return
    const hit = pick(e.clientX, e.clientY)
    if (!hit) {
      emit({ type: 'blank' })
      return
    }
    const index = current.indexOf(hit)
    if (index >= 0) {
      focusIndex = index
      emitFocus()
    }
    activate(hit, 'mouse')
  }

  function onPointerLeave() {
    pointerActive = false
    dragging = false
    if (hovered) {
      hovered = null
      emit({ type: 'hover', node: null })
    }
    canvas.style.cursor = 'grab'
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault()
    interrupt()
    introSkip()
    camGoal.radius = clamp(camGoal.radius * (1 + 0.0015 * e.deltaY), MIN_RADIUS, MAX_RADIUS)
  }

  const touchDistance = (e: TouchEvent) => {
    const [a, b] = [e.touches[0], e.touches[1]]
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  }

  function onTouchStart(e: TouchEvent) {
    touchCount = e.touches.length
    if (touchCount === 2) pinchDist = touchDistance(e)
  }

  function onTouchMove(e: TouchEvent) {
    touchCount = e.touches.length
    if (e.touches.length !== 2) return
    e.preventDefault()
    const dist = touchDistance(e)
    if (pinchDist > 0 && dist > 0) {
      camGoal.radius = clamp(camGoal.radius * (pinchDist / dist), MIN_RADIUS, MAX_RADIUS)
    }
    pinchDist = dist
  }

  function onTouchEnd(e: TouchEvent) {
    touchCount = e.touches.length
    if (touchCount < 2) pinchDist = 0
  }

  function introSkip() {
    if (!introActive) return
    introActive = false
    camGoal.radius = radiusFor(level, spreadOf(level))
    camGoal.polar = 1.48
    emit({ type: 'intro-done' })
  }

  function clearKeysSoon() {
    pressed.clear()
  }

  function onKeyDown(e: KeyboardEvent) {
    const key = e.key
    if (!e.metaKey && !e.ctrlKey) {
      if (key.toLowerCase() !== 'a') interrupt()
      introSkip()
    }
    if (key === 'Tab') {
      const dir = e.shiftKey ? -1 : 1
      const next = focusIndex < 0 ? (e.shiftKey ? current.length - 1 : 0) : focusIndex + dir
      if (next >= 0 && next < current.length) {
        e.preventDefault()
        setFocus(next)
      } else {
        setFocus(-1)
      }
      return
    }
    if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
      e.preventDefault()
      // 刚进某一层时 Enter 直接开第一个，别让键盘用户按一下没反应
      if (focusIndex < 0) setFocus(0)
      const live = focusIndex >= 0 ? current[focusIndex] : null
      if (live) activate(live, 'key')
      return
    }
    if (key === 'Escape' || key === 'Backspace') {
      e.preventDefault()
      emit({ type: 'escape' })
      return
    }
    if (key === 'r' || key === 'R') {
      e.preventDefault()
      resetCamera()
      return
    }
    const k = key.toLowerCase()
    // A 让给「自动巡游」（Phase 2 P7），视角转动就用方向键
    if (/^[wdsqe+\-=]$/.test(k) || k.startsWith('arrow')) {
      e.preventDefault()
      pressed.add(k)
    }
  }

  function onKeyUp(e: KeyboardEvent) {
    pressed.delete(e.key.toLowerCase())
  }

  // ---------- 循环 ----------

  let lastTime = 0
  let firstFrame = false

  function updateCamera(dt: number) {
    const rot = 0.9 * dt
    if (pressed.has('arrowleft')) camGoal.azimuth += rot
    if (pressed.has('d') || pressed.has('arrowright')) camGoal.azimuth -= rot
    if (pressed.has('w') || pressed.has('arrowup')) camGoal.polar -= rot * 0.7
    if (pressed.has('s') || pressed.has('arrowdown')) camGoal.polar += rot * 0.7
    if (pressed.has('q') || pressed.has('-')) camGoal.radius *= 1 + 0.9 * dt
    if (pressed.has('e') || pressed.has('+') || pressed.has('=')) camGoal.radius *= 1 - 0.9 * dt
    camGoal.radius = clamp(camGoal.radius, MIN_RADIUS, MAX_RADIUS)
    camGoal.polar = clamp(camGoal.polar, 0.32, Math.PI - 0.32)

    if (introActive) {
      const k = Math.min(1, (performance.now() - introStart) / 1000)
      const eased = easeOutCubic(k)
      cam.radius = introFrom.radius + (introToRadius - introFrom.radius) * eased
      cam.polar = introFrom.polar + (1.48 - introFrom.polar) * eased
      cam.azimuth = HOME.azimuth
      camGoal.radius = cam.radius
      camGoal.polar = cam.polar
      if (k >= 1) {
        introActive = false
        emit({ type: 'intro-done' })
      }
    } else {
      const k = Math.min(1, dt * 7)
      cam.azimuth += (camGoal.azimuth - cam.azimuth) * k
      cam.polar += (camGoal.polar - cam.polar) * k
      cam.radius += (camGoal.radius - cam.radius) * k
    }
    camera.position.setFromSphericalCoords(cam.radius, cam.polar, cam.azimuth)

    const focused = focusIndex >= 0 ? current[focusIndex] : null
    if (focused) lookGoal.copy(focused.mesh.position)
    else lookGoal.copy(levelOrigin)
    if (pointerActive) {
      lookGoal.x += pointerNdcX * 0.18
      lookGoal.y += pointerNdcY * 0.12
    }
    lookAt.lerp(lookGoal, 0.06)
    camera.lookAt(lookAt)
  }

  function updatePointerWorld() {
    if (!pointerActive) return
    camera.getWorldDirection(camDir)
    plane.setFromNormalAndCoplanarPoint(camDir, lookAt)
    raycaster.setFromCamera(pointerNdc, camera)
    raycaster.ray.intersectPlane(plane, pointerWorld)
  }

  function updateBubbles(t: number, nowMs: number, dt: number) {
    for (let i = lives.length - 1; i >= 0; i--) {
      const live = lives[i]
      if (live.state === 'dying') {
        const k = (nowMs - live.dieAt) / DIE_MS
        live.scale = live.dieFrom * (1 - Math.min(1, k))
        if (k >= 1) {
          disposeLive(live)
          continue
        }
      } else if (live.state === 'spawning') {
        const k = (nowMs - live.bornAt) / SPAWN_MS
        if (k >= 0) {
          live.scale = easeOutCubic(Math.min(1, k))
          if (k >= 1) live.state = 'alive'
        }
      }

      const pos = tmpA.copy(live.base)
      if (!reduced) {
        pos.x += 0.06 * Math.sin(t * 0.6 + live.phase)
        pos.y += 0.06 * Math.cos(t * 0.5 + live.phase * 1.7)
        pos.z += 0.06 * Math.sin(t * 0.4 + live.phase * 2.3)
        if (pointerActive) {
          const away = tmpB.copy(pos).sub(pointerWorld)
          const threshold = live.radius * 1.8
          const dist = away.length()
          if (dist > 0.0001 && dist < threshold) {
            const push = 1 - dist / threshold
            pos.addScaledVector(away.normalize(), push * push * 0.45)
          }
        }
      }

      live.mesh.position.copy(pos)
      live.glow.position.copy(pos)
      live.label.position.copy(pos)

      const hoverGoal = hovered === live ? 1 : 0
      live.hover += (hoverGoal - live.hover) * Math.min(1, dt * 12)

      const scale = live.scale * (1 + 0.12 * live.hover)
      const s = Math.max(0.0001, live.radius * scale)
      live.mesh.scale.setScalar(s)

      // 光晕：外晕比气泡大一圈，悬停时更亮更大
      const glowScale = live.radius * scale * (hovered === live ? 3.1 : 2.5)
      live.glow.scale.setScalar(Math.max(0.0001, glowScale))
      const glowMat = live.glow.material as THREE.SpriteMaterial
      const glowBase = (theme.light ? 0.08 : 0.16) * live.scale
      glowMat.opacity = glowBase * (1 + (hovered === live ? 0.9 : 0))

      // 标签：宽度不超过气泡直径的 0.78，超出就整体缩小
      const labelH = Math.max(
        0.0001,
        Math.min(live.radius * 0.66, (live.radius * 1.56) / live.labelAspect) * scale
      )
      live.label.scale.set(labelH * live.labelAspect, labelH, 1)

      const uniforms = live.material.uniforms
      uniforms.uOpacity.value = clamp(live.scale, 0, 1)
      uniforms.uTime.value = reduced ? 0 : t
      uniforms.uHover.value = live.hover
    }
  }

  function updateHover() {
    if (!pointerActive || !current.length) return
    const meshes = current.filter((l) => l.state !== 'dying').map((l) => l.mesh)
    const hits = meshes.length ? raycaster.intersectObjects(meshes, false) : []
    const next = hits.length ? meshToLive.get(hits[0].object) ?? null : null
    if (next !== hovered) {
      hovered = next
      canvas.style.cursor = next ? 'pointer' : dragging ? 'grabbing' : 'grab'
      emit({ type: 'hover', node: next ? next.node : null })
    }
  }

  function updateRing(t: number) {
    const live = focusIndex >= 0 ? current[focusIndex] : null
    if (!live) {
      ring.visible = false
      return
    }
    ring.visible = true
    ring.position.copy(live.mesh.position)
    ring.lookAt(camera.position)
    const pulse = reduced ? 1.22 : 1.22 + 0.05 * Math.sin(t * 3)
    ring.scale.setScalar(Math.max(0.0001, live.radius * live.scale * pulse))
  }

  function updateBursts(nowMs: number, dt: number) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i]
      const age = nowMs - burst.bornAt
      if (age > burst.life) {
        world.remove(burst.points)
        burst.geo.dispose()
        burst.material.dispose()
        bursts.splice(i, 1)
        continue
      }
      const attr = burst.geo.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let j = 0; j < arr.length; j += 3) {
        arr[j] += burst.vel[j] * dt
        arr[j + 1] += burst.vel[j + 1] * dt
        arr[j + 2] += burst.vel[j + 2] * dt
        burst.vel[j] *= 0.96
        burst.vel[j + 1] *= 0.96
        burst.vel[j + 2] *= 0.96
      }
      attr.needsUpdate = true
      burst.material.opacity = 0.95 * (1 - age / burst.life)
    }
  }

  function updateBackground(dt: number, t: number) {
    if (reduced) return
    stars.rotation.y += dt * 0.02
    if (pointerActive) {
      stars.position.x = pointerNdcX * 0.5
      stars.position.y = pointerNdcY * 0.4
    }
    for (let i = 0; i < nebulaSprites.length; i++) {
      const sprite = nebulaSprites[i]
      sprite.position.y += Math.sin(t * 0.15 + i * 2.1) * dt * 0.25
    }
  }

  function loop(timeMs: number) {
    const dt = lastTime ? Math.min(0.05, (timeMs - lastTime) / 1000) : 0.016
    lastTime = timeMs
    const t = timeMs / 1000
    updateCamera(dt)
    updatePointerWorld()
    updateBubbles(t, timeMs, dt)
    updateHover()
    updateRing(t)
    updateBursts(timeMs, dt)
    updateBackground(dt, t)
    renderer.render(world, camera)
    if (!firstFrame) {
      firstFrame = true
      canvas.classList.add('is-ready')
    }
  }

  function applyLoop() {
    if (wanted && pageVisible) {
      lastTime = 0
      renderer.setAnimationLoop(loop)
    } else {
      renderer.setAnimationLoop(null)
    }
  }

  function resize() {
    const width = canvas.clientWidth || window.innerWidth
    const height = canvas.clientHeight || window.innerHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap()))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    // 竖屏需要一个更远的机位才能装下同一层，改完宽高比立刻重算
    camGoal.radius = clamp(
      Math.max(camGoal.radius, radiusFor(level, spreadOf(level))),
      MIN_RADIUS,
      MAX_RADIUS
    )
  }

  const onVisibility = () => {
    pageVisible = document.visibilityState === 'visible'
    applyLoop()
  }

  const onMotionChange = (e: MediaQueryListEvent) => {
    reduced = e.matches
  }

  const observer =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null
  observer?.observe(canvas)

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('touchstart', onTouchStart, { passive: true })
  canvas.addEventListener('touchmove', onTouchMove, { passive: false })
  canvas.addEventListener('touchend', onTouchEnd, { passive: true })
  canvas.addEventListener('keydown', onKeyDown)
  canvas.addEventListener('keyup', onKeyUp)
  canvas.addEventListener('blur', clearKeysSoon)
  document.addEventListener('visibilitychange', onVisibility)
  motionQuery.addEventListener('change', onMotionChange)
  canvas.style.cursor = 'grab'

  // L0：唯一一颗核心气泡
  camGoal.radius = GOAL_RADIUS.L0
  current = spawn([HELLO], levelOrigin, 0)
  emitFocus()
  resize()

  return {
    on(cb) {
      listeners.push(cb)
    },
    start() {
      wanted = true
      resize()
      applyLoop()
    },
    stop() {
      wanted = false
      stopTour()
      applyLoop()
    },
    resume() {
      wanted = true
      resize()
      applyLoop()
    },
    reset: resetCamera,
    collapse: collapseTo,
    toRoot,
    intro,
    startTour,
    stopTour,
    openPath,
    openCore(via) {
      if (level !== 'L0' || !current[0]) return
      introSkip()
      activate(current[0], via)
    },
    skipIntro: introSkip,
    setTheme: applyTheme,
    refreshLabels,
    debugStats: () => ({ stars: starCount, nebula: nebulaSprites.length, bubbles: lives.length, lowEnd }),
    addEgg(node) {
      if (eggNode) return
      eggNode = node
      if (level !== 'L2') return
      const [egg] = spawn([node], levelOrigin, 0)
      current.push(egg)
    },
    hideEgg() {
      eggNode = null
      const focused = current[focusIndex]
      current = current.filter((live) => live.node.id !== 'egg')
      if (hovered?.node.id === 'egg') {
        hovered = null
        canvas.style.cursor = 'grab'
        emit({ type: 'hover', node: null })
      }
      for (const live of [...lives]) {
        if (live.node.id === 'egg') disposeLive(live)
      }
      setFocus(focused ? current.indexOf(focused) : -1)
    },
    destroy() {
      wanted = false
      if (tourTimer !== undefined) window.clearTimeout(tourTimer)
      renderer.setAnimationLoop(null)
      observer?.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('touchstart', onTouchStart)
      canvas.removeEventListener('touchmove', onTouchMove)
      canvas.removeEventListener('touchend', onTouchEnd)
      canvas.removeEventListener('keydown', onKeyDown)
      canvas.removeEventListener('keyup', onKeyUp)
      canvas.removeEventListener('blur', clearKeysSoon)
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener('change', onMotionChange)
      for (const live of [...lives]) disposeLive(live)
      for (const burst of bursts) {
        world.remove(burst.points)
        burst.geo.dispose()
        burst.material.dispose()
      }
      bursts.length = 0
      stars.removeFromParent()
      starGeo.dispose()
      starMat.dispose()
      for (const sprite of nebulaSprites) {
        world.remove(sprite)
        ;(sprite.material as THREE.SpriteMaterial).dispose()
      }
      nebulaSprites.length = 0
      glowTexture.dispose()
      geoHi.dispose()
      geoLo.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      renderer.dispose()
      // 不强制丢上下文的话，反复切换文字版会累积 WebGL 上下文
      renderer.forceContextLoss()
      listeners.length = 0
    },
  }
}
