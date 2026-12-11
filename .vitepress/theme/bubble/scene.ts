/**
 * three.js 场景：渲染、动画、拾取、相机、键盘焦点。
 * 不 import game.ts，也不碰 localStorage —— 状态机与界面都在外壳里。
 */

import * as THREE from 'three'
import { CATEGORIES, HELLO, type BubbleNode } from './data.ts'

export type LevelName = 'L0' | 'L1' | 'L2'

export type SceneEvent =
  | { type: 'open'; node: BubbleNode; via: 'mouse' | 'key' }
  | { type: 'collapse'; level: 'L1' | 'L0' }
  | { type: 'focus'; node: BubbleNode | null; index: number; total: number }
  | { type: 'hover'; node: BubbleNode | null }
  | { type: 'blank' }
  | { type: 'escape' }
  | { type: 'level'; level: LevelName }

export interface BubbleScene {
  start(): void
  stop(): void
  resume(): void
  destroy(): void
  reset(): void
  collapse(): void
  addEgg(node: BubbleNode): void
  on(cb: (e: SceneEvent) => void): void
}

const RADIUS: Record<NonNullable<BubbleNode['size']>, number> = { lg: 1.15, md: 0.86, sm: 0.58 }
const HOME = { azimuth: 0.42, polar: 1.26, radius: 10.5 }
const MIN_RADIUS = 3.2
const MAX_RADIUS = 24
const SPAWN_MS = 260
const DIE_MS = 600
const L1_SPREAD = 3.4
const L2_SPREAD = 1.9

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

const LABEL_FONT = '600 64px system-ui, -apple-system, "Segoe UI", "Noto Sans SC", sans-serif'

function wrapText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text]
  const lines: string[] = []
  let rest = text
  while (rest.length > maxChars && lines.length < 2) {
    const chunk = rest.slice(0, maxChars + 1)
    const space = chunk.lastIndexOf(' ')
    // 有空格且不在开头就在空格处断，避免把 "RAG" / "Agent" 拆开
    const cut = space > 2 ? space : maxChars
    lines.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) lines.push(rest)
  return lines
}

/** 标签用系统字体画进 canvas：不依赖霞鹜文楷的 woff2 子集 */
function makeLabel(text: string, maxChars: number) {
  const lines = wrapText(text, maxChars)
  const dpr = 2
  const fontSize = 64
  const lineHeight = fontSize * 1.16
  const pad = 16

  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = LABEL_FONT
  const width = Math.ceil(Math.max(...lines.map((l) => measure.measureText(l).width)) + pad * 2)
  const height = Math.ceil(lines.length * lineHeight + pad * 2)

  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * dpr)
  canvas.height = Math.ceil(height * dpr)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.font = LABEL_FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 10
  ctx.strokeStyle = 'rgba(4, 8, 20, 0.92)'
  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < lines.length; i++) {
    const y = pad + lineHeight * (i + 0.5)
    ctx.strokeText(lines[i], width / 2, y)
    ctx.fillText(lines[i], width / 2, y)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, aspect: width / height }
}

