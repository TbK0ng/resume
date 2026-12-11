<script setup lang="ts">
/**
 * 气泡宇宙的编排层：scene 生命周期、游戏状态接线、开场与首访引导、
 * 深链同步、巡游 / 时间轴 / 帮助三个模式的开关。
 * 具体渲染在 bubble/scene.ts，纯逻辑在 bubble/game.ts，视觉件各自成组件。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { ACHIEVEMENTS, createGame } from '../bubble/game.ts'
import {
  CATEGORIES,
  EGG,
  TIMELINE,
  TONES,
  nodeById,
  type BubbleNode,
} from '../bubble/data.ts'
import { crumbsFor, hashFor, isValidPath, nodePath, parseHash, resolvePath, scenePath } from '../bubble/router.ts'
import { readTheme, watchTheme } from '../bubble/theme.ts'
import type { BubbleScene, LevelName, SceneEvent } from '../bubble/scene.ts'
import BubbleHud from './BubbleHud.vue'
import BubblePanel from './BubblePanel.vue'
import TimelineTrack from './TimelineTrack.vue'
import HelpOverlay from './HelpOverlay.vue'

type Mode = 'bubble' | 'text'

const MODE_KEY = 'resume-bubble-mode'
const SEEN_KEY = 'resume-bubble-seen'
const TITLE = '曹靖 · 简历'

function readString(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeString(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 隐私模式写不进去，只影响「记住上次选择」
  }
}

function formatMs(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function hasWebGL() {
  try {
    const probe = document.createElement('canvas')
    return !!(probe.getContext('webgl2') || probe.getContext('webgl'))
  } catch {
    return false
  }
}

const textMode = ref(readString(MODE_KEY) === 'text')
// setup 里同步打标记，避免先闪一下文字版再跳到 3D
if (!textMode.value && typeof document !== 'undefined') {
  document.documentElement.classList.add('bubble-mode')
}

const game = createGame()
const snap = ref(game.snapshot())
const path = ref<string[]>([])
const level = ref<LevelName>('L0')
const panel = ref<BubbleNode | null>(null)
const panelEl = ref<InstanceType<typeof BubblePanel> | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const toasts = ref<{ key: number; name: string; desc: string }[]>([])
const showCard = ref(false)
const live = ref('')
const notice = ref('')
const achOpen = ref(false)
const tourOn = ref(false)
const timelineOn = ref(false)
const timelineIndex = ref(0)
const helpOpen = ref(false)
const introOn = ref(false)
const hintVisible = ref(false)
const narrow = ref(false)

let scene: BubbleScene | null = null
let unwatchTheme: (() => void) | null = null
let hudTimer: number | undefined
let toastSeq = 0
let viewportMq: { mq: MediaQueryList; onViewport: (e: MediaQueryListEvent) => void } | null = null
/** 鼠标打开的 panel 才抢焦点：键盘用户要留在 canvas 上继续 Tab/Enter */
let panelFocusWanted = false
/** 我们自己写 hash 时不要触发 hashchange 的重复处理 */
let selfHash = false

const timeText = computed(() => formatMs(snap.value.finishedMs ?? snap.value.elapsedMs))
const bestText = computed(() => (snap.value.bestMs === null ? '—' : formatMs(snap.value.bestMs)))
const crumbs = computed(() => crumbsFor(path.value))
const deepLink = computed(() => {
  const hash = hashFor(path.value)
  return hash ? `${location.origin}${location.pathname}${hash}` : `${location.origin}${location.pathname}`
})

const topTone = computed(() => {
  const id = path.value[path.value.length - 1]
  const node = id ? nodeById(id) : null
  return node?.tone ?? 'basic'
})

function pushToast(achievement: { name: string; desc: string }) {
  const key = ++toastSeq
  toasts.value = [...toasts.value, { key, ...achievement }]
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.key !== key)
  }, 3200)
}

function applyTitle() {
  if (typeof document === 'undefined') return
  const leaf = resolvePath(path.value)
  document.title = leaf ? `${leaf.title ?? leaf.label} · ${TITLE}` : TITLE
}

function syncHash() {
  if (typeof history === 'undefined') return
  const hash = hashFor(path.value)
  selfHash = true
  history.replaceState(null, '', hash || location.pathname)
  window.setTimeout(() => {
    selfHash = false
  }, 0)
}

