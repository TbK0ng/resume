<script setup lang="ts">
/**
 * 叙事轨道（T）：把教育 / 项目拉成一条可导航时间轴。
 * 用 DOM 而不是 3D —— 时间轴要的是「读」，3D 里做轨道的可读性与维护成本都不划算。
 */
import { computed, onMounted, ref, watch } from 'vue'
import type { TimelineItem } from '../bubble/data.ts'

const props = defineProps<{
  items: TimelineItem[]
  initialIndex: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', index: number): void
  (e: 'open-node', id: string): void
}>()

const root = ref<HTMLElement | null>(null)
const nodeRefs = ref<HTMLButtonElement[]>([])
const index = ref(Math.min(Math.max(props.initialIndex, 0), props.items.length - 1))

const current = computed(() => props.items[index.value])

function go(delta: number) {
  const next = (index.value + delta + props.items.length) % props.items.length
  index.value = next
  focusNode(next)
}

function focusNode(i = index.value) {
  nodeRefs.value[i]?.focus()
}

watch(index, (i) => emit('select', i))

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    e.preventDefault()
    go(1)
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    e.preventDefault()
    go(-1)
  } else if ((e.key === 'Enter' || e.key === ' ') && nodeRefs.value.includes(e.target as HTMLButtonElement)) {
    e.preventDefault()
    if (current.value?.nodeId) emit('open-node', current.value.nodeId)
  } else if (e.key === 'Escape' || e.key.toLowerCase() === 't') {
    e.preventDefault()
    emit('close')
  }
}

onMounted(() => {
  root.value?.focus()
  focusNode()
})
</script>

<template>
  <section
    ref="root"
    class="bubble-timeline"
    tabindex="-1"
    role="dialog"
    aria-modal="true"
    aria-label="叙事轨道"
    @keydown="onKeydown"
  >
    <header class="bubble-timeline__head">
      <p class="bubble-timeline__eyebrow">叙事轨道 · {{ items.length }} 个节点</p>
      <h3 class="bubble-timeline__title">一条线看完这几年</h3>
      <button
        type="button"
        class="bubble-btn bubble-btn--icon"
        aria-label="回到气泡宇宙"
        @click="emit('close')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </header>

    <nav class="bubble-timeline__rail" aria-label="时间节点">
      <span class="bubble-timeline__line" aria-hidden="true" />
      <button
        v-for="(item, i) in items"
        :key="item.id"
        :ref="(el) => (nodeRefs[i] = el as HTMLButtonElement)"
        type="button"
        class="bubble-timeline__node"
        :class="{ 'is-active': i === index, 'is-past': i < index }"
        :data-tone="item.tone"
        :aria-current="i === index ? 'step' : undefined"
        @click="index = i"
      >
        <span class="bubble-timeline__dot" aria-hidden="true" />
        <span class="bubble-timeline__date">{{ item.date }}</span>
      </button>
    </nav>

    <article class="bubble-timeline__card" :data-tone="current?.tone">
      <p class="bubble-timeline__date-lg">{{ current?.date }}</p>
      <h4 class="bubble-timeline__card-title">{{ current?.title }}</h4>
      <p class="bubble-timeline__detail">{{ current?.detail }}</p>
      <div class="bubble-timeline__actions">
        <button
          v-if="current?.nodeId"
          type="button"
          class="bubble-btn"
          @click="emit('open-node', current.nodeId)"
        >
          在气泡里打开 →
        </button>
        <span class="bubble-timeline__hint">← → 切换节点 · Enter 打开 · Esc 回到气泡宇宙</span>
      </div>
    </article>
  </section>
</template>