/**
 * 皂膜：菲涅耳驱动薄膜色环。
 * 为什么不用 transmission / MeshPhysicalMaterial：每颗气泡要多一次 render target，
 * 十几颗在移动端直接掉到个位数帧。这里无灯光、无后处理。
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
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uOpacity;
uniform float uPulse;
uniform float uHover;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocal;
void main() {
  float fres = pow(1.0 - clamp(dot(normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0), 2.6);
  float band = fract(atan(vLocal.y, vLocal.x) * 0.159 + length(vLocal.xy) * 2.2 + sin(vLocal.z * 4.0) * 0.06);
  vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 0.55, band));
  col = mix(col, uColorC, smoothstep(0.55, 1.0, band));
  vec3 lit = col * (0.84 + 1.0 * fres + 0.4 * uHover);
  float alpha = fres * (0.55 + 0.45 * uPulse) + 0.06 + 0.14 * uHover;
  gl_FragColor = vec4(lit, clamp(alpha, 0.0, 1.0) * uOpacity);
}
`

function makeBubbleMaterial(tone: number): THREE.ShaderMaterial {
  const a = new THREE.Color().setHSL(tone % 1, 0.82, 0.56)
  const b = new THREE.Color().setHSL((tone + 0.12) % 1, 0.88, 0.64)
  const c = new THREE.Color().setHSL((tone + 0.32) % 1, 0.9, 0.72)
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorA: { value: a },
      uColorB: { value: b },
      uColorC: { value: c },
      uOpacity: { value: 1 },
      uPulse: { value: 0.6 },
      uHover: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

interface Live {
  node: BubbleNode
  mesh: THREE.Mesh
  material: THREE.ShaderMaterial
  label: THREE.Sprite
  aspect: number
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
}

export function createScene(
  canvas: HTMLCanvasElement,
  opts: { reducedMotion: boolean }
): BubbleScene {
  const listeners: ((e: SceneEvent) => void)[] = []
  const emit = (e: SceneEvent) => {
    for (const cb of listeners) cb(e)
  }

  let reduced = opts.reducedMotion
  let wanted = false
  let pageVisible = true

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))

  const world = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 120)

  // 两份共享几何：L0/L1 用高分球，L2 用低分球
  const geoHi = new THREE.SphereGeometry(1, 40, 28)
  const geoLo = new THREE.SphereGeometry(1, 24, 18)
  const ringGeo = new THREE.RingGeometry(0.93, 1, 64)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.visible = false
  ring.renderOrder = 3
  world.add(ring)

  const cam = { ...HOME }
  const camGoal = { ...HOME }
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

  function makeLive(node: BubbleNode, base: THREE.Vector3, delay: number): Live {
    const radius = RADIUS[node.size ?? 'md']
    const material = makeBubbleMaterial(node.tone ?? 0.58)
    const mesh = new THREE.Mesh(node.size === 'sm' ? geoLo : geoHi, material)
    mesh.position.copy(base)
    mesh.scale.setScalar(0.0001)
    mesh.renderOrder = 1

    const label = makeLabel(node.label, 6)
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: label.texture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      })
    )
    sprite.renderOrder = 2
    sprite.position.copy(base)

    return {
      node,
      mesh,
      material,
      label: sprite,
      aspect: label.aspect,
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
  }

  function spawn(nodes: BubbleNode[], origin: THREE.Vector3, spread: number): Live[] {
    const spots = fibonacciSphere(nodes.length, spread)
    return nodes.map((node, i) => {
      const live = makeLive(node, tmpA.copy(origin).add(spots[i]), i * 40)
      lives.push(live)
      meshToLive.set(live.mesh, live)
      world.add(live.mesh)
      world.add(live.label)
      return live
    })
  }

  function disposeLive(live: Live) {
    world.remove(live.mesh)
    world.remove(live.label)
    meshToLive.delete(live.mesh)
    live.material.dispose()
    const spriteMat = live.label.material as THREE.SpriteMaterial
    spriteMat.map?.dispose()
    spriteMat.dispose()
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
    if (!current.length) {
      focusIndex = -1
    } else {
      focusIndex = ((index % current.length) + current.length) % current.length
    }
    emitFocus()
  }

  function emitFocus() {
    const live = focusIndex >= 0 ? current[focusIndex] : null
    ring.visible = !!live
    emit({ type: 'focus', node: live ? live.node : null, index: focusIndex + 1, total: current.length })
  }

  const hasChildren = (node: BubbleNode) =>
    node.id === 'hello' || (node.children?.length ?? 0) > 0

  function burstAt(at: THREE.Vector3) {
    if (reduced || bursts.length >= 3) return
    const count = 40
    const pos = new Float32Array(count * 3)
    const vel = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      tmpB.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
      if (tmpB.lengthSq() < 1e-4) tmpB.set(1, 0, 0)
      tmpB.normalize().multiplyScalar(0.9 + Math.random() * 1.8)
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
      color: 0xc4d7ff,
      size: 0.1,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const points = new THREE.Points(geo, material)
    points.renderOrder = 4
    world.add(points)
    bursts.push({ points, geo, material, vel, bornAt: performance.now() })
  }

  function expandFrom(live: Live, via: 'mouse' | 'key') {
    emit({ type: 'open', node: live.node, via })
    const now = performance.now()

    if (level === 'L0') {
      levels.push({ name: 'L0', nodes: [HELLO], origin: levelOrigin.clone(), spread: 0, parent: null })
      level = 'L1'
      levelOrigin.copy(live.base)
      killCurrent(now)
      current = spawn(CATEGORIES, levelOrigin, L1_SPREAD)
    } else if (level === 'L1') {
      levels.push({
        name: 'L1',
        nodes: CATEGORIES,
        origin: levelOrigin.clone(),
        spread: L1_SPREAD,
        parent: live.node,
      })
      level = 'L2'
      levelOrigin.copy(live.base)
      killCurrent(now)
      current = spawn(live.node.children ?? [], levelOrigin, L2_SPREAD)
      if (eggNode) current = current.concat(spawn([eggNode], levelOrigin, 0))
    }

    focusIndex = -1
    emitFocus()
    burstAt(live.base)
    camGoal.radius = fitRadius(spreadOf(level))
    emit({ type: 'level', level })
  }

  function activate(live: Live, via: 'mouse' | 'key') {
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
    camGoal.radius = fitRadius(spreadOf(level))
    emit({ type: 'collapse', level: level as 'L1' | 'L0' })
    emit({ type: 'level', level })
  }

  function resetCamera() {
    camGoal.azimuth = HOME.azimuth
    camGoal.polar = HOME.polar
    camGoal.radius = fitRadius(spreadOf(level))
  }

  /** 当前层在三维里占的半径（含气泡本身大小） */
  function spreadOf(lv: LevelName): number {
    if (lv === 'L0') return HOME.radius * 0.9
    return (lv === 'L1' ? L1_SPREAD : L2_SPREAD) + 1
  }

  /** 竖屏窄视野时把相机拉远，保证整层都在画面里 */
  function fitRadius(forSpread: number): number {
    const vHalf = THREE.MathUtils.degToRad(camera.fov) / 2
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect)
    const need = forSpread / Math.tan(Math.min(vHalf, hHalf))
    return clamp(need, MIN_RADIUS, MAX_RADIUS)
  }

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

  // ---------- 输入 ----------

  const pressed = new Set<string>()
  let dragging = false
  const down = { x: 0, y: 0, t: 0, moved: false }
  const lastXY = { x: 0, y: 0 }
  let touchCount = 0
  let pinchDist = 0

  function onPointerDown(e: PointerEvent) {
    canvas.focus()
    // 捕获指针：拖到 canvas 外面松开也能收到 pointerup
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // 某些浏览器（老 Safari）不支持，退化为普通拖拽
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

  function onKeyDown(e: KeyboardEvent) {
    const key = e.key
    if (key === 'Tab') {
      e.preventDefault()
      const dir = e.shiftKey ? -1 : 1
      setFocus(focusIndex < 0 ? (dir > 0 ? 0 : current.length - 1) : focusIndex + dir)
      return
    }
    if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
      e.preventDefault()
      // 没有焦点时（刚进某一层）Enter 直接开第一颗，别让键盘用户按一下没反应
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
    if (/^[wasdqe+\-=]$/.test(k) || k.startsWith('arrow')) {
      e.preventDefault()
      pressed.add(k)
    }
  }

  function onKeyUp(e: KeyboardEvent) {
    pressed.delete(e.key.toLowerCase())
  }

  function clearKeys() {
    pressed.clear()
  }

  // ---------- 循环 ----------

  let lastTime = 0

  function updateCamera(dt: number) {
    const rot = 0.9 * dt
    if (pressed.has('a') || pressed.has('arrowleft')) camGoal.azimuth += rot
    if (pressed.has('d') || pressed.has('arrowright')) camGoal.azimuth -= rot
    if (pressed.has('w') || pressed.has('arrowup')) camGoal.polar -= rot * 0.7
    if (pressed.has('s') || pressed.has('arrowdown')) camGoal.polar += rot * 0.7
    if (pressed.has('q') || pressed.has('-')) camGoal.radius *= 1 + 0.9 * dt
    if (pressed.has('e') || pressed.has('+') || pressed.has('=')) camGoal.radius *= 1 - 0.9 * dt
    camGoal.radius = clamp(camGoal.radius, MIN_RADIUS, MAX_RADIUS)
    camGoal.polar = clamp(camGoal.polar, 0.32, Math.PI - 0.32)

    const k = Math.min(1, dt * 7)
    cam.azimuth += (camGoal.azimuth - cam.azimuth) * k
    cam.polar += (camGoal.polar - cam.polar) * k
    cam.radius += (camGoal.radius - cam.radius) * k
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
      live.label.position.copy(pos)

      const hoverGoal = hovered === live ? 1 : 0
      live.hover += (hoverGoal - live.hover) * Math.min(1, dt * 12)

      const s = Math.max(0.0001, live.radius * live.scale * (1 + 0.14 * live.hover))
      live.mesh.scale.setScalar(s)
      const labelMax = live.radius * 0.62 * live.scale * (1 + 0.06 * live.hover)
      // 宽度也夹住：长标签自动缩小，不越过球体直径去压邻座
      // 球体在剪影处比正中窄，所以上限取 0.75 直径而不是 1 直径
      const labelSize = Math.max(
        0.0001,
        Math.min(labelMax, (live.radius * 1.5 * live.scale) / live.aspect)
      )
      live.label.scale.set(labelSize * live.aspect, labelSize, 1)

      const uniform = live.material.uniforms
      uniform.uOpacity.value = live.scale
      uniform.uPulse.value = reduced ? 0.6 : 0.5 + 0.5 * Math.sin(t * 1.6 + live.phase)
      uniform.uHover.value = live.hover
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
    const pulse = reduced ? 1.2 : 1.2 + 0.05 * Math.sin(t * 3)
    ring.scale.setScalar(Math.max(0.0001, live.radius * live.scale * pulse))
  }

  function updateBursts(nowMs: number, dt: number) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i]
      const age = nowMs - burst.bornAt
      if (age > 500) {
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
      burst.material.opacity = 0.9 * (1 - age / 500)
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
    renderer.render(world, camera)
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }

  const onVisibility = () => {
    pageVisible = document.visibilityState === 'visible'
    applyLoop()
  }

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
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
  canvas.addEventListener('blur', clearKeys)
  document.addEventListener('visibilitychange', onVisibility)
  motionQuery.addEventListener('change', onMotionChange)
  canvas.style.cursor = 'grab'

  // L0：唯一一颗核心气泡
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
      applyLoop()
    },
    resume() {
      wanted = true
      resize()
      applyLoop()
    },
    reset: resetCamera,
    collapse: collapseTo,
    addEgg(node) {
      if (eggNode) return
      eggNode = node
      if (level !== 'L2') return
      const [egg] = spawn([node], levelOrigin, 0)
      current.push(egg)
    },
    destroy() {
      wanted = false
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
      canvas.removeEventListener('blur', clearKeys)
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener('change', onMotionChange)
      for (const live of [...lives]) disposeLive(live)
      for (const burst of bursts) {
        world.remove(burst.points)
        burst.geo.dispose()
        burst.material.dispose()
      }
      bursts.length = 0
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
