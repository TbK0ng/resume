<script setup lang="ts">
/**
 * 帮助浮层：一句「这是什么」+ 分组的操作表。
 * 面试官第一次进来最需要的其实就是这块，所以从工具栏与 `?` 都能打开。
 */
import { ref, watch } from 'vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const root = ref<HTMLElement | null>(null)

const GROUPS = [
  {
    title: '视角',
    rows: [
      ['拖拽 / 单指', '环绕旋转'],
      ['滚轮 / 双指捏合', '推近拉远'],
      ['W S D 或方向键', '转视角'],
      ['Q / E', '缩放'],
      ['R', '视角复位'],
    ],
  },
  {
    title: '选择与阅读',
    rows: [
      ['悬停', '浮出这一颗的摘要'],
      ['点击气泡', '分裂展开 / 打开信息'],
      ['Tab · Shift+Tab', '在气泡间切换焦点'],
      ['Enter · Space', '打开焦点气泡'],
      ['Esc · Backspace', '关面板 → 回上一层'],
      ['1 – 6', '直达第 n 个分类'],
    ],
  },
  {
    title: '模式',
    rows: [
      ['A', '自动巡游（任意输入接管）'],
      ['T', '叙事轨道：一条线看完这几年'],
      ['G', '文字版 / 气泡版'],
      ['H', '收起或展开成就清单'],
      ['?', '打开这块说明'],
    ],
  },
] as const

watch(() => props.open, (open) => {
  if (open) root.value?.focus()
}, { flush: 'post' })
</script>

<template>
  <div v-if="open" class="bubble-help" role="dialog" aria-modal="true" aria-labelledby="bubble-help-title">
    <div class="bubble-help__card" tabindex="-1" ref="root" @keydown.esc="emit('close')">
      <header class="bubble-help__head">
        <p class="bubble-help__eyebrow">怎么玩</p>
        <h3 id="bubble-help-title" class="bubble-help__title">这是我用 three.js 写的简历</h3>
        <p class="bubble-help__lede">
          气泡是信息，点开它。一颗大气泡拆成六类，再拆成十颗具体信息；拆完会有彩蛋。
        </p>
        <button type="button" class="bubble-btn bubble-btn--icon" aria-label="关闭" @click="emit('close')">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      <div class="bubble-help__groups">
        <section v-for="group in GROUPS" :key="group.title" class="bubble-help__group">
          <h4>{{ group.title }}</h4>
          <dl>
            <template v-for="row in group.rows" :key="row[0]">
              <dt><kbd>{{ row[0] }}</kbd></dt>
              <dd>{{ row[1] }}</dd>
            </template>
          </dl>
        </section>
      </div>

      <footer class="bubble-help__foot">
        <a href="https://github.com/TbK0ng/resume" target="_blank" rel="noreferrer">看源码</a>
        <button type="button" class="bubble-btn" @click="emit('close')">开始逛</button>
      </footer>
    </div>
  </div>
</template>
