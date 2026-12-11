<script setup lang="ts">
/**
 * 顶部工具栏 + 面包屑 + 进度环 + 计数。
 * 只做展示与事件上抛，不碰 scene / game。
 */
import { computed, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { ACHIEVEMENTS, type GameSnapshot } from '../bubble/game.ts'
import { TONES } from '../bubble/data.ts'

const props = defineProps<{
  snapshot: GameSnapshot
  timeText: string
  bestText: string
  crumbs: { id: string; label: string }[]
  level: 'L0' | 'L1' | 'L2'
  textMode: boolean
  tourOn: boolean
  timelineOn: boolean
  achOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle-text'): void
  (e: 'open-help'): void
  (e: 'toggle-tour'): void
  (e: 'toggle-timeline'): void
  (e: 'reset'): void
  (e: 'toggle-ach'): void
  (e: 'crumb', id: string): void
}>()

const SEGMENTS = 10
const RADIUS = 17
const CIRC = 2 * Math.PI * RADIUS

const collected = computed(() => props.snapshot.collected.length)
const total = computed(() => props.snapshot.total || SEGMENTS)
const segLen = computed(() => (CIRC / SEGMENTS) * 0.72)
const gapLen = computed(() => CIRC - segLen.value)

/** 数字变化时弹一下：给 <b> 换一次 key 让 CSS 动画重放 */
const scoreKey = ref(0)
const comboKey = ref(0)
watch(() => props.snapshot.score, (a, b) => {
  if (a !== b) scoreKey.value++
})
watch(() => props.snapshot.combo, (a, b) => {
  if (a !== b) comboKey.value++
})

const toneOf = (id: string) =>
  (TONES as Record<string, { short: string } | undefined>)[id]?.short ?? id

const levelText = computed(() =>
  props.level === 'L0' ? '核心层' : props.level === 'L1' ? '分类层' : '信息层'
)

const pdfHref = withBase('/resume.pdf')
</script>

<template>
  <header class="bubble-top">
    <nav class="bubble-crumb" aria-label="当前层级">
      <template v-for="(crumb, i) in crumbs" :key="crumb.id">
        <span v-if="i" class="bubble-crumb__sep" aria-hidden="true">›</span>
        <button
          v-if="i < crumbs.length - 1"
          type="button"
          class="bubble-crumb__item"
          @click="emit('crumb', crumb.id)"
        >
          {{ crumb.label }}
        </button>
        <span v-else class="bubble-crumb__item is-current" aria-current="page">
          {{ crumb.label }}
        </span>
      </template>
    </nav>

    <div class="bubble-actions">
      <button
        type="button"
        class="bubble-btn bubble-btn--icon"
        :aria-pressed="tourOn"
        :title="tourOn ? '停止巡游' : '自动巡游（A）'"
        @click="emit('toggle-tour')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path v-if="!tourOn" d="M10 8.6 15.4 12 10 15.4Z" />
          <path v-else d="M9.5 9.5h5v5h-5z" />
        </svg>
        <span class="sr-only">{{ tourOn ? '停止巡游' : '自动巡游' }}</span>
      </button>

      <button
        type="button"
        class="bubble-btn bubble-btn--icon"
        :aria-pressed="timelineOn"
        title="叙事轨道（T）"
        @click="emit('toggle-timeline')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 17h16" />
          <circle cx="7" cy="17" r="1.8" />
          <circle cx="12" cy="17" r="1.8" />
          <circle cx="17" cy="17" r="1.8" />
          <path d="M7 13V8.5M12 13V6M17 13V9.5" />
        </svg>
        <span class="sr-only">叙事轨道</span>
      </button>

      <button
        type="button"
        class="bubble-btn bubble-btn--icon"
        title="重置视角（R）"
        @click="emit('reset')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 12a7.5 7.5 0 1 1 2.4 5.5" />
          <path d="M4.5 8.5V13H9" />
        </svg>
        <span class="sr-only">重置视角</span>
      </button>

      <button
        type="button"
        class="bubble-btn bubble-btn--icon"
        title="操作说明（?）"
        @click="emit('open-help')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.4 9.2a2.7 2.7 0 1 1 3.4 3.5c-.7.3-.8.8-.8 1.6" />
          <circle cx="12" cy="17.4" r=".6" fill="currentColor" stroke="none" />
        </svg>
        <span class="sr-only">操作说明</span>
      </button>

      <span class="bubble-actions__rule" aria-hidden="true" />

      <button type="button" class="bubble-btn bubble-btn--text" @click="emit('toggle-text')">
        {{ textMode ? '气泡版' : '文字版' }}
      </button>

      <a class="bubble-btn bubble-btn--text" :href="pdfHref" target="_blank" rel="noreferrer">
        简历 PDF
      </a>

      <a
        class="bubble-btn bubble-btn--icon"
        href="https://github.com/TbK0ng"
        target="_blank"
        rel="noreferrer"
        title="GitHub"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 19c-4 1.3-4-2.2-5.5-2.8M15 21v-3.6c0-1 .1-1.4-.5-2 2.4-.3 4.6-1.2 4.6-5.2a4 4 0 0 0-1.1-2.8 3.7 3.7 0 0 0-.1-2.8s-1.1-.3-3.4 1.2a8.4 8.4 0 0 0-4.4 0C5.3 3.3 4.2 3.6 4.2 3.6a3.7 3.7 0 0 0-.1 2.8A4 4 0 0 0 3 9.2c0 4 2.2 4.9 4.6 5.2-.6.6-.6 1.2-.5 2V21" />
        </svg>
        <span class="sr-only">GitHub</span>
      </a>
    </div>
  </header>

  <div class="bubble-hud">
    <div class="bubble-ring" :title="`已探索 ${collected}/${total}`">
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <g transform="rotate(-90 22 22)">
          <circle
            v-for="i in SEGMENTS"
            :key="i"
            cx="22"
            cy="22"
            :r="RADIUS"
            class="bubble-ring__seg"
            :class="{ 'is-on': i <= collected }"
            :stroke-dasharray="`${segLen} ${gapLen}`"
            :stroke-dashoffset="-((i - 1) * CIRC) / SEGMENTS"
          />
        </g>
      </svg>
      <span class="bubble-ring__label">
        <b>{{ collected }}</b><i>/{{ total }}</i>
      </span>
    </div>

    <div class="bubble-hud__meta">
      <p class="bubble-hud__line">
        <span class="bubble-hud__key">已探索</span>
        <span class="bubble-hud__val">{{ collected }}/{{ total }}</span>
        <span class="bubble-hud__sep" aria-hidden="true">·</span>
        <span class="bubble-hud__key">得分</span>
        <b :key="scoreKey" class="bubble-hud__val bubble-pop">{{ snapshot.score }}</b>
        <span class="bubble-hud__sep" aria-hidden="true">·</span>
        <span class="bubble-hud__key">连击</span>
        <b :key="`c${comboKey}`" class="bubble-hud__val bubble-pop">{{ snapshot.combo }}</b>
      </p>
      <p class="bubble-hud__line bubble-hud__line--dim">
        <span class="bubble-hud__key">用时</span>
        <span class="bubble-hud__val">{{ timeText }}</span>
        <span class="bubble-hud__sep" aria-hidden="true">·</span>
        <span class="bubble-hud__key">最佳</span>
        <span class="bubble-hud__val">{{ bestText }}</span>
        <span class="bubble-hud__sep" aria-hidden="true">·</span>
        <span class="bubble-hud__level">{{ levelText }}</span>
      </p>
    </div>

    <button
      type="button"
      class="bubble-btn bubble-btn--chip"
      :aria-expanded="achOpen"
      @click="emit('toggle-ach')"
    >
      成就 {{ snapshot.achievements.length }}/{{ ACHIEVEMENTS.length }}
    </button>
  </div>

  <aside class="bubble-ach" :class="{ 'is-open': achOpen }" aria-label="成就清单">
    <h4 class="bubble-ach__title">
      成就 {{ snapshot.achievements.length }}/{{ ACHIEVEMENTS.length }}
    </h4>
    <ul>
      <li
        v-for="item in ACHIEVEMENTS"
        :key="item.id"
        :class="{ done: snapshot.achievements.includes(item.id) }"
      >
        <b>{{ item.name }}</b>
        <span>{{ item.desc }}</span>
      </li>
    </ul>
  </aside>
</template>
