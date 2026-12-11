<script setup lang="ts">
/**
 * 气泡宇宙的外壳：canvas 容器、HUD、信息面板、成就、成绩卡、文字版切换。
 * three.js 只在 onMounted 里动态 import，进的是懒加载 chunk，不影响首屏。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { ACHIEVEMENTS, createGame } from '../bubble/game.ts'
import { EGG, type BubbleLink, type BubbleNode } from '../bubble/data.ts'
import type { BubbleScene, SceneEvent } from '../bubble/scene.ts'

type Mode = 'bubble' | 'text'

const MODE_KEY = 'resume-bubble-mode'

function readMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'text' ? 'text' : 'bubble'
  } catch {
    return 'bubble'
  }
}

function writeMode(mode: Mode) {
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // 隐私模式下写不进去，只影响「记住上次选择」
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

const textMode = ref(readMode() === 'text')
// setup 里同步打标记：不然会先闪一下文字版再跳到 3D
if (!textMode.value && typeof document !== 'undefined') {
  document.documentElement.classList.add('bubble-mode')
}

const game = createGame()
const snap = ref(game.snapshot())
const panel = ref<BubbleNode | null>(null)
const panelEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const toasts = ref<{ key: number; name: string; desc: string }[]>([])
const showCard = ref(false)
const live = ref('')
const notice = ref('')
/** 窄屏上成就清单默认收起来，需要时当浮层展开 */
const achOpen = ref(false)
/** 只有鼠标打开的 panel 才抢焦点：键盘用户要留在 canvas 上继续 Tab/Enter */
let panelFocusWanted = false

let scene: BubbleScene | null = null
let hudTimer: number | undefined
let toastSeq = 0

const timeText = computed(() => formatMs(snap.value.finishedMs ?? snap.value.elapsedMs))
const bestText = computed(() =>
  snap.value.bestMs === null ? '—' : formatMs(snap.value.bestMs)
)

function pushToast(achievement: { name: string; desc: string }) {
  const key = ++toastSeq
  toasts.value = [...toasts.value, { key, ...achievement }]
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.key !== key)
  }, 3000)
}

function linkHref(link: BubbleLink) {
  return link.external ? link.href : withBase(link.href)
}

function isBlank(link: BubbleLink) {
  return Boolean(link.external) || link.href.endsWith('.pdf')
}

function closePanel() {
  panel.value = null
  canvasEl.value?.focus()
}

function onSceneEvent(e: SceneEvent) {
  switch (e.type) {
    case 'open': {
      const result = game.open(e.node, e.via)
      snap.value = game.snapshot()
      if (e.node.id !== 'hello') {
        panelFocusWanted = e.via === 'mouse'
        panel.value = e.node
      }
      for (const unlocked of result.unlocked) pushToast(unlocked)
      if (result.finished) {
        showCard.value = true
        scene?.addEgg(EGG)
      }
      const name = e.node.title ?? e.node.label
      live.value = result.collected
        ? `${name}：已收集 ${snap.value.collected.length}/${snap.value.total}，得分 ${snap.value.score}，连击 ${result.combo}`
        : `${name} 已展开`
      break
    }
    case 'collapse':
      panel.value = null
      live.value = e.level === 'L0' ? '回到核心气泡' : '回到分类层'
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
  }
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

async function toggleText() {
  if (!textMode.value) {
    textMode.value = true
    writeMode('text')
    scene?.stop()
    panel.value = null
    showCard.value = false
    document.documentElement.classList.remove('bubble-mode')
    live.value = '已切换到文字版'
    return
  }

  document.documentElement.classList.add('bubble-mode')
  const fresh = !scene
  if (!(await ensureScene())) {
    degrade('这台设备的浏览器没有可用的 WebGL，已留在文字版；内容与打印样式不受影响。')
    return
  }
  notice.value = ''
  textMode.value = false
  writeMode('bubble')
  if (fresh) scene!.start()
  else scene!.resume()
  live.value = '已切换到气泡版'
}

function isNarrow() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
}

function toggleHud() {
  if (isNarrow()) {
    achOpen.value = !achOpen.value
    return
  }
  game.setHudCollapsed(!snap.value.hudCollapsed)
  snap.value = game.snapshot()
}

function resetView() {
  scene?.reset()
}

function onGlobalKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
    return
  }
  const key = e.key.toLowerCase()
  if (key === 'g') {
    e.preventDefault()
    void toggleText()
  } else if (key === 'h') {
    e.preventDefault()
    toggleHud()
  } else if (e.key === 'Escape' && panel.value) {
    e.preventDefault()
    closePanel()
  }
}

watch(panel, async (node) => {
  if (!node || !panelFocusWanted) return
  await nextTick()
  panelEl.value?.focus()
})

