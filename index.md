---
layout: home

hero:
  name: 曹靖
  text: Agent 应用开发 · 上下文工程与证据链
  tagline: 哈尔滨工业大学 · 电子信息（专硕，2.5 年制）｜2028 届 · 硕士在读 ｜ 求职意向：Agent 应用开发工程师（日常实习）｜ 杭州 / 上海 / 深圳
  image:
    src: /avatar.svg
    alt: 曹靖
  actions:
    - theme: brand
      text: 下载 PDF 简历
      link: /resume.pdf
      target: _blank
      rel: noreferrer
    - theme: alt
      text: myflow 项目
      link: /projects/myflow.html
    - theme: alt
      text: PAknow 项目
      link: /projects/paknow.html

features:
  - icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="3" width="6" height="6" rx="1.5"/><rect x="9" y="15" width="6" height="6" rx="1.5"/><path d="M6 9v3h12V9"/><path d="M12 12v3"/></svg>'
    title: Agent 工程
    details: 熟悉 Agent 上下文工程与 harness 机制，包括工具调用、上下文管理与工作流编排的工程落地。
    link: /projects/myflow
    linkText: myflow 的实现
  - icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H18a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6.5A1.5 1.5 0 0 1 5 19.5z"/><path d="M9 7.5h6M9 11h4"/><circle cx="15.5" cy="16" r="2.4"/><path d="M17.3 17.8 19 19.5"/></svg>'
    title: RAG 与证据链
    details: BGE-M3 + BM25 混合召回、RRF 融合、交叉编码器重排、父子段落切块；Advanced / Agentic RAG 的查询规划与多轮检索。
    link: /projects/paknow
    linkText: PAknow 的实现
  - icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2.5"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3"/></svg>'
    title: 模型部署与微调
    details: llama.cpp（kvmem 分支）本地部署 qwen 3.8 27B 日常使用；本地跑文生图 / 视频 / 音频模型；微调农业大模型天工开悟二代。
  - icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l8-4 8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 17l8 4 8-4"/></svg>'
    title: 后端与工程化
    details: Linux 8 年使用经验；Python / Go（go-zero）/ TypeScript（Next.js 全栈）；FastAPI、Pydantic v2、SQLite / Qdrant；Docker、GitHub Actions、Git worktree。
---

<div class="resume">

## 基本信息

<div class="chip-row"><span class="chip">Agent 应用开发工程师 · 日常实习</span><span class="chip">随时到岗</span><span class="chip">每周 5 天</span><span class="chip">可实习 6 个月以上</span><span class="chip">杭州 / 上海 / 深圳</span><span class="chip">英语 CET-6</span></div>

## 教育背景

<div class="timeline">
<div class="timeline__item"><div class="timeline__head"><span class="timeline__title">哈尔滨工业大学 · 电子信息（专硕，2.5 年制）</span><span class="timeline__date">2025.09 – 2028.03</span></div><div class="timeline__desc">硕士在读，2028 届。方向围绕大模型应用工程：Agent 编排、检索与评测。</div></div>
<div class="timeline__item"><div class="timeline__head"><span class="timeline__title">哈尔滨工业大学 · 计算机科学与技术（本科）</span><span class="timeline__date">2021.09 – 2025.06</span></div><div class="timeline__desc">计算机系统、网络与工程基础；期间开始长期使用 Linux 与开源工具链。</div></div>
</div>

## 专业技能

<h3>Agent 工程</h3>
<div class="tag-group"><span class="tag-group__label">关注点</span><span class="tag">上下文工程</span><span class="tag">harness 机制</span><span class="tag">工具调用</span><span class="tag">状态与生命周期钩子</span><span class="tag">工作流编排</span><span class="tag">子代理分工</span></div>
<p>把「模型记住什么」当成一个工程问题：哪些内容应该由程序落盘、按需装配，哪些才值得交给模型推断；审批、并行写范围、验证反馈各自负责什么边界。</p>

<h3>RAG 与证据链</h3>
<div class="tag-group"><span class="tag-group__label">关注点</span><span class="tag">BGE-M3 + BM25 混合召回</span><span class="tag">RRF 融合</span><span class="tag">交叉编码器重排</span><span class="tag">父子段落切块</span><span class="tag">查询规划</span><span class="tag">证据门禁</span></div>
<p>Advanced RAG / Agentic RAG 的查询规划与多轮检索优化；关注「检索排名、证据完整、结论正确」是三件不同的事，评测时分别度量。</p>

<h3>模型部署与微调</h3>
<div class="tag-group"><span class="tag-group__label">实践</span><span class="tag">llama.cpp（kvmem 分支）</span><span class="tag">qwen 3.8 27B 本地部署</span><span class="tag">文生图 / 视频 / 音频本地推理</span><span class="tag">天工开悟二代微调</span></div>
<p>在本地跑得动、调得通：既做日常使用的推理部署，也做过面向具体领域的微调。</p>

