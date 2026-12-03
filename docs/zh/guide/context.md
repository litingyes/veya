---
title: 上下文简报
description: 读取一份紧凑、带预算、带源码位置的运行界面简报，以及自上次读取以来的变化。
---

# 上下文简报

`veya_context` 是 Agent 应该首先发起的读取。它返回运行界面的一个小型投影，而不是完整 snapshot：带证据的失败信号、带源码位置的组件、业务状态、diagnostics、最近事件，以及一份明确的“没放进去什么”的清单。

简报不够用时，再用 [`veya_inspect`](/zh/guide/mcp#veya-inspect)：它返回完整组件树、bounds、props 和全部 diagnostics 条目。

::: tip 先读简报，再要细节
简报的设计目标是读起来便宜、重复读也便宜。完整 snapshot 是逃生口，不是默认值。
:::

## baseline 与 diff

不带 `since` 时，`veya_context` 返回 **baseline**：当前简报。带上一次响应里的 `cursor` 时，返回 **diff**：只包含自该 cursor 以来发生的变化。两种文档都会带当前失败信号。

```json
{
  "tool": "veya_context",
  "arguments": {}
}
```

```json
{
  "tool": "veya_context",
  "arguments": { "since": "ctx_7" }
}
```

baseline 的 `baseline` 是 `true`，带 `components`、`state`、`diagnostics` 和 `events`。diff 的 `baseline` 是 `false`，带 `since`，以及 `changes.components`、`changes.state` 和 `changes.events`。

不传 `sessionId` 时，`veya_context` 读取最新的 Agent session；读取人类窗口时传人类 session 的 id。`page.mode` 会报告文档来自哪个窗口。

## 文档里有什么

| 字段                 | baseline | diff    | 含义                                                                                        |
| -------------------- | -------- | ------- | ------------------------------------------------------------------------------------------- |
| `cursor`             | 有       | 有      | 下一次调用要传回的 cursor。                                                                 |
| `generatedAt`        | 有       | 有      | 简报编译时间。                                                                              |
| `baseline`           | `true`   | `false` | 当前是哪种文档。                                                                            |
| `baselineReason`     | 可选     | 无      | 传入 cursor 找不到时为 `cursor_unavailable`。                                               |
| `since`              | 无       | 有      | 你传入的 cursor。                                                                           |
| `budget`             | 有       | 有      | `maxBytes`、`usedBytes` 和 `truncated`。                                                    |
| `page`               | 有       | 有      | snapshot 时间、URL、route、标题、mode、viewport、通道状态，以及最后一次 probe 的 viewport。 |
| `signals`            | 有       | 有      | 当前失败信号及其证据。                                                                      |
| `capabilities`       | 有       | 有      | `evidence`（`black-box`/`white-box`）以及哪些证据 section 存在。                            |
| `outline`            | 有       | 无      | 没有运行时时仍然存在的、限量的页面轮廓。                                                    |
| `components`         | 有       | 无      | 扁平、前序的组件轮廓，带 `parentId` 和 `source`。                                           |
| `state`              | 有       | 无      | 业务状态，以顶层 state id 为粒度打包。                                                      |
| `diagnostics`        | 有       | 无      | 计数器、失败与慢请求、错误和性能数据。                                                      |
| `events`             | 有       | 无      | 最近事件摘要。                                                                              |
| `changes.components` | 无       | 有      | `added`、`removed` 和 `changed` 组件。                                                      |
| `changes.state`      | 无       | 有      | `{ path, previous, current }` 条目。                                                        |
| `changes.events`     | 无       | 有      | 自 `since` 以来的事件摘要。                                                                 |
| `omitted`            | 有       | 有      | 各 section 被省略的候选数量。                                                               |
| `next`               | 有       | 有      | 能取回被省略内容的工具调用。                                                                |

### baseline 示例

每个数组只展示一项；真实响应可能更多。

```json
{
  "protocolVersion": "0.1",
  "sessionId": "ses_1",
  "cursor": "ctx_7",
  "generatedAt": 1796145600000,
  "baseline": true,
  "budget": { "maxBytes": 8192, "usedBytes": 3184, "truncated": true },
  "page": {
    "capturedAt": 1796145599000,
    "url": "http://127.0.0.1:5173/",
    "route": "/",
    "title": "Workspace",
    "mode": "human",
    "viewport": { "width": 1440, "height": 900, "dpr": 2 },
    "channel": { "runtime": true, "cdp": true },
    "probe": { "width": 390, "height": 844 }
  },
  "signals": [
    {
      "id": "R004-fail-0",
      "rule": "R004",
      "severity": "high",
      "status": "fail",
      "title": "Stuck loading",
      "summary": "RevenueChart stayed in a loading state after a request failed",
      "fixHint": "Give the request an error branch so the component leaves its loading state.",
      "detectedAt": 1796145599000,
      "evidence": {
        "componentId": "dashboard.revenue",
        "source": { "file": "src/App.tsx", "line": 38 }
      }
    }
  ],
  "components": [
    {
      "id": "dashboard.revenue",
      "type": "RevenueChart",
      "name": "RevenueChart",
      "purpose": "Show the revenue trend for the current quarter",
      "role": "content",
      "status": "mounted",
      "visible": true,
      "dataStatus": "loading",
      "source": { "file": "src/App.tsx", "line": 38 }
    }
  ],
  "state": { "dashboard": { "projectCount": 0, "dialogOpen": false } },
  "diagnostics": {
    "errors": [],
    "consoleErrors": 1,
    "failedRequests": [
      {
        "requestId": "req_1",
        "url": "/api/revenue",
        "method": "GET",
        "status": 500,
        "durationMs": 12
      }
    ],
    "slowRequests": [],
    "pendingRequests": 1
  },
  "events": [
    {
      "seq": 41,
      "t": 1796145599000,
      "type": "network.request.failed",
      "traceId": "trc_1",
      "summary": "GET /api/revenue failed with 500"
    }
  ],
  "omitted": {
    "components": 6,
    "state": 0,
    "events": 12,
    "signals": 0,
    "diagnostics": 0
  },
  "next": [
    {
      "tool": "veya_inspect",
      "arguments": { "sessionId": "ses_1" },
      "reason": "Full component tree with bounds and props"
    }
  ]
}
```

### diff 示例

```json
{
  "protocolVersion": "0.1",
  "sessionId": "ses_1",
  "cursor": "ctx_9",
  "generatedAt": 1796145610000,
  "baseline": false,
  "since": "ctx_7",
  "budget": { "maxBytes": 8192, "usedBytes": 1204, "truncated": false },
  "page": {
    "capturedAt": 1796145609000,
    "url": "http://127.0.0.1:5173/",
    "route": "/",
    "title": "Workspace",
    "mode": "human",
    "viewport": { "width": 1440, "height": 900, "dpr": 2 },
    "channel": { "runtime": true, "cdp": true }
  },
  "signals": [],
  "changes": {
    "components": {
      "added": [],
      "removed": [],
      "changed": [
        {
          "id": "dashboard.projects",
          "type": "ProjectList",
          "status": "mounted",
          "visible": true,
          "dataStatus": "ready",
          "source": { "file": "src/App.tsx", "line": 55 }
        }
      ]
    },
    "state": [
      {
        "path": "dashboard.dialogOpen",
        "previous": false,
        "current": true
      }
    ],
    "events": [
      {
        "seq": 44,
        "t": 1796145609000,
        "type": "state.changed",
        "traceId": "trc_9",
        "summary": "dashboard.dialogOpen: false → true"
      }
    ]
  },
  "omitted": {
    "components": 0,
    "state": 0,
    "events": 0,
    "signals": 0,
    "diagnostics": 0
  },
  "next": []
}
```

## 预算

预算单位是 compact JSON 的 UTF-8 字节，不是 token。默认 8192 字节，最小 1024，最大 65536。

```json
{
  "tool": "veya_context",
  "arguments": { "maxBytes": 4096 }
}
```

`budget.usedBytes` 是文档的精确字节数。`veya_context` 返回 compact JSON，所以这就是工具 payload 的大小。HTTP 响应会在外面包一层 `{ "context": ... }`，控制台为了人读会 pretty-print；这些是预算之外的小额 framing。`budget.truncated` 为 true 表示有内容被省略。`omitted` 统计每个 section 没放进去多少。`next` 按优先级列出能取回这些内容的工具调用。

编译器按以下顺序打包：

1. 当前失败信号。
2. 失败、loading、disabled、不可见或缺 source 的组件。
3. 业务状态。
4. diagnostics。
5. primary-action 与 navigation 组件。
6. 最近事件。
7. 其余组件。

单个候选放不下时会跳过，继续尝试更小的候选。一个超大值不会把整份文档弄坏。

::: tip 如何请求更多
提高 `maxBytes` 换取更大的简报，或者按 `next` 调用：`veya_inspect` 取完整组件树，`veya_events` 取事件 payload，`veya_state` 取完整状态，`veya_signals` 取包含 pass 的信号。
:::

## Cursor 生命周期

cursor 是不透明的、session 作用域的。它指向 hub 有界快照历史中的一个快照，默认 32 个。它不是事件 sequence，也不是 MCP session。

- 读取 `veya_context` 不会创建新的历史点。控制台轮询简报不会让 Agent 的 cursor 失效。
- 页面刷新会创建新 session 和新 cursor。
- hub 重启后，或者出现超过 32 个更新的快照后，旧 cursor 会不可用。
- 不可用的 cursor 返回 baseline，并带 `baselineReason: "cursor_unavailable"`。这不是错误；用新的 `cursor` 继续。

## 信号与 probe

简报在 baseline 和 diff 两种模式下都报告当前失败信号，但不对信号做 diff。要比较两个时刻，比较两份简报，或者调用 `veya_signals`。

`veya_context` 从不调整拥有该 session 的窗口大小，也不做 probe。布局规则（R005、R006）使用 session 中最后一次 probe 的结果；`page.probe` 告诉你那是哪个 viewport。需要新的布局和无障碍检查时，带 `viewport` 调用 `veya_signals`。

## 组件与事件

组件是扁平、前序的投影。`parentId` 保留层级，但不用嵌套数组。为了控制体积，`bounds`、`props` 和 `children` 被省略；`source` 始终存在，`source: null` 是构建的事实。

事件是摘要，不是 payload。保留 `traceId` 和 `seq` 以便后续查询。读一条因果链用 `veya_trace`；读原始事件用 `veya_events`。

## 通过 HTTP 读取

```bash
curl -s 'http://127.0.0.1:7317/v1/sessions/<sessionId>/context?maxBytes=4096'
curl -s 'http://127.0.0.1:7317/v1/sessions/<sessionId>/context?since=ctx_7'
```

响应是 `{ "context": ContextDocument | null }`。session 在第一个 snapshot 到达前返回 `null`。

## 限制

- 信号是当前 finding，不是 delta。
- 同级组件重排不会报告。
- 只有最近 32 个快照可寻址；更旧的 cursor 会退回 baseline。
- 简报没有截图、bounds、props 或完整事件 payload。
- 没有运行时的页面得到黑盒简报：`capabilities.evidence` 是 `black-box`，`outline` 承载页面结构，`components` 和 `state` 为空。snapshot 仍然存在。
- 简报里的 signal pass 只表示规则在手头证据里没发现东西，不是保证。

## 下一步

- [MCP 工具](/zh/guide/mcp)
- [信号](/zh/guide/signals)
- [控制台](/zh/guide/console)
- [运行时协议](/zh/protocol)
