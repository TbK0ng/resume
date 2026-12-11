/**
 * 游戏状态机：纯逻辑，不碰 DOM、不 import three。
 * 可在 Node 里直跑（scripts/check-game.mjs）。
 */

import { CATEGORY_IDS, LEAF_IDS, type BubbleNode } from './data.ts'

export interface Achievement {
  id: string
  name: string
  desc: string
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-breath', name: '初次呼吸', desc: '打开核心气泡' },
  { id: 'know-house', name: '摸清家底', desc: '6 个分类全部展开过' },
  { id: 'combo3', name: '连击 x3', desc: '单个分类内连击达到 3' },
  { id: 'keyboard-ninja', name: '键盘忍者', desc: '至少 10 次打开动作全部由键盘触发' },
  { id: 'speed60', name: '疾风 60 秒', desc: '60 秒内全收集' },
  { id: 'all-collected', name: '全收集', desc: '10 颗信息气泡全部打开' },
  { id: 'timeline', name: '时间旅人', desc: '打开叙事轨道' },
]

/** auto：巡游 / 深链 / 时间轴跳转，既不算键盘也不算鼠标 */
export type OpenVia = 'mouse' | 'key' | 'auto'

export interface GameState {
  startedAt: number | null
  score: number
  /** 当前连击数（同一分类内连续打开的 L2 数量） */
  combo: number
  lastCategoryId: string | null
  collected: string[]
  openedCategories: string[]
  keyboardOpens: number
  mouseOpens: number
  achievements: string[]
  finishedMs: number | null
  bestMs: number | null
  timelineOpened: boolean
}

export interface GameSnapshot extends GameState {
  hudCollapsed: boolean
  elapsedMs: number
  total: number
}

export interface OpenResult {
  collected: boolean
  scoreDelta: number
  combo: number
  unlocked: Achievement[]
  finished: boolean
}

export interface Game {
  open(node: BubbleNode, via: OpenVia): OpenResult
  /** 打开叙事轨道：解锁「时间旅人」 */
  markTimelineOpened(): Achievement[]
  snapshot(): GameSnapshot
  elapsedMs(): number
  isComplete(): boolean
  reset(): void
  setHudCollapsed(collapsed: boolean): void
}

const STORAGE_KEY = 'resume-bubble-v1'

/** 连击倍数上限：单次收集最多 100 × 5 */
export const comboMultiplier = (combo: number): number => Math.min(combo, 5)

function emptyState(): GameState {
  return {
    startedAt: null,
    score: 0,
    combo: 0,
    lastCategoryId: null,
    collected: [],
    openedCategories: [],
    keyboardOpens: 0,
    mouseOpens: 0,
    achievements: [],
    finishedMs: null,
    bestMs: null,
    timelineOpened: false,
  }
}

function defaultStorage(): Storage | null {
  try {
    // 隐私模式 / 禁用 storage 时访问 localStorage 会抛错
    const ls = globalThis.localStorage
    if (!ls) return null
    const probe = '__resume_bubble_probe__'
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return ls
  } catch {
    return null
  }
}