/** 打开某个节点后的统一收尾：路径、标题、hash、面板 */
function trackOpen(node: BubbleNode, via: 'mouse' | 'key' | 'auto') {
  if (node.id === 'hello') {
    path.value = []
  } else if (node.parentId) {
    // path 全程用 hash 的两段式（['skill','rag']），完整 id 只在 scenePath 里拼
    path.value = [node.parentId, node.id.split('.').pop() ?? node.id]
  } else {
    path.value = [node.id]
  }
  applyTitle()
  syncHash()

  const result = game.open(node, via)
  snap.value = game.snapshot()
  if (node.id !== 'hello') {
    panelFocusWanted = via === 'mouse'
    panel.value = node
  }
  for (const unlocked of result.unlocked) pushToast(unlocked)
  if (result.finished) {
    showCard.value = true
    scene?.addEgg(EGG)
  }
  const name = node.title ?? node.label
  live.value = result.collected
    ? `${name}：已探索 ${snap.value.collected.length}/${snap.value.total}，得分 ${snap.value.score}，连击 ${result.combo}`
    : `${name} 已展开`
}

function onSceneEvent(e: SceneEvent) {
  switch (e.type) {
    case 'open':
      hideHint()
      trackOpen(e.node, e.via)
      break
    case 'collapse':
      panel.value = null
      if (e.level === 'L0') {
        path.value = []
        level.value = 'L0'
      } else {
        path.value = path.value.slice(0, 1)
        level.value = 'L1'
      }
      applyTitle()
      syncHash()
      live.value = e.level === 'L0' ? '回到核心气泡' : '回到分类层'
      break
    case 'level':
      level.value = e.level
      break
    case 'focus':
      live.value = e.node
        ? `${e.node.title ?? e.node.label} · 第 ${e.index} 个，共 ${e.total} 个`
        : '未选中气泡'
      break
    case 'blank':
      panel.value = null
      break
    case 'escape':
      if (panel.value) closePanel()
      else scene?.collapse()
      break
    case 'intro-done':
      introOn.value = false
      break
    case 'tour':
      tourOn.value = e.on
      live.value = e.on ? '开始自动巡游，任意操作即可接管' : '你已接管，巡游已停止'
      break
  }
}

function closePanel() {
  panel.value = null
  canvasEl.value?.focus()
}

function hideHint() {
  if (!hintVisible.value) return
  hintVisible.value = false
  writeString(SEEN_KEY, '1')
}

async function ensureScene(): Promise<boolean> {
  if (scene) return true
  if (!canvasEl.value || !hasWebGL()) return false
  try {
    const mod = await import('../bubble/scene.ts')
    scene = mod.createScene(canvasEl.value, {
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    })
    scene.on(onSceneEvent)
    scene.setTheme(readTheme())
    unwatchTheme = watchTheme((theme) => scene?.setTheme(theme))

    // 站点字体就位后重绘标签，3D 里的字才和页面同一套
    void document.fonts
      ?.load('600 64px "LXGW WenKai"')
      .then(() => scene?.refreshLabels())
      .catch(() => {})

    return true
  } catch {
    return false
  }
}

function degrade(message: string) {
  notice.value = message
  textMode.value = true
  scene?.stop()
  if (typeof document !== 'undefined') document.documentElement.classList.remove('bubble-mode')
}

async function enterBubbleMode() {
  document.documentElement.classList.add('bubble-mode')
  const fresh = !scene
  if (!(await ensureScene())) {
    degrade('这台设备的浏览器没有可用的 WebGL，已留在文字版；内容与打印样式不受影响。')
    return false
  }
  notice.value = ''
  textMode.value = false
  writeString(MODE_KEY, 'bubble')
  if (fresh) scene!.start()
  else scene!.resume()
  return true
}

async function toggleText() {
  if (!textMode.value) {
    textMode.value = true
    writeString(MODE_KEY, 'text')
    scene?.stop()
    panel.value = null
    showCard.value = false
    timelineOn.value = false
    document.documentElement.classList.remove('bubble-mode')
    live.value = '已切换到文字版'
    return
  }
  if (await enterBubbleMode()) live.value = '已切换到气泡版'
}

function toggleAch() {
  game.setHudCollapsed(!snap.value.hudCollapsed)
  achOpen.value = !snap.value.hudCollapsed
  snap.value = game.snapshot()
}

function resetView() {
  scene?.reset()
  live.value = '视角已复位'
}

function toggleTour() {
  if (tourOn.value) {
    scene?.stopTour()
    return
  }
  if (textMode.value) return
  scene?.startTour()
}

function toggleTimeline() {
  if (timelineOn.value) {
    timelineOn.value = false
    canvasEl.value?.focus()
    return
  }
  if (textMode.value) return
  timelineOn.value = true
  panel.value = null
  live.value = '打开叙事轨道'
  for (const unlocked of game.markTimelineOpened()) pushToast(unlocked)
  snap.value = game.snapshot()
}

function openHelp() {
  helpOpen.value = true
}

function closeHelp() {
  helpOpen.value = false
  canvasEl.value?.focus()
}

