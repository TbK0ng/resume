/**
 * 深链：`#/skill.agent` ↔ ['skill', 'agent']。
 * 纯函数、不碰 DOM、不 import three，可在 Node 里直跑（scripts/check-game.mjs）。
 */

import { CATEGORIES, LEAF_IDS, nodeById, type BubbleNode } from './data.ts'

/** '#/skill.agent' / '#skill.agent' / '/skill.agent' → ['skill','agent']；空串 → [] */
export function parseHash(hash: string): string[] {
  const raw = hash.replace(/^#/, '').replace(/^\/+/, '').trim()
  if (!raw) return []
  return raw
    .split('/')
    .filter(Boolean)
    .flatMap((segment) => segment.split('.').filter(Boolean))
    .map((part) => {
      try {
        return decodeURIComponent(part)
      } catch {
        return part
      }
    })
}

/** ['skill','agent'] → '#/skill.agent'；[] → ''（表示回到无深链的首页） */
export function hashFor(path: string[]): string {
  const ids = path.filter(Boolean)
  return ids.length ? `#/${ids.join('.')}` : ''
}

/** 'skill.agent' → ['skill','agent'] */
export function nodePath(id: string): string[] {
  return id.split('.').filter(Boolean)
}

/**
 * 路径是否指向真实存在的层级：[] / ['skill'] / ['skill','agent']。
 * 注意 hash 里的两段（分类 + 叶子简称）要拼回节点 id：'skill' + 'agent' → 'skill.agent'。
 * 其余（含多一层、不存在的 id）一律非法，调用方忽略并清掉 hash。
 */
export function isValidPath(path: string[]): boolean {
  if (path.length === 0) return true
  if (path.length > 2) return false
  const cat = CATEGORIES.find((c) => c.id === path[0])
  if (!cat) return false
  if (path.length === 1) return true
  const leafId = `${path[0]}.${path[1]}`
  return LEAF_IDS.includes(leafId) && (cat.children ?? []).some((n) => n.id === leafId)
}

/** ['skill','agent'] → 'skill.agent'；['skill'] → 'skill' */
function fullId(path: string[]): string {
  return path.length > 1 ? `${path[0]}.${path[1]}` : path[0]
}

/** 路径末端的节点，用于恢复面板与标题；非法路径返回 null */
export function resolvePath(path: string[]): BubbleNode | null {
  if (!isValidPath(path) || path.length === 0) return null
  return nodeById(fullId(path)) ?? null
}

/** 面包屑：`曹靖 › 专业技能 › Agent 工程` 的标签序列 */
export function crumbsFor(path: string[]): { id: string; label: string }[] {
  const out = [{ id: 'hello', label: '曹靖' }]
  if (!isValidPath(path)) return out
  for (let i = 1; i <= path.length; i++) {
    const node = nodeById(fullId(path.slice(0, i)))
    if (node) out.push({ id: node.id, label: node.label })
  }
  return out
}

/**
 * scene.openPath 要的是完整节点 id：['skill', 'skill.rag']。
 * hash 里是两段简称（['skill','rag']），这里做一次归一化，别让 scene 认识 hash 格式。
 */
export function scenePath(path: string[]): string[] {
  if (path.length > 1) return [path[0], `${path[0]}.${path[1]}`]
  return path.slice(0, 1)
}
