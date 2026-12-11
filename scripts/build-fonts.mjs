#!/usr/bin/env node
/**
 * `npm run fonts` 的入口：找一个装了 fonttools + brotli 的 Python，然后跑
 * scripts/build-fonts.py。
 *
 * 为什么要有这一层：Windows 上 `python` 可能指向没装依赖的那个解释器（uv / py launcher
 * 各管各的）。这里按顺序试几个候选，能 import fontTools 的那个就交给它。
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const candidates = [
  process.env.PYTHON,
  'python',
  'python3',
  'py',
  join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Python', 'Python313', 'python.exe'),
  join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Python', 'Python312', 'python.exe'),
  'C:/Windows/py.exe',
].filter(Boolean)

const SENTINEL = 'fonttools-ok'

function works(cmd) {
  // 只看退出码不可靠（Windows 上 Store 版 python 之类的占位程序可能返回 0），
  // 让候选解释器真的打印一句标记再判断
  const probe = spawnSync(cmd, ['-c', `import fontTools, brotli; print("${SENTINEL}")`], {
    encoding: 'utf8',
  })
  return probe.status === 0 && (probe.stdout ?? '').includes(SENTINEL)
}

const python = candidates.find((cmd) => (cmd.includes('/') || cmd.includes('\\') ? existsSync(cmd) : true) && works(cmd))

if (!python) {
  console.error(
    '没找到装了 fonttools + brotli 的 Python。先装依赖：\n' +
      '    python -m pip install fonttools brotli\n' +
      '然后重试 `npm run fonts`（也可以用 PYTHON 环境变量指定解释器）。'
  )
  process.exit(1)
}

console.log(`使用解释器：${python}`)

const args = ['scripts/build-fonts.py', ...process.argv.slice(2)]
const result = spawnSync(python, args, { stdio: 'inherit' })

if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}
process.exit(result.status ?? 1)