export function createGame(
  opts: { storage?: Storage | null; now?: () => number } = {}
): Game {
  const now = opts.now ?? (() => Date.now())
  const storage = opts.storage === undefined ? defaultStorage() : opts.storage

  let state = emptyState()
  let hudCollapsed = false

  readPersisted()

  function readPersisted() {
    if (!storage) return
    try {
      const raw = storage.getItem(STORAGE_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as {
        achievements?: unknown
        bestMs?: unknown
        hudCollapsed?: unknown
      }
      if (Array.isArray(saved.achievements)) {
        state.achievements = saved.achievements.filter((x): x is string => typeof x === 'string')
      }
      if (typeof saved.bestMs === 'number') state.bestMs = saved.bestMs
      if (typeof saved.hudCollapsed === 'boolean') hudCollapsed = saved.hudCollapsed
    } catch {
      // 存的是坏数据就当没有
    }
  }

  function persist() {
    if (!storage) return
    try {
      storage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          achievements: state.achievements,
          bestMs: state.bestMs,
          hudCollapsed,
        })
      )
    } catch {
      // 写不进去（配额 / 隐私模式）不影响本局游戏
    }
  }

  function elapsedMs(): number {
    if (state.finishedMs !== null) return state.finishedMs
    if (state.startedAt === null) return 0
    return now() - state.startedAt
  }

  function evaluate(): Achievement[] {
    const unlocked: Achievement[] = []
    const has = (id: string) => state.achievements.includes(id)
    const unlock = (id: string) => {
      if (has(id)) return
      const found = ACHIEVEMENTS.find((a) => a.id === id)
      if (!found) return
      state.achievements.push(id)
      unlocked.push(found)
    }

    if (state.openedCategories.includes('hello')) unlock('first-breath')
    if (CATEGORY_IDS.every((id) => state.openedCategories.includes(id))) unlock('know-house')
    if (state.combo >= 3) unlock('combo3')
    if (state.keyboardOpens >= 10 && state.mouseOpens === 0) unlock('keyboard-ninja')
    if (state.finishedMs !== null && state.finishedMs <= 60_000) unlock('speed60')
    if (state.collected.length === LEAF_IDS.length) unlock('all-collected')
    if (state.timelineOpened) unlock('timeline')

    return unlocked
  }

  function open(node: BubbleNode, via: OpenVia): OpenResult {
    if (state.startedAt === null) state.startedAt = now()
    if (via === 'key') state.keyboardOpens += 1
    else if (via === 'mouse') state.mouseOpens += 1

    let collected = false
    let scoreDelta = 0
    const categoryId = node.parentId ?? null

    if (LEAF_IDS.includes(node.id)) {
      // 只算首次打开；重复打开不加分，也不算断连击
      if (!state.collected.includes(node.id)) {
        state.collected.push(node.id)
        collected = true
        if (categoryId !== null && categoryId === state.lastCategoryId) {
          state.combo += 1
        } else {
          state.combo = 1
          state.lastCategoryId = categoryId
        }
        scoreDelta = 100 * comboMultiplier(state.combo)
        state.score += scoreDelta
      }
    } else if (!state.openedCategories.includes(node.id)) {
      state.openedCategories.push(node.id)
    }

    let finished = false
    if (state.finishedMs === null && state.collected.length === LEAF_IDS.length) {
      state.finishedMs = elapsedMs()
      const bonus = 1000 - Math.min(1000, Math.floor(state.finishedMs / 1000) * 10)
      state.score += bonus
      scoreDelta += bonus
      if (state.bestMs === null || state.finishedMs < state.bestMs) {
        state.bestMs = state.finishedMs
      }
      finished = true
    }

    const unlocked = evaluate()
    persist()

    return { collected, scoreDelta, combo: state.combo, unlocked, finished }
  }

  return {
    open,
    markTimelineOpened() {
      if (state.startedAt === null) state.startedAt = now()
      state.timelineOpened = true
      const unlocked = evaluate()
      persist()
      return unlocked
    },
    elapsedMs,
    isComplete: () => state.collected.length === LEAF_IDS.length,
    setHudCollapsed(collapsed) {
      hudCollapsed = collapsed
      persist()
    },
    snapshot(): GameSnapshot {
      return {
        ...state,
        collected: [...state.collected],
        openedCategories: [...state.openedCategories],
        achievements: [...state.achievements],
        hudCollapsed,
        elapsedMs: elapsedMs(),
        total: LEAF_IDS.length,
      }
    },
    reset() {
      // 只清本局，成就与历史最佳跨局保留
      const keepAchievements = [...state.achievements]
      const keepBest = state.bestMs
      state = emptyState()
      state.achievements = keepAchievements
      state.bestMs = keepBest
      persist()
    },
  }
}