function onCrumb(id: string) {
  if (id === 'hello') {
    scene?.toRoot()
    path.value = []
    level.value = 'L0'
    applyTitle()
    syncHash()
    return
  }
  scene?.openPath([id])
  panel.value = null
}

function onTimelineOpen(nodeId: string) {
  timelineOn.value = false
  void openNodeById(nodeId)
}

async function openNodeById(nodeId: string) {
  if (textMode.value) await enterBubbleMode()
  hideHint()
  if (scene?.openPath(scenePath(nodePath(nodeId)))) {
    const node = nodeById(nodeId)
    if (node) {
      trackOpen(node, 'auto')
      live.value = `已打开 ${node.title ?? node.label}`
    }
    canvasEl.value?.focus()
  }
}

async function copy(payload: { text: string; label: string }) {
  try {
    await navigator.clipboard.writeText(payload.text)
    live.value = `已复制${payload.label}：${payload.text}`
    pushToast({ name: `已复制${payload.label}`, desc: payload.text })
  } catch {
    live.value = `复制失败，请手动选中：${payload.text}`
  }
}

function isNarrow() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
}

function onGlobalKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
    return
  }
  const key = e.key.toLowerCase()

  if (key === 'g') {
    e.preventDefault()
    void toggleText()
    return
  }
  if (key === '?') {
    e.preventDefault()
    helpOpen.value ? closeHelp() : openHelp()
    return
  }
  if (helpOpen.value) {
    if (key === 'escape') {
      e.preventDefault()
      closeHelp()
    }
    return
  }
  if (textMode.value) return
  if (key === 'escape' && timelineOn.value) {
    e.preventDefault()
    timelineOn.value = false
    canvasEl.value?.focus()
    return
  }
  if (timelineOn.value) return
  if (key === 'h') {
    e.preventDefault()
    toggleAch()
  } else if (key === 'a') {
    e.preventDefault()
    toggleTour()
  } else if (key === 't') {
    e.preventDefault()
    toggleTimeline()
  } else if (key === 'escape' && panel.value) {
    e.preventDefault()
    closePanel()
  } else if (/^[1-6]$/.test(key)) {
    const cat = CATEGORIES[Number(key) - 1]
    if (cat) {
      e.preventDefault()
      void openNodeById(cat.id)
    }
  }
}

watch(panel, async (node) => {
  if (!node || !panelFocusWanted) return
  await nextTick()
  panelEl.value?.focus()
})

