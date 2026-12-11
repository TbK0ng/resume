/**
 * 气泡宇宙的唯一内容来源。
 * 文案一条条对应 index.md（文字版），改简历内容时这两处要一起改：
 * index.md 决定文字版/打印/爬虫看到的东西，这里决定 3D 气泡、信息面板与时间轴里的东西。
 */

export interface BubbleLink {
  text: string
  href: string
  /** 站外链接（mailto / tel / GitHub），不经过 withBase */
  external?: boolean
}

/** 6 个分类色相。CSS 里的 --bx-tone-* 与这里的键一一对应，气泡/光晕/粒子/eyebrow/时间轴共用 */
export type ToneKey = 'basic' | 'edu' | 'skill' | 'proj' | 'self' | 'contact'

export const TONES: Record<ToneKey, { label: string; short: string }> = {
  basic: { label: '基本信息', short: '基本' },
  edu: { label: '教育背景', short: '教育' },
  skill: { label: '专业技能', short: '技能' },
  proj: { label: '项目经历', short: '项目' },
  self: { label: '自我评价', short: '评价' },
  contact: { label: '联系方式', short: '联系' },
}

export const TONE_KEYS = Object.keys(TONES) as ToneKey[]

export interface BubbleNode {
  /** 稳定 id，收集、深链与 localStorage 都靠它 */
  id: string
  /** 所属分类 id，由 CATEGORIES 构建时补上，用于连击判定 */
  parentId?: string
  /** 气泡里显示的短标签 */
  label: string
  /** 气泡里的副标签，如 `03 · 技能`；也用作面板的 eyebrow 前缀 */
  eyebrow?: string
  /** 悬停时浮出的一行摘要 */
  hoverHint?: string
  title?: string
  period?: string
  body?: string[]
  tags?: string[]
  points?: string[]
  links?: BubbleLink[]
  tone?: ToneKey
  size?: 'lg' | 'md' | 'sm'
  children?: BubbleNode[]
}

/** L0：核心气泡，点开分裂成 6 个分类 */
export const HELLO: BubbleNode = {
  id: 'hello',
  label: '曹靖',
  title: '曹靖',
  eyebrow: '简历',
  hoverHint: '点我，拆开这份简历',
  tone: 'basic',
  size: 'lg',
  body: [
    'Agent 应用开发 · 上下文工程与证据链',
    '哈尔滨工业大学 · 电子信息（专硕，2.5 年制）｜2028 届 · 硕士在读',
    '求职意向：Agent 应用开发工程师（日常实习）｜杭州 / 上海 / 深圳',
  ],
  links: [
    { text: '下载 PDF 简历', href: '/resume.pdf' },
    { text: 'myflow 项目', href: '/projects/myflow.html' },
    { text: 'PAknow 项目', href: '/projects/paknow.html' },
  ],
}

const SKILL_AGENT: BubbleNode = {
  id: 'skill.agent',
  label: 'Agent 工程',
  title: 'Agent 工程',
  hoverHint: '把「模型记住什么」当工程问题',
  tags: [
    '上下文工程',
    'harness 机制',
    '工具调用',
    '状态与生命周期钩子',
    '工作流编排',
    '子代理分工',
  ],
  body: [
    '把「模型记住什么」当成一个工程问题：哪些内容应该由程序落盘、按需装配，哪些才值得交给模型推断；审批、并行写范围、验证反馈各自负责什么边界。',
  ],
}

const SKILL_RAG: BubbleNode = {
  id: 'skill.rag',
  label: 'RAG 与证据链',
  title: 'RAG 与证据链',
  hoverHint: '排名、证据完整、结论正确是三件事',
  tags: [
    'BGE-M3 + BM25 混合召回',
    'RRF 融合',
    '交叉编码器重排',
    '父子段落切块',
    '查询规划',
    '证据门禁',
  ],
  body: [
    'Advanced RAG / Agentic RAG 的查询规划与多轮检索优化；关注「检索排名、证据完整、结论正确」是三件不同的事，评测时分别度量。',
  ],
}

