# 曹靖 · 个人简历网站

用 VitePress 静态生成，通过 GitHub Actions 自动部署到 GitHub Pages。
所有内容都来自 `../` 目录下的资料：`简历.pdf`、`JD-抖音Agent开发-A243620.md`、`项目档案/*.md`。

## 本地开发

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 产物在 .vitepress/dist
npm run preview    # 预览构建结果，每次重新构建后重启预览服务
npm run check      # 气泡宇宙的纯逻辑自检（Node 直接跑 bubble/game.ts）
```

## 气泡宇宙（首页）

首页默认是一个 three.js 的气泡宇宙：中间一颗大气泡是「曹靖」，点开分裂成 6 个分类气泡，
再点分裂成装了具体信息的小气泡；全收集后有彩蛋和成绩卡。深浅两种主题都做了。

| 操作 | 作用 |
| --- | --- |
| 拖拽 / 单指拖动 | 环绕视角 |
| 滚轮 / 双指捏合 / `Q` `E` | 缩放 |
| 悬停 | 高亮气泡，浮出这一颗的摘要 |
| 点击气泡 | 分裂展开 / 打开信息面板 |
| `W S D` `↑ ↓ ← →` | 转视角 |
| `Tab` / `Shift+Tab` | 在气泡间切换焦点 |
| `Enter` / `Space` | 打开焦点气泡 |
| `Esc` / `Backspace` | 关面板 → 回上一层 |
| `1` – `6` | 直达第 n 个分类 |
| `A` | 自动巡游（任意输入即接管） |
| `T` | 叙事轨道：本科 → 硕士 → 两个项目 → 现在 |
| `?` | 操作说明浮层 |
| `R` | 视角复位 |
| `G` | 切文字版 / 切回气泡版 |
| `H` | 收起或展开成就清单 |

- 游戏层：计时、连击（同类连续打开，倍数上限 5）、得分、7 条成就；
  成就与历史最佳用时存在 `localStorage` 的 `resume-bubble-v1`。全收集后，可从成绩卡或彩蛋面板隐藏本轮彩蛋，成绩和成就会保留。
- **深链**：`/resume/#/skill.rag` 这类链接会直接展开到那颗气泡并打开面板，
  `document.title` 也跟着变；面板底部有「复制链接」。
- **双主题**：颜色全部走 `bubble.css` 里的 `--bx-*` token，深色在 `html.dark`，
  浅色在 `:root`；切主题时 3D 用 `theme.ts` 读同一套变量，不需要刷新页面。
- `npm run check` 跑纯逻辑自检（计分、连击、成就、持久化降级、深链 hash 解析、时间轴数据），
  不需要浏览器。
- **想永久回到纯文字版**：按 `G` 切一次文字版即可（选择记在
  `localStorage['resume-bubble-mode']`），或执行
  `localStorage.removeItem('resume-bubble-mode')` 后刷新；就算关掉 JS，
  页面里的正文（`index.md` 渲染结果）和打印样式也都还在。
- three.js 只在首页**动态 import**，属于懒加载 chunk；`projects/*.html` 与文字版首屏不受影响。
- 无 WebGL 的设备会自动退回文字版并提示一行，不留空白。

## 改内容看哪里