onMounted(async () => {
  // 视口变化要跟着变：只看挂载时长会把「桌面挂了再缩窗口」和「直接窄屏访问」弄混
  const mq = window.matchMedia('(max-width: 720px)')
  const onViewport = (e: MediaQueryListEvent) => {
    narrow.value = e.matches
  }
  narrow.value = mq.matches
  mq.addEventListener('change', onViewport)
  viewportMq = { mq, onViewport }

  hudTimer = window.setInterval(() => {
    snap.value = game.snapshot()
  }, 200)
  snap.value = game.snapshot()
  achOpen.value = false

  window.addEventListener('keydown', onGlobalKey)
  window.addEventListener('hashchange', onHashChange)

  if (textMode.value || !hasWebGL()) {
    if (textMode.value) document.documentElement.classList.remove('bubble-mode')
    else degrade('这台设备的浏览器没有可用的 WebGL，已自动切到文字版；内容与打印样式不受影响。')
    return
  }

  if (!(await ensureScene())) {
    degrade('3D 场景加载失败，已自动切到文字版；内容与打印样式不受影响。')
    return
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  introOn.value = !reduced
  scene!.start()
  scene!.intro()
  if (!readString(SEEN_KEY)) hintVisible.value = true

  // 深链：等场景起好再按路径展开
  const wanted = parseHash(location.hash)
  if (wanted.length) {
    if (isValidPath(wanted)) {
      if (scene!.openPath(scenePath(wanted))) {
        const node = resolvePath(wanted)
        if (node) trackOpen(node, 'auto')
      }
    } else {
      syncHash()
    }
  } else {
    applyTitle()
  }

  // 空闲时预取（首屏已经稳定，点第一下不用等 chunk）
  const prefetch = () => void import('../bubble/scene.ts')
  if ('requestIdleCallback' in window) window.requestIdleCallback(prefetch, { timeout: 2500 })
  else window.setTimeout(prefetch, 1200)
})

function onHashChange() {
  if (selfHash || textMode.value) return
  const wanted = parseHash(location.hash)
  if (!wanted.length) {
    scene?.toRoot()
    path.value = []
    level.value = 'L0'
    panel.value = null
    applyTitle()
    return
  }
  if (!isValidPath(wanted)) return
  if (scene?.openPath(scenePath(wanted))) {
    const node = resolvePath(wanted)
    if (node) trackOpen(node, 'auto')
  }
}

/** 开场期间任意输入即跳过 */
function skipIntro() {
  if (!introOn.value) return
  introOn.value = false
}

onBeforeUnmount(() => {
  if (hudTimer) window.clearInterval(hudTimer)
  if (viewportMq) {
    viewportMq.mq.removeEventListener('change', viewportMq.onViewport)
    viewportMq = null
  }
  window.removeEventListener('keydown', onGlobalKey)
  window.removeEventListener('hashchange', onHashChange)
  unwatchTheme?.()
  scene?.destroy()
  scene = null
  document.documentElement.classList.remove('bubble-mode')
})
</script>

<template>
  <div class="bubble-root" :data-tone="topTone">
    <p v-if="notice" class="bubble-notice">{{ notice }}</p>
    <button v-if="textMode && !notice" type="button" class="bubble-float" @click="toggleText">
      气泡版 ↑
    </button>

    <section
      class="bubble-stage"
      :class="{ 'hud-off': snap.hudCollapsed, 'ach-open': achOpen }"
      @pointerdown="skipIntro"
    >
      <BubbleHud
        :snapshot="snap"
        :time-text="timeText"
        :best-text="bestText"
        :crumbs="crumbs"
        :level="level"
        :text-mode="textMode"
        :tour-on="tourOn"
        :timeline-on="timelineOn"
        :ach-open="achOpen"
        @toggle-text="toggleText"
        @open-help="openHelp"
        @toggle-tour="toggleTour"
        @toggle-timeline="toggleTimeline"
        @reset="resetView"
        @toggle-ach="toggleAch"
        @crumb="onCrumb"
      />

      <canvas
        ref="canvasEl"
        class="bubble-canvas"
        role="application"
        aria-label="简历气泡宇宙：用 Tab 在气泡间切换，Enter 打开，Esc 回退到上一层"
        tabindex="0"
        @keydown="skipIntro"
      />

      <transition name="bubble-fade">
        <div v-if="introOn" class="bubble-intro" aria-hidden="true" @click="skipIntro">
          <p class="bubble-intro__name">曹靖</p>
          <p class="bubble-intro__line">Agent 应用开发 · 上下文工程与证据链</p>
        </div>
      </transition>

      <transition name="bubble-fade">
        <button v-if="hintVisible" type="button" class="bubble-hint" @click="hideHint">
          <span class="bubble-hint__ring" aria-hidden="true" />
          点我
        </button>
      </transition>

      <BubblePanel
        v-if="panel && !timelineOn"
        ref="panelEl"
        :node="panel"
        :narrow="narrow"
        :deep-link="deepLink"
        @close="closePanel"
        @copy="copy"
      />

      <TimelineTrack
        v-if="timelineOn"
        :items="TIMELINE"
        :initial-index="timelineIndex"
        @close="toggleTimeline"
        @select="(i) => (timelineIndex = i)"
        @open-node="onTimelineOpen"
      />

      <HelpOverlay :open="helpOpen" @close="closeHelp" />

      <div class="bubble-toasts" aria-hidden="true">
        <p v-for="toast in toasts" :key="toast.key" class="bubble-toast">
          <b>{{ toast.name }}</b>
          <span>{{ toast.desc }}</span>
        </p>
      </div>

      <div v-if="showCard" class="bubble-card" role="dialog" aria-labelledby="bubble-card-title">
        <h3 id="bubble-card-title">十颗气泡全拆完</h3>
        <dl class="bubble-card__stats">
          <div><dt>用时</dt><dd>{{ timeText }}</dd></div>
          <div><dt>得分</dt><dd>{{ snap.score }}</dd></div>
          <div><dt>历史最佳</dt><dd>{{ bestText }}</dd></div>
          <div><dt>成就</dt><dd>{{ snap.achievements.length }}/{{ ACHIEVEMENTS.length }}</dd></div>
        </dl>
        <div class="bubble-card__links">
          <a :href="withBase('/resume.pdf')" target="_blank" rel="noreferrer">下载 PDF 简历</a>
          <a href="https://github.com/TbK0ng" target="_blank" rel="noreferrer">GitHub</a>
          <a href="mailto:030228abcdef@gmail.com">邮箱</a>
        </div>
        <button type="button" class="bubble-btn" @click="showCard = false">继续逛</button>
      </div>

      <p class="bubble-hints">
        拖拽环绕 · 滚轮缩放 · 点击分裂 · Tab 选择 · Enter 打开 · A 巡游 · T 时间轴 · G 文字版 · ? 帮助
      </p>

      <p class="sr-only" aria-live="polite">{{ live }}</p>
    </section>
  </div>
</template>
