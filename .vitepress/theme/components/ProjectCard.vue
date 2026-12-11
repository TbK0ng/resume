<script setup lang="ts">
import { withBase } from 'vitepress'

withDefaults(
  defineProps<{
    /** 内部页面路径，例如 /projects/myflow */
    to: string
    name: string
    desc?: string
    summary?: string
    period?: string
    stack?: string
    points?: string[]
  }>(),
  { points: () => [] }
)
</script>

<template>
  <a class="project-card" :href="withBase(to)">
    <div class="project-card__head">
      <span class="project-card__name">{{ name }}</span>
      <span v-if="desc" class="project-card__desc">{{ desc }}</span>
    </div>
    <p v-if="summary" class="project-card__summary">{{ summary }}</p>
    <ul v-if="points.length" class="points">
      <li v-for="(point, i) in points" :key="i">{{ point }}</li>
    </ul>
    <div class="project-card__foot">
      <span v-if="period">{{ period }}</span>
      <span v-if="stack">{{ stack }}</span>
      <span class="project-card__more">实现细节 →</span>
    </div>
  </a>
</template>
