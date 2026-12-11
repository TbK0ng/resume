/**
 * 主题桥：把 CSS 变量（--bx-scene-*、--bx-tone-*）读成 WebGL 能用的颜色。
 * 双主题只有一个真相来源：bubble.css 里的 :root / html.dark 两套变量。
 */

import { TONE_KEYS, type ToneKey } from './data.ts'

export interface SceneTheme {
  /** 皂膜外缘主色 */
  rim: string
  /** 球体中部的填充色 */
  fill: string
  /** 星尘颜色 */
  star: string
  /** 星云颜色 */
  nebula: string
  /** 气泡外晕颜色 */
  glow: string
  /** 6 个分类色，气泡 / 光晕 / 粒子 / eyebrow / 时间轴共用 */
  tones: Record<ToneKey, string>
  /** 浅色主题：加色混合在白底上会消失，场景要换成普通混合 */
  light: boolean
  /** 气泡标签胶囊底：canvas 贴图里的颜色，随主题重绘 */
  labelBg: string
  labelFg: string
  labelBorder: string
}

const FALLBACK: SceneTheme = {
  rim: '#7aa2ff',
  fill: '#8899cc',
  star: '#c9d6ff',
  nebula: '#4a63b8',
  glow: '#6f8cff',
  tones: {
    basic: '#2f7ce0',
    edu: '#0f9f7f',
    skill: '#7b52d6',
    proj: '#d0438c',
    self: '#d98420',
    contact: '#0e8fb8',
  },
  light: false,
  labelBg: 'rgba(9,14,28,0.62)',
  labelFg: '#f8fafc',
  labelBorder: 'rgba(148,163,184,0.28)',
}

function cssVar(root: HTMLElement, name: string, fallback: string): string {
  const value = getComputedStyle(root).getPropertyValue(name).trim()
  return value || fallback
}

export function readTheme(root: HTMLElement = document.documentElement): SceneTheme {
  const tones = { ...FALLBACK.tones }
  for (const key of TONE_KEYS) {
    tones[key] = cssVar(root, `--bx-tone-${key}`, tones[key])
  }
  return {
    rim: cssVar(root, '--bx-scene-rim', FALLBACK.rim),
    fill: cssVar(root, '--bx-scene-fill', FALLBACK.fill),
    star: cssVar(root, '--bx-scene-star', FALLBACK.star),
    nebula: cssVar(root, '--bx-scene-nebula', FALLBACK.nebula),
    glow: cssVar(root, '--bx-scene-glow', FALLBACK.glow),
    tones,
    light: !root.classList.contains('dark'),
    labelBg: cssVar(root, '--bx-label-bg', FALLBACK.labelBg),
    labelFg: cssVar(root, '--bx-label-fg', FALLBACK.labelFg),
    labelBorder: cssVar(root, '--bx-label-border', FALLBACK.labelBorder),
  }
}

/** 监听 <html class> 变化（VitePress 的外观开关 / 系统深色切换），返回取消函数 */
export function watchTheme(
  cb: (theme: SceneTheme) => void,
  root: HTMLElement = document.documentElement
): () => void {
  if (typeof MutationObserver === 'undefined') return () => {}
  const key = (t: SceneTheme) =>
    `${t.light}|${t.rim}|${t.star}|${t.labelBg}|${Object.values(t.tones).join()}`
  let last = key(readTheme(root))
  const observer = new MutationObserver(() => {
    const next = readTheme(root)
    const nextKey = key(next)
    // <html class> 上还挂着 bubble-mode 之类，只有颜色真的变了才重画
    if (nextKey === last) return
    last = nextKey
    cb(next)
  })
  observer.observe(root, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}
