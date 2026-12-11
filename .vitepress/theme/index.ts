import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import ProjectCard from './components/ProjectCard.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('ProjectCard', ProjectCard)
  },
} satisfies Theme