<h3>后端与工程化</h3>
<div class="tag-group"><span class="tag-group__label">语言</span><span class="tag">Python</span><span class="tag">Go</span><span class="tag">TypeScript</span><span class="tag">Node.js</span></div>
<div class="tag-group"><span class="tag-group__label">框架与存储</span><span class="tag">FastAPI</span><span class="tag">Pydantic v2</span><span class="tag">Next.js</span><span class="tag">go-zero</span><span class="tag">SQLite / SQLAlchemy</span><span class="tag">Qdrant</span></div>
<div class="tag-group"><span class="tag-group__label">基建</span><span class="tag">Linux</span><span class="tag">Docker</span><span class="tag">GitHub Actions CI</span><span class="tag">Git worktree</span><span class="tag">Pi / Codex</span></div>

## 项目经历

<ProjectCard
  to="/projects/myflow.html"
  name="myflow"
  desc="基于上下文状态机的编码 Agent Harness · 独立设计与开发"
  period="2026.10 – 至今"
  stack="TypeScript · Node.js 24 · Pi Extension · JSONL RPC · Git worktree"
  summary="部分模型在复杂任务上会上下文腐烂：忘掉批准的是哪一版计划，或者盯着过期任务继续改。myflow 把计划、批准、实施、验证、归档做成状态文件里的状态机，每轮只注入这一轮该看的上下文。"
  :points="[
    '上下文工程：用文件同步状态，按生命周期钩子注入任务上下文；同类消息去重替换而不是追加，上下文从「随轮次线性增长」变成「随任务状态有界」。',
    '状态机即 checkpoint：待办、已归档与验收记录落在状态文件里，压缩或重启后按文件重建，不靠模型记住进度。',
    '审批绑定计划字节：对 prd / design / implement 取哈希，改了计划旧批准自动失效；验证失败的反馈有次数上限。'
  ]"
/>

<ProjectCard
  to="/projects/paknow.html"
  name="PAknow"
  desc="价格行为学（PA）复盘软件中的原文证据链 · 独立设计与开发"
  period="2026.10 – 至今"
  stack="Python 3.14 · FastAPI · Pydantic v2 · SQLite · Qdrant · BGE-M3 · BM25"
  summary="LLM 讲行情常常「看起来合理」却引不出原文、顺手编一个价位。PAknow 先用规则筛出关键位候选，再用书籍原文证据约束模型复核，并随行情逐根回放；模型可以否决或给出条件式方案。"
  :points="[
    '检索精准原文：PDF / EPUB 切父子段落，父块保留限定从句；SQLite 回读原文与出处，Qdrant 只做可重建的派生索引，索引与语料 SHA-256 绑定。',
    '多角度提问与融合：策略图动态构建 prompt，按「支持 / 反证 / 确认」规划问题，逐问题语义 + BM25 召回后 RRF 融合，回读原文统一重排。',
    '证据门禁：反证按不同失效机制分配，避免近似问题挤掉独立证据；缺角色就展示缺口，不把排名第一当成证据齐。'
  ]"
/>

<p>两个页面的实现细节、测试在守什么、以及哪些结论有实测支撑、哪些没有，分别写在
<a href="./projects/myflow.html">myflow 深挖</a>和 <a href="./projects/paknow.html">PAknow 深挖</a>里。</p>

## 自我评价

<ul class="points">
<li><strong>判断力强，责任心强</strong>：擅长多角度评估，甄选最佳方案完成任务。</li>
<li><strong>注重综合能力</strong>：技术之外，能弄清楚项目 / 用户真正要的是什么。</li>
<li><strong>学习能力强</strong>：对 Agent 开发与使用有持续投入，每日关注开源社区，对各种产品和模型有自己的使用心得，能快速掌握新技术并落到项目里。</li>
<li><strong>沟通与协作</strong>：日常用 AI 帮自己和朋友解决生活中的繁杂问题、分享好用的工具；担任过软件工程项目的组长。</li>
</ul>

## 联系方式

<div class="contact-row">
<span class="contact-row__item"><span class="contact-row__label">电话</span><a href="tel:+8619804300413">198 0430 0413</a></span>
<span class="contact-row__item"><span class="contact-row__label">邮箱</span><a href="mailto:030228abcdef@gmail.com">030228abcdef@gmail.com</a></span>
<span class="contact-row__item"><span class="contact-row__label">GitHub</span><a href="https://github.com/TbK0ng" target="_blank" rel="noreferrer">github.com/TbK0ng</a></span>
</div>

</div>

<ClientOnly>
  <BubbleGame />
</ClientOnly>
