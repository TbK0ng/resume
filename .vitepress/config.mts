import { defineConfig } from 'vitepress'

/**
 * GitHub Pages 部署路径：
 * - 用户/组织站点（<user>.github.io）在根路径，base 为 '/'
 * - 普通项目站点在 /<repo>/ 下，由 CI 写入 VITEPRESS_BASE
 * 本地开发默认 '/'，所以本地预览不需要关心仓库名。
 */
const base = process.env.VITEPRESS_BASE ?? '/'

const repo = 'https://github.com/TbK0ng'
// 主题里的链接会自动加 base，这里只写站内路径
const pdf = '/resume.pdf'

/**
 * 首屏防闪（FOUC）。
 *
 * 静态 HTML 渲染出来的是文字版首页，气泡宇宙要等客户端 JS 到达、BubbleGame 挂载
 * 之后才出现，中间那一下就是「打开先闪一下文字版」。这里在 <head> 里同步打标记，
 * 首帧就已经是气泡页的底：
 *
 * - 只注入首页；projects/*.html 没有气泡版，不能带这个 class（会藏掉页脚、锁滚动）
 * - 存过「文字版」或没有 WebGL 的访客不打标记，看的还是文字版
 * - 万一 JS 没跑起来（断网、chunk 挂了），8 秒后自动退回文字版，不留空白页
 *
 * 平时是同步执行、不阻塞渲染的几十微秒，换掉一次整页重排的闪屏。
 */
const bootScript = `
(function () {
  var root = document.documentElement
  var mode = null
  try { mode = localStorage.getItem('resume-bubble-mode') } catch (e) {}
  if (mode === 'text') return
  var webgl = false
  try {
    if (document.createElement('canvas').getContext('webgl2')) webgl = true
    if (!webgl) {
      var gl = document.createElement('canvas').getContext('webgl')
      if (gl) {
        webgl = true
        var lose = gl.getExtension('WEBGL_lose_context')
        if (lose) lose.loseContext()
      }
    }
  } catch (e) {}
  if (!webgl) return
  root.classList.add('bubble-mode', 'bubble-booting')
  window.setTimeout(function () {
    if (root.getAttribute('data-bubble-boot') === '1') return
    root.classList.remove('bubble-mode', 'bubble-booting')
  }, 8000)
})()
`

export default defineConfig({
  lang: 'zh-CN',
  title: '曹靖 · 简历',
  description:
    '曹靖的个人简历：Agent 应用开发、上下文工程与 harness、RAG 与原文证据链。',
  base,
  // GitHub Pages 不会把 /foo 映射到 /foo.html，因此统一保留 .html 后缀
  cleanUrls: false,
  lastUpdated: false,
  // README.md 是给仓库看的，不当成站点页面
  srcExclude: ['README.md'],
  transformHead({ pageData }) {
    // 只有首页是气泡页；别的页面注入这行会把正文/页脚藏起来
    return pageData.relativePath === 'index.md' ? [['script', {}, bootScript]] : []
  },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}mark.svg` }],
    // 霞鹜文楷正文字重先预载，避免首屏先用系统字体再跳字
    [
      'link',
      {
        rel: 'preload',
        href: `${base}fonts/lxgwwenkai-regular.woff2`,
        as: 'font',
        type: 'font/woff2',
        crossorigin: '',
      },
    ],
    ['meta', { name: 'theme-color', content: '#2563eb' }],
    ['meta', { name: 'author', content: '曹靖' }],
    ['meta', { property: 'og:type', content: 'profile' }],
    ['meta', { property: 'og:title', content: '曹靖 · 简历' }],
    [
      'meta',
      {
        property: 'og:description',
        content: 'Agent 应用开发 · 上下文工程与 harness · RAG 与原文证据链',
      },
    ],
  ],
  markdown: {
    lineNumbers: false,
  },
  themeConfig: {
    logo: '/mark.svg',
    siteTitle: '曹靖 · 简历',

    nav: [
      { text: '简历', link: '/' },
      {
        text: '项目',
        items: [
          {
            text: 'myflow · 编码 Agent Harness',
            link: '/projects/myflow.html',
          },
          {
            text: 'PAknow · 原文证据链',
            link: '/projects/paknow.html',
          },
        ],
      },
      { text: 'PDF 简历', link: pdf, target: '_blank', rel: 'noreferrer' },
    ],

    sidebar: {
      '/projects/': [
        {
          text: '项目深挖',
          items: [
            {
              text: 'myflow · 编码 Agent Harness',
              link: '/projects/myflow.html',
            },
            { text: 'PAknow · 原文证据链', link: '/projects/paknow.html' },
            { text: '← 回到简历', link: '/' },
          ],
        },
      ],
    },

    outline: { level: [2, 3], label: '本页目录' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '外观',
    externalLinkIcon: true,

    socialLinks: [{ icon: 'github', link: repo }],

    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索', buttonAriaLabel: '搜索' },
          modal: {
            noResultsText: '没有找到结果',
            resetButtonTitle: '清除条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },

    notFound: {
      title: '这个页面不存在',
      quote: '可能是链接过期了，回简历首页看看。',
      linkLabel: '回到首页',
      linkText: '首页',
    },

    footer: {
      message: 'VitePress 构建 · GitHub Pages 部署',
      copyright: '© 2026 曹靖',
    },
  },
})