const SKILL_MODEL: BubbleNode = {
  id: 'skill.model',
  label: '模型部署与微调',
  title: '模型部署与微调',
  hoverHint: '本地跑得动、调得通',
  tags: [
    'llama.cpp（kvmem 分支）',
    'qwen 3.8 27B 本地部署',
    '文生图 / 视频 / 音频本地推理',
    '天工开悟二代微调',
  ],
  body: ['在本地跑得动、调得通：既做日常使用的推理部署，也做过面向具体领域的微调。'],
}

const SKILL_BACKEND: BubbleNode = {
  id: 'skill.backend',
  label: '后端与工程化',
  title: '后端与工程化',
  hoverHint: 'Linux 8 年 · 全栈落地',
  tags: [
    'Python',
    'Go',
    'TypeScript',
    'Node.js',
    'FastAPI',
    'Pydantic v2',
    'Next.js',
    'go-zero',
    'SQLite / SQLAlchemy',
    'Qdrant',
    'Linux',
    'Docker',
    'GitHub Actions CI',
    'Git worktree',
    'Pi / Codex',
  ],
  body: [
    'Linux 8 年使用经验；Python / Go（go-zero）/ TypeScript（Next.js 全栈）；FastAPI、Pydantic v2、SQLite / Qdrant；Docker、GitHub Actions、Git worktree。',
  ],
}

