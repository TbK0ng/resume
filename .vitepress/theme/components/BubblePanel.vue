<script setup lang="ts">
/**
 * 信息面板：三段式（eyebrow · 标题/时间 · 正文/要点/链接）+ 动作行。
 * 移动端变底部抽屉（把手 + 下滑关闭）。只上抛事件，不碰 scene / game。
 */
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { TONES, type BubbleLink, type BubbleNode } from '../bubble/data.ts'

const props = defineProps<{
  node: BubbleNode
  narrow: boolean
  deepLink: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'hide-egg'): void
  (e: 'copy', payload: { text: string; label: string }): void
}>()

const root = ref<HTMLElement | null>(null)
defineExpose({ focus: () => root.value?.focus() })

const eyebrow = computed(() => {
  const tone = props.node.tone ? TONES[props.node.tone]?.label : null
  return props.node.eyebrow ?? tone ?? null
})

const toneKey = computed(() => props.node.tone ?? 'basic')

function href(link: BubbleLink) {
  return link.external ? link.href : withBase(link.href)
}

function isNewTab(link: BubbleLink) {
  return Boolean(link.external) || link.href.endsWith('.pdf')
}

/** 联系方式节点：把 mailto / tel 拆出来单独做复制按钮 */
const email = computed(() => props.node.links?.find((l) => l.href.startsWith('mailto:'))?.href.slice(7))
const phone = computed(() => props.node.links?.find((l) => l.href.startsWith('tel:'))?.href.slice(4))

/** 移动端下滑关闭 */
let startY = 0
let dragging = false
const dragY = ref(0)

function onPointerDown(e: PointerEvent) {
  if (!props.narrow) return
  dragging = true
  startY = e.clientY
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!dragging) return
  const dy = e.clientY - startY
  if (dy > 0) dragY.value = dy
}

function onPointerUp() {
  if (!dragging) return
  dragging = false
  if (dragY.value > 80) emit('close')
  dragY.value = 0
}

const sheetStyle = computed(() =>
  props.narrow && dragY.value ? { transform: `translateY(${dragY.value}px)` } : undefined
)
</script>

<template>
  <aside
    ref="root"
    class="bubble-panel"
    :class="{ 'bubble-panel--sheet': narrow }"
    :data-tone="toneKey"
    :style="sheetStyle"
    tabindex="-1"
    aria-labelledby="bubble-panel-title"
  >
    <div
      v-if="narrow"
      class="bubble-panel__grip"
      aria-hidden="true"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <span />
    </div>

    <header class="bubble-panel__head">
      <p v-if="eyebrow" class="bubble-panel__eyebrow">
        <i class="bubble-panel__dot" aria-hidden="true" />{{ eyebrow }}
      </p>
      <button type="button" class="bubble-panel__close" aria-label="关闭" @click="emit('close')">
        ×
      </button>
      <h3 id="bubble-panel-title" class="bubble-panel__title">{{ node.title ?? node.label }}</h3>
      <p v-if="node.period" class="bubble-panel__period">{{ node.period }}</p>
    </header>

    <div class="bubble-panel__scroll">
      <p v-for="(text, i) in node.body ?? []" :key="`b${i}`" class="bubble-panel__body">
        {{ text }}
      </p>

      <div v-if="node.tags?.length" class="bubble-panel__tags">
        <span v-for="tag in node.tags" :key="tag" class="bubble-panel__tag">{{ tag }}</span>
      </div>

      <ol v-if="node.points?.length" class="bubble-panel__points">
        <li v-for="(text, i) in node.points" :key="`p${i}`">{{ text }}</li>
      </ol>

      <div v-if="node.children?.length" class="bubble-panel__tags">
        <span v-for="child in node.children" :key="child.id" class="bubble-panel__tag is-soft">
          {{ child.label }}
        </span>
      </div>

      <div v-if="node.links?.length" class="bubble-panel__links">
        <a
          v-for="link in node.links"
          :key="link.href"
          :href="href(link)"
          :target="isNewTab(link) ? '_blank' : undefined"
          :rel="isNewTab(link) ? 'noreferrer' : undefined"
        >
          {{ link.text }}
        </a>
      </div>
    </div>

    <footer class="bubble-panel__actions">
      <button v-if="node.id === 'egg'" type="button" class="bubble-btn bubble-btn--ghost" @click="emit('hide-egg')">
        隐藏彩蛋
      </button>
      <button
        v-else
        type="button"
        class="bubble-btn bubble-btn--ghost"
        @click="emit('copy', { text: deepLink, label: '深链' })"
      >
        复制链接
      </button>
      <button
        v-if="email"
        type="button"
        class="bubble-btn bubble-btn--ghost"
        @click="emit('copy', { text: email, label: '邮箱' })"
      >
        复制邮箱
      </button>
      <button
        v-if="phone"
        type="button"
        class="bubble-btn bubble-btn--ghost"
        @click="emit('copy', { text: phone, label: '电话' })"
      >
        复制电话
      </button>
      <span class="bubble-panel__esc">Esc 返回</span>
    </footer>
  </aside>
</template>