onMounted(async () => {
  hudTimer = window.setInterval(() => {
    snap.value = game.snapshot()
  }, 200)
  window.addEventListener('keydown', onGlobalKey)

  if (textMode.value) {
    document.documentElement.classList.remove('bubble-mode')
    return
  }
  if (!hasWebGL()) {
    degrade('这台设备的浏览器没有可用的 WebGL，已自动切到文字版；内容与打印样式不受影响。')
    return
  }
  if (!(await ensureScene())) {
    degrade('3D 场景加载失败，已自动切到文字版；内容与打印样式不受影响。')
    return
  }
  scene!.start()
})

onBeforeUnmount(() => {
  if (hudTimer) window.clearInterval(hudTimer)
  window.removeEventListener('keydown', onGlobalKey)
  scene?.destroy()
  scene = null
  document.documentElement.classList.remove('bubble-mode')
})
</script>

<template>
  <div class="bubble-root">
    <p v-if="notice" class="bubble-notice">{{ notice }}</p>
    <button
      v-if="textMode && !notice"
      type="button"
      class="bubble-float"
      @click="toggleText"
    >
      气泡版 ↑
    </button>

    <section
      class="bubble-stage"
      :class="{ 'hud-off': snap.hudCollapsed, 'ach-open': achOpen }"
    >
      <div class="bubble-bar">
        <button type="button" class="bubble-btn" @click="toggleText">
          {{ textMode ? '气泡版' : '文字版' }}
        </button>
        <button
          type="button"
          class="bubble-btn"
          :aria-pressed="isNarrow() ? achOpen : !snap.hudCollapsed"
          @click="toggleHud"
        >
          {{ (isNarrow() ? achOpen : !snap.hudCollapsed) ? '收起成就' : '成就清单' }}
        </button>
        <button type="button" class="bubble-btn" @click="resetView">重置视角</button>
      </div>

      <canvas
        ref="canvasEl"
        class="bubble-canvas"
        role="application"
        aria-label="简历气泡宇宙：用 Tab 在气泡间切换，Enter 打开，Esc 回退到上一层"
        tabindex="0"
      />

      <div class="bubble-hud">
        <span class="bubble-hud__item"><i>得分</i><b>{{ snap.score }}</b></span>
        <span class="bubble-hud__item"><i>连击</i><b>{{ snap.combo }}</b></span>
        <span class="bubble-hud__item">
          <i>已收集</i><b>{{ snap.collected.length }}/{{ snap.total }}</b>
        </span>
        <span class="bubble-hud__item"><i>用时</i><b>{{ timeText }}</b></span>
      </div>

      <aside class="bubble-ach" aria-label="成就清单">
        <h4 class="bubble-ach__title">成就 {{ snap.achievements.length }}/{{ ACHIEVEMENTS.length }}</h4>
        <ul>
          <li
            v-for="item in ACHIEVEMENTS"
            :key="item.id"
            :class="{ done: snap.achievements.includes(item.id) }"
          >
            <b>{{ item.name }}</b>
            <span>{{ item.desc }}</span>
          </li>
        </ul>
      </aside>

      <p class="bubble-hints">
        拖拽环绕 · 滚轮缩放 · 点击气泡分裂 · Tab 选气泡 · Enter 打开 · Esc 回退 · R 复位 ·
        G 文字版 · H 收起面板
      </p>

      <transition name="bubble-panel">
        <aside
          v-if="panel"
          ref="panelEl"
          class="bubble-panel"
          tabindex="-1"
          aria-labelledby="bubble-panel-title"
        >
          <div class="bubble-panel__head">
            <h3 id="bubble-panel-title" class="bubble-panel__title">
              {{ panel.title ?? panel.label }}
            </h3>
            <span v-if="panel.period" class="bubble-panel__period">{{ panel.period }}</span>
            <button
              type="button"
              class="bubble-panel__close"
              aria-label="关闭"
              @click="closePanel"
            >
              ×
            </button>
          </div>
          <p v-for="(text, i) in panel.body ?? []" :key="i" class="bubble-panel__body">
            {{ text }}
          </p>
          <div v-if="panel.children?.length" class="bubble-panel__tags">
            <span v-for="child in panel.children" :key="child.id" class="bubble-panel__tag">
              {{ child.label }}
            </span>
          </div>
          <ul v-if="panel.points?.length" class="bubble-panel__points">
            <li v-for="(text, i) in panel.points" :key="i">{{ text }}</li>
          </ul>
          <div v-if="panel.tags?.length" class="bubble-panel__tags">
            <span v-for="tag in panel.tags" :key="tag" class="bubble-panel__tag">{{ tag }}</span>
          </div>
          <div v-if="panel.links?.length" class="bubble-panel__links">
            <a
              v-for="link in panel.links"
              :key="link.href"
              :href="linkHref(link)"
              :target="isBlank(link) ? '_blank' : undefined"
              :rel="isBlank(link) ? 'noreferrer' : undefined"
            >
              {{ link.text }}
            </a>
          </div>
        </aside>
      </transition>

      <div class="bubble-toasts" aria-hidden="true">
        <p v-for="toast in toasts" :key="toast.key" class="bubble-toast">
          <b>成就解锁 · {{ toast.name }}</b>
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

      <p class="sr-only" aria-live="polite">{{ live }}</p>
    </section>
  </div>
</template>