const RAW_CATEGORIES: BubbleNode[] = [
  {
    id: 'basic',
    label: '基本信息',
    title: '基本信息',
    hoverHint: '岗位 · 到岗 · 城市',
    body: ['哈尔滨工业大学 · 电子信息（专硕，2.5 年制）｜2028 届 · 硕士在读'],
    children: [
      {
        id: 'basic.role',
        label: '求职意向',
        title: '求职意向与到岗信息',
        hoverHint: 'Agent 开发实习 · 随时到岗',
        tags: [
          'Agent 应用开发工程师 · 日常实习',
          '随时到岗',
          '每周 5 天',
          '可实习 6 个月以上',
          '杭州 / 上海 / 深圳',
          '英语 CET-6',
        ],
      },
    ],
  },
  {
    id: 'edu',
    label: '教育背景',
    title: '教育背景',
    hoverHint: '哈工大本科 + 硕士',
    children: [
      {
        id: 'edu.timeline',
        label: '教育时间线',
        title: '教育背景',
        hoverHint: '2021.09 本科 → 2028.03 硕士',
        points: [
          '哈尔滨工业大学 · 电子信息（专硕，2.5 年制）｜2025.09 – 2028.03：硕士在读，2028 届。方向围绕大模型应用工程：Agent 编排、检索与评测。',
          '哈尔滨工业大学 · 计算机科学与技术（本科）｜2021.09 – 2025.06：计算机系统、网络与工程基础；期间开始长期使用 Linux 与开源工具链。',
        ],
      },
    ],
  },
  {
    id: 'skill',
    label: '专业技能',
    title: '专业技能',
    hoverHint: '四块工程能力',
    children: [SKILL_AGENT, SKILL_RAG, SKILL_MODEL, SKILL_BACKEND],
  },
  {
    id: 'proj',
    label: '项目经历',
    title: '项目经历',
    hoverHint: '两个自己设计并实现的项目',
    children: [
      {
        id: 'proj.myflow',
        label: 'myflow',
        title: 'myflow',
        hoverHint: '上下文状态机的 Agent Harness',
        period: '2026.10 – 至今',
        body: [
          '基于上下文状态机的编码 Agent Harness · 独立设计与开发',
          'TypeScript · Node.js 24 · Pi Extension · JSONL RPC · Git worktree',
          '部分模型在复杂任务上会上下文腐烂：忘掉批准的是哪一版计划，或者盯着过期任务继续改。myflow 把计划、批准、实施、验证、归档做成状态文件里的状态机，每轮只注入这一轮该看的上下文。',
        ],
        points: [
          '上下文工程：用文件同步状态，按生命周期钩子注入任务上下文；同类消息去重替换而不是追加，上下文从「随轮次线性增长」变成「随任务状态有界」。',
          '状态机即 checkpoint：待办、已归档与验收记录落在状态文件里，压缩或重启后按文件重建，不靠模型记住进度。',
          '审批绑定计划字节：对 prd / design / implement 取哈希，改了计划旧批准自动失效；验证失败的反馈有次数上限。',
        ],
        links: [{ text: 'myflow 深挖 →', href: '/projects/myflow.html' }],
      },
      {
        id: 'proj.paknow',
        label: 'PAknow',
        title: 'PAknow',
        hoverHint: '原文证据约束模型复核',
        period: '2026.10 – 至今',
        body: [
          '价格行为学（PA）复盘软件中的原文证据链 · 独立设计与开发',
          'Python 3.14 · FastAPI · Pydantic v2 · SQLite · Qdrant · BGE-M3 · BM25',
          'LLM 讲行情常常「看起来合理」却引不出原文、顺手编一个价位。PAknow 先用规则筛出关键位候选，再用书籍原文证据约束模型复核，并随行情逐根回放；模型可以否决或给出条件式方案。',
        ],
        points: [
          '检索精准原文：PDF / EPUB 切父子段落，父块保留限定从句；SQLite 回读原文与出处，Qdrant 只做可重建的派生索引，索引与语料 SHA-256 绑定。',
          '多角度提问与融合：策略图动态构建 prompt，按「支持 / 反证 / 确认」规划问题，逐问题语义 + BM25 召回后 RRF 融合，回读原文统一重排。',
          '证据门禁：反证按不同失效机制分配，避免近似问题挤掉独立证据；缺角色就展示缺口，不把排名第一当成证据齐。',
        ],
        links: [{ text: 'PAknow 深挖 →', href: '/projects/paknow.html' }],
      },
    ],
  },
  {
    id: 'self',
    label: '自我评价',
    title: '自我评价',
    hoverHint: '判断力 · 学习 · 沟通',
    children: [
      {
        id: 'self.review',
        label: '四条评价',
        title: '自我评价',
        hoverHint: '四条，来自实际项目',
        points: [
          '判断力强，责任心强：擅长多角度评估，甄选最佳方案完成任务。',
          '注重综合能力：技术之外，能弄清楚项目 / 用户真正要的是什么。',
          '学习能力强：对 Agent 开发与使用有持续投入，每日关注开源社区，对各种产品和模型有自己的使用心得，能快速掌握新技术并落到项目里。',
          '沟通与协作：日常用 AI 帮自己和朋友解决生活中的繁杂问题、分享好用的工具；担任过软件工程项目的组长。',
        ],
      },
    ],
  },
  {
    id: 'contact',
    label: '联系方式',
    title: '联系方式',
    hoverHint: '电话 / 邮箱 / GitHub',
    children: [
      {
        id: 'contact.me',
        label: '联系方式',
        title: '联系方式',
        hoverHint: '直接联系我',
        links: [
          { text: '198 0430 0413', href: 'tel:+8619804300413', external: true },
          { text: '030228abcdef@gmail.com', href: 'mailto:030228abcdef@gmail.com', external: true },
          { text: 'github.com/TbK0ng', href: 'https://github.com/TbK0ng', external: true },
          { text: '下载 PDF 简历', href: '/resume.pdf' },
        ],
      },
    ],
  },
]

const pad2 = (n: number) => String(n).padStart(2, '0')

/** L1：6 个分类气泡，children 是 L2 */
export const CATEGORIES: BubbleNode[] = RAW_CATEGORIES.map((cat, i) => {
  cat.tone = TONE_KEYS[i]
  cat.size = 'md'
  cat.eyebrow = pad2(i + 1)
  for (const child of cat.children ?? []) {
    child.parentId = cat.id
    child.tone = cat.tone
    child.size = child.size ?? 'sm'
    child.eyebrow = `${pad2(i + 1)} · ${TONES[cat.tone].short}`
  }
  return cat
})

