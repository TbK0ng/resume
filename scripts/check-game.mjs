/**
 * game.ts 自检：Node 原生剥类型直接 import TS。
 * 跑法：npm run check
 */

import assert from 'node:assert/strict'
import { createGame, comboMultiplier, ACHIEVEMENTS } from '../.vitepress/theme/bubble/game.ts'
import { CATEGORIES, LEAF_IDS } from '../.vitepress/theme/bubble/data.ts'

const HELLO = { id: 'hello', label: '曹靖' }
const leaves = CATEGORIES.flatMap((c) => c.children ?? [])
const byId = new Map(leaves.map((n) => [n.id, n]))

function memoryStorage(throwOnWrite = false) {
  const map = new Map()
  return {
    get length() {
      return map.size
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (throwOnWrite) throw new Error('QuotaExceededError')
      map.set(k, String(v))
    },
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  }
}

let clock = 1_000_000
const now = () => clock

const failures = []
function check(name, fn) {
  try {
    fn()
    console.log(`  ok  ${name}`)
  } catch (err) {
    failures.push({ name, err })
  }
}

console.log('game.ts 自检')

check('气泡树：6 个分类 / 10 颗 L2 / parentId 正确', () => {
  assert.equal(CATEGORIES.length, 6)
  assert.equal(LEAF_IDS.length, 10)
  for (const cat of CATEGORIES) {
    for (const child of cat.children ?? []) assert.equal(child.parentId, cat.id)
  }
})

check('连击倍数上限 5', () => {
  assert.equal(comboMultiplier(1), 1)
  assert.equal(comboMultiplier(4), 4)
  assert.equal(comboMultiplier(9), 5)
})

check('首次打开 L2：+100，combo 1', () => {
  const game = createGame({ storage: memoryStorage(), now })
  const r = game.open(byId.get('skill.agent'), 'mouse')
  assert.equal(r.collected, true)
  assert.equal(r.scoreDelta, 100)
  assert.equal(r.combo, 1)
  assert.equal(game.snapshot().score, 100)
  assert.deepEqual(game.snapshot().collected, ['skill.agent'])
})

check('同类连续打开：100 / 200 / 300 / 400', () => {
  const game = createGame({ storage: memoryStorage(), now })
  const deltas = ['skill.agent', 'skill.rag', 'skill.model', 'skill.backend'].map(
    (id) => game.open(byId.get(id), 'mouse').scoreDelta
  )
  assert.deepEqual(deltas, [100, 200, 300, 400])
  assert.equal(game.snapshot().combo, 4)
})

check('切换分类归零为 combo 1', () => {
  const game = createGame({ storage: memoryStorage(), now })
  game.open(byId.get('skill.agent'), 'mouse')
  game.open(byId.get('skill.rag'), 'mouse')
  const r = game.open(byId.get('proj.myflow'), 'mouse')
  assert.equal(r.combo, 1)
  assert.equal(r.scoreDelta, 100)
})

check('重复打开已收集的 L2 不加分、不断连击', () => {
  const game = createGame({ storage: memoryStorage(), now })
  game.open(byId.get('skill.agent'), 'mouse')
  game.open(byId.get('skill.rag'), 'mouse')
  const repeat = game.open(byId.get('skill.agent'), 'mouse')
  assert.equal(repeat.collected, false)
  assert.equal(repeat.scoreDelta, 0)
  assert.equal(repeat.combo, 2)
  const next = game.open(byId.get('skill.model'), 'mouse')
  assert.equal(next.combo, 3)
  assert.equal(next.scoreDelta, 300)
})

check('成就：初次呼吸 / 摸清家底 / 连击 x3', () => {
  const game = createGame({ storage: memoryStorage(), now })
  assert.deepEqual(
    game.open(HELLO, 'mouse').unlocked.map((a) => a.id),
    ['first-breath']
  )
  const all = new Set()
  for (const cat of CATEGORIES) {
    for (const a of game.open(cat, 'mouse').unlocked) all.add(a.id)
  }
  assert.ok(all.has('know-house'))
  game.open(byId.get('skill.agent'), 'mouse')
  game.open(byId.get('skill.rag'), 'mouse')
  const third = game.open(byId.get('skill.model'), 'mouse')
  assert.ok(third.unlocked.some((a) => a.id === 'combo3'))
})

check('键盘忍者：10 次以上且没有鼠标打开', () => {
  const game = createGame({ storage: memoryStorage(), now })
  game.open(HELLO, 'key')
  for (const cat of CATEGORIES) game.open(cat, 'key')
  let unlocked = []
  for (const leaf of leaves.slice(0, 3)) {
    unlocked = game.open(leaf, 'key').unlocked.map((a) => a.id)
  }
  // hello + 6 分类 + 3 L2 = 10 次
  assert.equal(game.snapshot().keyboardOpens, 10)
  assert.equal(game.snapshot().mouseOpens, 0)
  assert.ok(unlocked.includes('keyboard-ninja'))
})

