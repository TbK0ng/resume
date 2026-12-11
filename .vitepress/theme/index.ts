import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import ProjectCard from './components/ProjectCard.vue'
import BubbleGame from './components/BubbleGame.vue'
import './custom.css'
import './bubble.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('ProjectCard', ProjectCard)
    app.component('BubbleGame', BubbleGame)
  },
} satisfies Theme