/** 10 个 L2 id，进度环与完成判定都从这里算，不手抄 */
export const LEAF_IDS: string[] = CATEGORIES.flatMap((c) => (c.children ?? []).map((n) => n.id))

export const CATEGORY_IDS: string[] = CATEGORIES.map((c) => c.id)

const ALL_NODES: BubbleNode[] = [HELLO, ...CATEGORIES, ...CATEGORIES.flatMap((c) => c.children ?? [])]

export function nodeById(id: string): BubbleNode | undefined {
  return ALL_NODES.find((n) => n.id === id)
}

/** `01 · 基本信息`，面板 eyebrow 用；找不到分类时返回 undefined */
export function eyebrowFor(node: BubbleNode): string | undefined {
  const catId = node.parentId ?? (CATEGORIES.some((c) => c.id === node.id) ? node.id : null)
  if (!catId) return undefined
  const index = CATEGORIES.findIndex((c) => c.id === catId)
  if (index < 0) return undefined
  const tone = CATEGORIES[index].tone ?? 'basic'
  return `${pad2(index + 1)} · ${TONES[tone].label}`
}

/** 全收集后出现的彩蛋 */
export const EGG: BubbleNode = {
  id: 'egg',
  label: '彩蛋',
  title: '彩蛋 · 十颗气泡全拆完',
  eyebrow: '彩蛋',
  hoverHint: '我还能聊点什么',
  size: 'md',
  tone: 'proj',
  body: ['十颗气泡都拆完了。想聊 Agent 工程、原文证据链，或者直接约个面试，随时联系。'],
  links: [
    { text: '下载 PDF 简历', href: '/resume.pdf' },
    { text: 'GitHub', href: 'https://github.com/TbK0ng', external: true },
    { text: '邮箱', href: 'mailto:030228abcdef@gmail.com', external: true },
  ],
}

export interface TimelineItem {
  id: string
  date: string
  title: string
  detail: string
  /** 有对应气泡时，卡片里可以直接跳回那颗气泡 */
  nodeId?: string
  tone: ToneKey
}

/** 叙事轨道（T 键）：教育 / 项目 / 现在，一条可导航的时间线 */
export const TIMELINE: TimelineItem[] = [
  {
    id: 'bachelor',
    date: '2021.09',
    title: '哈工大 · 计算机科学与技术（本科）',
    detail: '计算机系统、网络与工程基础；期间开始长期使用 Linux 与开源工具链。',
    tone: 'edu',
  },
  {
    id: 'master',
    date: '2025.09',
    title: '哈工大 · 电子信息（专硕，2.5 年制）',
    detail: '硕士在读，2028 届。方向围绕大模型应用工程：Agent 编排、检索与评测。',
    tone: 'edu',
  },
  {
    id: 'myflow',
    date: '2026.10',
    title: 'myflow · 上下文状态机的 Agent Harness',
    detail:
      '独立设计并实现：计划、批准、实施、验证、归档做成状态文件里的状态机，每轮只注入这一轮该看的上下文。',
    nodeId: 'proj.myflow',
    tone: 'proj',
  },
  {
    id: 'paknow',
    date: '2026.10',
    title: 'PAknow · 原文证据链',
    detail: '先规则筛出关键位候选，再用书籍原文证据约束模型复核，并随行情逐根回放。',
    nodeId: 'proj.paknow',
    tone: 'proj',
  },
  {
    id: 'now',
    date: '2026.12',
    title: '现在 · 求职中',
    detail: '寻找 Agent 应用开发日常实习：杭州 / 上海 / 深圳，随时到岗。',
    nodeId: 'contact.me',
    tone: 'contact',
  },
]