| 想改什么 | 文件 |
| --- | --- |
| 首页：姓名、一句话介绍、技能卡片、教育、技能、项目、自我评价、联系方式 | `index.md` |
| 气泡里的信息（分类、技能、项目要点、联系方式、彩蛋、时间轴） | `.vitepress/theme/bubble/data.ts` |
| 气泡玩法与计分规则（连击、成就、计时） | `.vitepress/theme/bubble/game.ts` |
| 三维场景（气泡材质、星尘、分裂动画、相机、拾取、巡游、键位） | `.vitepress/theme/bubble/scene.ts` |
| 深浅双主题色板 / WebGL 用色（`--bx-*`） | `.vitepress/theme/bubble.css` |
| 主题桥（CSS 变量 → WebGL 颜色） | `.vitepress/theme/bubble/theme.ts` |
| 深链 hash 解析 / 面包屑 | `.vitepress/theme/bubble/router.ts` |
| 编排层（开场、引导、模式切换、按键总控） | `.vitepress/theme/components/BubbleGame.vue` |
| 工具栏 / 进度环 / 面包屑 | `.vitepress/theme/components/BubbleHud.vue` |
| 信息面板（三段式 + 复制 + 移动端抽屉） | `.vitepress/theme/components/BubblePanel.vue` |
| 叙事轨道（`T`） | `.vitepress/theme/components/TimelineTrack.vue` |
| 帮助浮层（`?`） | `.vitepress/theme/components/HelpOverlay.vue` |
| myflow 项目深挖页 | `projects/myflow.md` |
| PAknow 项目深挖页 | `projects/paknow.md` |
| 导航栏、侧边栏、页脚、搜索、SEO | `.vitepress/config.mts` |
| 配色、卡片、时间线、打印样式 | `.vitepress/theme/custom.css` |
| 项目卡片组件 | `.vitepress/theme/components/ProjectCard.vue` |
| 图标与头像 | `public/mark.svg`、`public/avatar.svg` |
| 字体（霞鹜文楷子集） | `public/fonts/*.woff2`，由 `scripts/build-fonts.py` 生成 |
| 下载的 PDF | `public/resume.pdf` |

`index.md` 的 frontmatter 里 `hero` 是首屏，`features` 是四张技能卡；正文用 HTML 块加语义类名（`.timeline`、`.tag-group`、`.chip-row`、`.where`），样式都在 `custom.css`。

## 字体：霞鹜文楷（LXGW WenKai）

站点用的是你本机装的 **霞鹜文楷**，通过 `@font-face` 自带字体提供，不依赖访客装没装。
原版 Regular / Medium 每个 TTF 约 24.7 MB，直接上 Pages 没法用，所以只保留页面真正用到的字符：

```bash
npm run fonts         # 重新切子集，输出到 public/fonts/
npm run fonts:check    # 只检查子集是否过期（改了文案忘了切时会提示）
```

- 来源：`C:\Windows\Fonts\LXGWWenKai-Regular.ttf` / `-Medium.ttf` / `LXGWWenKaiMono-Regular.ttf`
  （换目录用 `LXGW_DIR=...` 覆盖；换解释器用 `PYTHON=...`）
- 依赖：`python -m pip install fonttools brotli`。`npm run fonts` 会自动找一个装好依赖的 Python。
- 结果：74 MB 的字体 → 3 个文件共约 500 KB。
- 字重：原版只有 Light / Regular / Medium，没有 Bold。Medium 被声明成 `font-weight: 500 700`，
  所以标题走 Medium，而不是浏览器合成的伪粗体。
- **加了大段新文案后要再跑一次 `npm run fonts`**，否则新出现的字会回退到系统字体（不会白屏，只是字形不一致）。
- 授权：SIL OFL 1.1，允许子集化后用于网页字体；许可证全文在 `LICENSE-LXGW-WenKai.txt`，
  构建时一起拷到 `public/fonts/OFL.txt`。

## 部署到 GitHub Pages

1. 新建仓库（例如 `resume`），把本目录推上去：

```bash
git remote add origin https://github.com/<你的用户名>/resume.git
git push -u origin main
```

2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。

之后每次推 `main`，`.github/workflows/deploy.yml` 会自动构建并发布：

- 仓库名是 `<user>.github.io` → 站点在 `https://<user>.github.io/`（base 为 `/`）
- 其它仓库名（如 `resume`）→ 站点在 `https://<user>.github.io/resume/`（base 为 `/resume/`，工作流会自己算）

工作流用 `VITEPRESS_BASE` 环境变量传 base；本地不设就是 `/`。

## 两个提醒

- **手机号是公开可见的**：首页「联系方式」里有手机号，页面在公网可被爬虫抓取。只想留邮箱就把 `index.md` 里那一条 `<a href="tel:...">` 删掉。
- **链接带 `.html` 后缀**是故意的：GitHub Pages 不会把 `/foo` 映射到 `/foo.html`，所以 `config.mts` 里 `cleanUrls: false`，站内链接统一写 `.html`。加新页面时记得同步。

## 打印成 PDF

浏览器直接 `Ctrl/Cmd + P`：样式表已经把导航、侧边栏、按钮在打印时隐藏，正文按简历版式输出（`@media print` 段）。
