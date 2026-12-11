# 曹靖 · 个人简历网站

用 VitePress 静态生成，通过 GitHub Actions 自动部署到 GitHub Pages。
所有内容都来自 `../` 目录下的资料：`简历.pdf`、`JD-抖音Agent开发-A243620.md`、`项目档案/*.md`。

## 本地开发

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 产物在 .vitepress/dist
npm run preview    # 预览构建结果
```

## 改内容看哪里

| 想改什么 | 文件 |
| --- | --- |
| 首页：姓名、一句话介绍、技能卡片、教育、技能、项目、自我评价、联系方式 | `index.md` |
| myflow 项目深挖页 | `projects/myflow.md` |
| PAknow 项目深挖页 | `projects/paknow.md` |
| 导航栏、侧边栏、页脚、搜索、SEO | `.vitepress/config.mts` |
| 配色、卡片、时间线、打印样式 | `.vitepress/theme/custom.css` |
| 项目卡片组件 | `.vitepress/theme/components/ProjectCard.vue` |
| 图标与头像 | `public/mark.svg`、`public/avatar.svg` |
| 下载的 PDF | `public/resume.pdf` |

`index.md` 的 frontmatter 里 `hero` 是首屏，`features` 是四张技能卡；正文用 HTML 块加语义类名（`.timeline`、`.tag-group`、`.chip-row`、`.where`），样式都在 `custom.css`。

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