check('只用鼠标拿不到键盘忍者', () => {
  const game = createGame({ storage: memoryStorage(), now })
  game.open(HELLO, 'mouse')
  for (const cat of CATEGORIES) game.open(cat, 'mouse')
  for (const leaf of leaves) game.open(leaf, 'mouse')
  assert.ok(!game.snapshot().achievements.includes('keyboard-ninja'))
})

check('全收集：时间奖励 + bestMs 只在更快时更新', () => {
  const game = createGame({ storage: memoryStorage(), now })
  game.open(HELLO, 'mouse')
  for (const cat of CATEGORIES) game.open(cat, 'mouse')
  const before = game.snapshot().score
  let last
  for (const leaf of leaves) last = game.open(leaf, 'mouse')
  const snap = game.snapshot()
  assert.equal(last.finished, true)
  assert.ok(last.unlocked.some((a) => a.id === 'all-collected'))
  // 0 秒完成 → 最后一颗 +100，时间奖励满 1000
  assert.equal(last.scoreDelta, 1100)
  assert.equal(snap.score - before, 2700)
  assert.equal(snap.finishedMs, 0)
  assert.equal(snap.bestMs, 0)
})

check('60 秒内完成解锁「疾风 60 秒」', () => {
  const game = createGame({ storage: memoryStorage(), now })
  game.open(HELLO, 'mouse')
  for (const cat of CATEGORIES) game.open(cat, 'mouse')
  clock += 30_000
  let unlocked = []
  for (const leaf of leaves) unlocked = game.open(leaf, 'mouse').unlocked.map((a) => a.id)
  assert.ok(unlocked.includes('speed60'))
  assert.equal(game.snapshot().finishedMs, 30_000)
})

check('超过 60 秒不解锁「疾风 60 秒」，时间奖励衰减', () => {
  clock = 2_000_000
  const game = createGame({ storage: memoryStorage(), now })
  game.open(HELLO, 'mouse')
  for (const cat of CATEGORIES) game.open(cat, 'mouse')
  clock += 200_000
  let last
  for (const leaf of leaves) last = game.open(leaf, 'mouse')
  assert.ok(!last.unlocked.some((a) => a.id === 'speed60'))
  // 200 秒 → 时间奖励 1000 - min(1000, 2000) = 0，最后一颗仍 +100
  assert.equal(last.scoreDelta, 100)
  assert.equal(game.snapshot().finishedMs, 200_000)
})

check('持久化：刷新后保留成就与 bestMs，本局分数清空', () => {
  const storage = memoryStorage()
  const game = createGame({ storage, now })
  game.open(HELLO, 'mouse')
  for (const cat of CATEGORIES) game.open(cat, 'mouse')
  for (const leaf of leaves) game.open(leaf, 'mouse')
  game.setHudCollapsed(true)
  const saved = JSON.parse(storage.getItem('resume-bubble-v1'))
  assert.equal(saved.achievements.length, game.snapshot().achievements.length)
  assert.equal(typeof saved.bestMs, 'number')
  assert.equal(saved.hudCollapsed, true)

  const again = createGame({ storage, now })
  const snap = again.snapshot()
  assert.deepEqual(snap.achievements, saved.achievements)
  assert.equal(snap.bestMs, saved.bestMs)
  assert.equal(snap.hudCollapsed, true)
  assert.equal(snap.score, 0)
  assert.deepEqual(snap.collected, [])
  assert.equal(snap.startedAt, null)
})

check('reset 只清本局', () => {
  const game = createGame({ storage: memoryStorage(), now })
  game.open(HELLO, 'mouse')
  const achievements = game.snapshot().achievements
  game.reset()
  const snap = game.snapshot()
  assert.deepEqual(snap.collected, [])
  assert.equal(snap.score, 0)
  assert.deepEqual(snap.achievements, achievements)
})

check('storage 抛错时降级为内存', () => {
  const game = createGame({ storage: memoryStorage(true), now })
  const r = game.open(byId.get('skill.agent'), 'mouse')
  assert.equal(r.scoreDelta, 100)
  assert.equal(game.snapshot().score, 100)
})

check('ACHIEVEMENTS 共 6 条', () => {
  assert.equal(ACHIEVEMENTS.length, 6)
})

if (failures.length) {
  console.error(`\n${failures.length} 条失败：`)
  for (const { name, err } of failures) console.error(`  FAIL  ${name}\n        ${err.message}`)
  process.exitCode = 1
} else {
  console.log('\n全部通过')
}
