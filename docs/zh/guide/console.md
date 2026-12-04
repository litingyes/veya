---
title: 控制台
description: 读取实时 session、时间线、组件、Agent 上下文和信号。
---

# 控制台

Veya 应用会打开三个可见窗口：

- **人类产品窗口**：待开发页面，使用默认 profile。这是人使用的页面。
- **Agent 产品窗口**：同一页面，使用独立的持久 profile（`persist:veya-agent`）。Agent 操作默认落在这里。
- **控制台**：某一个 session 的只读视图。

应用还保留一个隐藏的参考窗口供 `veya_visual` 使用。参考窗口使用独立的内存 profile，不会出现在 session 选择器里，也从不注册 session。

控制台给人看闭环用。顶部有 **Target** 输入框：填入 URL 并按 **Open**，两个产品窗口都会加载它。首次启动后顶部还会显示安装好的 `veya` 路径。除此之外它是只读面板：操作由 Agent 通过 MCP 发起，或者走 HTTP command API。顶部的 Session 选择器决定面板跟随哪个 session；默认跟随人类 session，也可以切到 Agent session。控制台使用 shadcn/ui 的 Nova 预设：neutral 配色、Inter 与 Lucide，深色主题。

## 面板

| 面板          | 显示内容                                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Session       | 选中 session 的 mode、路由、runtime 与 CDP 通道状态、viewport 和事件数。                                                                |
| Timeline      | 最近 12 个事件，新的在前，带事件类型和 trace id。                                                                                       |
| Components    | 运行时上报的根组件列表，显示 `name` 或 `type` 以及 `source:line`；黑盒页面改为显示限量的页面轮廓。`no source` 表示构建没有标注该组件。  |
| Agent context | `veya_context` 返回的同一份 `ContextDocument`：cursor、UTF-8 预算、omitted 计数、失败信号、带源码的组件、状态、diagnostics 和最近事件。 |
| Signals       | 来自该简报的当前失败信号，带严重级别、规则、摘要和修复提示。                                                                            |
| Reference     | 最近一次完成的 `veya_visual` 比较：匹配/差异/错误、每个 target 的状态与源码及 expected → actual、token 变化和截图链接。                 |

控制台每秒轮询一次 hub。它跟随选中的 session，默认是最新的人类 session；选择器可以切到 Agent session。控制台比产品慢最多一秒是正常的。轮询简报不会消耗或使 Agent 的上下文 cursor 失效。

## 读一个 session

1. **Session** 显示 mode，以及存在哪一层证据：`black-box`（只有 CDP）或 `white-box`（runtime + CDP）。没有运行时的页面也是 session；此时 Components 面板显示页面轮廓。
2. **Timeline** 告诉你发生了什么。在选中的产品窗口里点击一个控件，看 `interaction.started` 到达，随后同一 trace 里出现请求或 `state.changed`。
3. **Components** 告诉你页面如何描述自己。源码位置是构建标注出来的文件和行号。黑盒模式下这个面板显示 DOM 轮廓。显示 `no source` 时，先按 [R008](/zh/guide/signals) 处理，不要猜。
4. **Agent context** 就是 `veya_context` 返回的同一份文档，不是另一份摘要。可以在这里确认 Agent 实际会读到什么、用了多少字节、哪些内容被省略。
5. **Signals** 来自这份简报。面板显示没有确定性 finding，表示规则通过，不表示产品一定没问题。需要新的 probe 时，带 viewport 调用 `veya_signals`；它会调整拥有该 session 的窗口。
6. **Reference** 显示该 session 最近一次完成的 `veya_visual` 比较。面板只读：带参考 URL 调用 `veya_visual` 才会刷新。加载失败不会替换上一次完成的报告；面板继续显示旧比较及其时间。

## Session 与刷新

桌面宿主为每个产品窗口创建一个 session，并在刷新和导航之间保持它：URL 和 route 会变化，session 继续存在。没有宿主的页面（普通浏览器标签）用自己的 id 创建 session；同一 URL 且同一 mode 出现更新的 session 时，hub 把旧 session 标记为 `replacedBy`，并把 `session.replaced` 写入新 session。人类窗口和 Agent 窗口可以显示同一个 URL，不会互相替换。控制台跟随选中的 session，默认是人类 session。

因此在某一个窗口刷新，只会为那个窗口开始新的时间线，另一个窗口的 session 仍在。如果需要旧证据，在刷新前按 session id 查询，或者保留 `.veya/` 下的 JSONL 存储。

## CDP 与 DevTools

产品窗口同时通过 Chrome DevTools Protocol 驱动：截图、输入分发、几何、无障碍名称和 viewport 探测。在产品窗口打开 DevTools 可能会把那个窗口的 debugger session 从应用手里拿走。截图和 probe 使用拥有选中 session 的窗口。

这时运行时提供的页面证据仍会继续流动，但依赖 CDP 的操作可能失败。客户端会在下一次命令时重新 attach；如果截图或 viewport 探测失败，关闭 DevTools 后重试。v0.1 不会在控制台里单独显示 `cdp.detached` 事件，所以把 CDP 失败当作操作提示，而不是时间线条目。

## 应该在哪里操作

- 用 [MCP 工具](/zh/guide/mcp)检查、追踪、评估、与参考页面比较、截图、执行、运行场景和导航。不传 `sessionId` 时默认操作最新的 Agent session，所以导航不会动人类窗口。
- 客户端不支持 MCP 时，用 HTTP command 端点：

```bash
curl -s http://127.0.0.1:7317/v1/sessions/<sessionId>/commands \
  -H 'content-type: application/json' \
  -d '{"command":{"kind":"click","target":"project.create"}}'
```

控制台会在下一次轮询时显示这些操作的结果。

## 下一步

- [信号](/zh/guide/signals)
- [面向 Agent 的 MCP](/zh/guide/mcp)
- [故障排查](/zh/guide/troubleshooting)
