---
title: myflow · 编码 Agent Harness
description: 把计划、批准、实施、验证归档放进状态文件：myflow 如何让 Agent 的上下文随任务状态有界，而不是随轮次线性增长。
---

# myflow：别让模型靠聊天记录记住任务进度

<div class="lede">任务一长，模型可能记错批准的是哪一版计划，也可能盯着过期的任务信息继续改。myflow 是 Pi 的编码 Agent 扩展：把计划和进度留在文件里，发请求时再从文件里挑出这一轮该看的内容。这里最值得看的是——哪些东西应当由程序记住，哪些才值得交给模型推断。</div>

<div class="tag-group"><span class="tag-group__label">技术栈</span><span class="tag">TypeScript</span><span class="tag">Node.js 24</span><span class="tag">Pi Extension</span><span class="tag">JSONL RPC</span><span class="tag">Git worktree</span><span class="tag">Python</span><span class="tag">GitHub Actions</span></div>

## 它要解决什么

长任务的失败往往不是「模型不会写」，而是「模型记的是旧版本」：

- 批准的是 v1 的计划，改到 v3 之后旧批准还生效；
- 同一个任务文档被注入十轮，上下文里躺着十份过期副本；
- 压缩之后工作流提示丢了，代理不知道自己在流程的哪一步。

这三个问题都不是「提高模型能力」能解决的，它们属于状态管理。myflow 把状态放在文件里，把「这一轮该看什么」交给程序装配。

## 一轮请求里发生了什么

| 时机 | 谁做什么 |
| --- | --- |
| 会话启动 | 主会话读当前任务，提供 `session-context`，有任务时再加 `task-context`；子代理只拿属于它的任务上下文，不拿主会话摘要 |
| 收到新输入 | `input` 初始化这一轮的状态缓存 |
| 请求前 | `before_agent_start` 按缓存给出 `workflow-state` |
| 注入上下文 | `context` 钩子重新找活动任务，把新生成的 `task-context` 与消息里的旧版本比较：内容变了或同类消息有多份，只保留一份新的；任务结束了，旧 `task-context` 一起移除；任务目录或状态变化时刷新 `session-context` |
| 压缩之后 | 重新检查，缺工作流提示才补，不是把所有任务材料再追加一份 |

`buildTaskContext` 的装配顺序是固定的：先按 `prd.md → design.md → implement.md → info.md` 装任务文档，再按角色读经过挑选的文件清单——实现代理读 `implement.jsonl`，检查代理读 `check.jsonl`，主会话和研究代理不读这两份。引用文件按解析后的真实路径去重。

## 三个机制的边界，别混着说

很多人会把「审批 / 并行 / 验证」当成一道权限门，其实它们各自只负责一件事。

::: tip 审批管的是「批准的是哪一版」
`task.py` 按固定顺序对存在的 `prd.md`、`design.md`、`implement.md` 取文件名和原始字节算 SHA-256。`start` 时重算再比对，改了计划旧批准就过不了；正常路径还会检查有没有真实回答过选择题（这是流程门槛，不是权限隔离，显式跳过审批会留下记录）。注意 `info.md` 会注入，但不在审批哈希的三个文件里。
:::

::: tip 并行管的是「谁能改哪里」
子代理共享工作树。能写但没声明有效写范围的代理不能这样并行派发；声明范围的代理在受管写工具上也只准写指定区域。但**路径范围不是锁**，两个代理仍可能抢同一个文件——选择不同输出文件是协作约定，不是强隔离。
:::

::: tip 验证管的是「失败了怎么处理」
检查代理（或显式标记的评审 worker）要完成时，钩子跑配置的验证命令。失败会把输出送回去请求继续修，最多拦两次；达到上限就不再拦。所以这是有上限的修复反馈，不等于「只有全部测试通过才能结束」。
:::

## 预算：注入有多大，边界在哪

单个引用文件、单个任务文档、整份 `task-context` 的默认预算分别是 32 / 64 / 128 KiB，按 UTF-8 字节算。装不下时尽量留截断或省略提示，让代理自己去读磁盘上的权威文件。

**128 KiB 管的是这一份注入，不是完整对话，也不是 token 数。** 上下文从「随轮次线性增长」变成「随任务状态有界」，靠的就是这个约束加上去重替换。

## 证据边界

`extension.test.ts` 有用例覆盖：从旧 PRD 切到新 PRD、把已结束任务从上下文里清掉、压缩后补回工作流提示、验证拦截的次数。`context-injection.test.ts` 检查任务文件的顺序、角色差异和预算。`plan-approval-gate.test.ts` 有一个很直观的例子：先批准、再改 PRD，`start` 必须因为审批过期而拒绝。

这些说明测试在守哪些行为，**不能换算成代码交付成功率**。此页内容来自源码与测试阅读，没有重跑测试、也没有做效果测量。

## 源码入口

| 位置 | 看什么 |
| --- | --- |
| `.pi/extensions/myflow/index.ts:226` | 合并同类消息 |
| `.pi/extensions/myflow/index.ts:356` | 会话与上下文钩子 |
| `.pi/extensions/myflow/index.ts:662` | 验证反馈 |
| `.pi/extensions/myflow/context-injection.ts:29` | 清单分工 |
| `.pi/extensions/myflow/context-injection.ts:303` | 预算与装配 |
| `.myflow/scripts/task.py:362` / `:432` / `:616` | 计划哈希 / 审批状态 / 启动 |
| `.pi/extensions/myflow/subagent.ts:304` | 派发与工作树约束 |

## 可以接着往下学的

两个具体问题：把 PRD 改掉但不重新审批，哪个层负责拒绝？同一个任务文档放了十轮，它为什么不应该有十份？

弄明白以后可以做对照实验：固定任务、模型、工具权限和重试上限，只改变任务上下文的装配方式，分别记录注入字节、首次任务通过、重试次数和人工介入。**先说明怎么判成功，测完再说有没有提升。**

<p style="margin-top:36px"><a href="../index.html">← 回到简历</a></p>
