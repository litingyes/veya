---
title: 面向 Agent 的 MCP
description: 把 MCP 客户端连接到运行中的应用，并使用十四个 Veya 工具。
---

# 面向 Agent 的 MCP

运行中的 Veya 应用通过 Streamable HTTP 提供 MCP：

```text
http://127.0.0.1:7317/mcp
```

端点是无状态的：每个请求都会在同一个 live hub 上创建一个新的 MCP server。没有鉴权，hub 只监听本机。上下文 cursor 属于 hub 的证据，不属于 MCP session。

## 客户端配置

```json
{
  "mcpServers": {
    "veya": {
      "url": "http://127.0.0.1:7317/mcp"
    }
  }
}
```

有些客户端把传输类型写成 `"http"` 或 `"streamable-http"`，而不是从 URL 推断。按客户端文档来写；端点本身不变。

如果修改了 `VEYA_HUB_PORT`，URL 也要同步修改。

## Session 选择

每个读取 session 的工具都接受可选的 `sessionId`。不传时，工具使用最新的 Agent session；如果没有 Agent session，再用最新的 session。人类窗口也是一个 session，传它的 id 就能读取或操作它。

需要明确选择 session 时，先调用 `veya_sessions`。每个 session 都会报告 `mode`：`human` 是默认窗口，`agent` 是拥有独立 profile 的窗口；还会报告 `origin`（`host` 或 `runtime`）和 `evidence`（`black-box` 或 `white-box`）。

## 工具

| 工具                | 参数                                                                                        | 返回                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `veya_sessions`     | 无                                                                                          | session 摘要：id、URL、route、标题、mode、origin、evidence、开始时间、事件数、通道和替换 id。                     |
| `veya_capabilities` | 无                                                                                          | 这个构建能做什么：协议、session 数、通道、信号规则的要求、限制和 MCP 工具。                                       |
| `veya_survey`       | `sessionId?`                                                                                | 页面能力图：landmarks、controls、links、headings、forms 及其 selector。                                           |
| `veya_context`      | `sessionId?`、`since?`、`maxBytes?`                                                         | 有预算的 baseline 或 diff：capabilities、失败信号、页面轮廓或组件、状态、diagnostics、事件、`omitted` 和 `next`。 |
| `veya_inspect`      | `sessionId?`、`depth?`                                                                      | 完整语义 snapshot：协议版本、session、URL 与 route、viewport、组件树、业务状态、diagnostics 和通道状态。          |
| `veya_state`        | `sessionId?`、`path?`                                                                       | 整个状态 map，或一个点路径，例如 `dashboard.projectCount`。                                                       |
| `veya_events`       | `sessionId?`、`since?`、`type?`、`trace?`、`limit?`                                         | 已记录事件，新的在后。默认 limit 200，最大 1000。                                                                 |
| `veya_trace`        | `sessionId?`、`traceId`                                                                     | 共享该 trace id 的全部事件，按 sequence 排序。                                                                    |
| `veya_signals`      | `sessionId?`、`viewport?`                                                                   | 评估后的 R001–R009 信号。传 viewport 会先做布局和无障碍探测。                                                     |
| `veya_visual`       | `sessionId?`、`reference`、`targets`、`viewport?`、`waitFor?`、`timeoutMs?`、`tolerancePx?` | 参考比较：token 与 computed style 差异、几何、可选文本、源码位置和截图产物。                                      |
| `veya_screenshot`   | `sessionId?`、`fullPage?`                                                                   | 拥有该 session 的窗口 PNG 的 `{ artifactId, url }`。                                                              |
| `veya_perform`      | `sessionId?`、`steps`、`timeoutMs?`                                                         | action result：`ok`、`action`、`traceId`、逐步结果、观察到的事件、状态变化，以及点名失败步骤的错误。              |
| `veya_scenario`     | `sessionId?`、`name`、`description?`、`timeoutMs?`、`steps`                                 | scenario 报告：`ok`、带场景下标的已执行步骤、trace id、截图产物，以及第一个错误。                                 |
| `veya_navigate`     | `sessionId?`、`url`                                                                         | action result。拥有该 session 的窗口加载 URL；默认是 Agent 窗口。                                                 |

### `veya_capabilities` 与 `veya_survey`

`veya_capabilities` 不需要 session。它返回协议版本、当前 session 数、通道、每条信号规则及其要求（`page` 或 `runtime`）、限制和工具清单。Agent 需要知道这个构建能做什么时，先调一次；CLI 里对应 `veya capabilities`。

`veya_survey` 给出当前页面的能力图：landmarks、controls、links、headings 和 forms，每项带 selector。黑盒页面也能用；`capabilities.evidence` 和 `notes` 会说明组件、业务状态和源码不可用。面对陌生页面，它比 `veya_context` 更适合做第一次读取。

### `veya_context`

`veya_context` 是默认读取方式。不带 `since` 时返回 baseline；带上一次响应里的 `cursor` 时只返回变化。文档包含当前失败信号、扁平的带源码组件轮廓、业务状态、diagnostics、最近事件摘要、`omitted` 计数和 `next` 提示。`capabilities` 说明存在哪些证据；没有运行时的页面返回 `evidence: "black-box"` 和 `outline`，没有 `components` 和 `state`。

```json
{
  "tool": "veya_context",
  "arguments": { "maxBytes": 4096 }
}
```

```json
{
  "tool": "veya_context",
  "arguments": { "since": "ctx_7" }
}
```

`budget.usedBytes` 是 compact JSON 的精确字节数；默认预算 8192 字节。返回的 `cursor` 是 session 作用域的，指向有界历史中的一个快照（默认 32 个）。未知或过期的 cursor 返回 baseline 和 `baselineReason: "cursor_unavailable"`，不是错误。

`veya_context` 不做 resize，也不做 probe。它复用最后一次 probe；需要新的布局检查时，带 `viewport` 调用 `veya_signals`。完整文档与预算规则见[上下文简报](/zh/guide/context)。

### `veya_inspect`

完整 snapshot。默认简报用 `veya_context`；需要完整树、bounds 或 props 时再用它。

`depth` 限制组件树深度。`1` 只返回根组件，不带 children。省略时返回完整树。

snapshot 是页面对自己的描述，不是 DOM dump。`source: null` 是事实：构建从未标注该组件。

### `veya_events` 与 `veya_trace`

`veya_events` 返回证据流。可以按事件类型、trace id、sequence 或数量过滤：

```json
{
  "tool": "veya_events",
  "arguments": {
    "type": "network.request.completed",
    "limit": 50
  }
}
```

`veya_trace` 是聚焦视图：一次用户操作以及它引发的全部事件。

```json
{
  "tool": "veya_trace",
  "arguments": {
    "traceId": "trc_01JABCDEF"
  }
}
```

### `veya_signals`

不传 `viewport` 时，规则评估已经采集的证据。传 viewport 时，Electron host 会调整拥有该 session 的窗口（默认 Agent 窗口）尺寸，探测横向溢出和无障碍名称，页面横向滚动时截图，然后再评估规则。

```json
{
  "tool": "veya_signals",
  "arguments": {
    "viewport": { "width": 390, "height": 844 }
  }
}
```

每条规则需要什么，见[信号](/zh/guide/signals)。没有运行时时，R004 和 R008 以“不适用”pass。

### `veya_visual`

`veya_visual` 在同一 viewport 下把活页面与参考页面比较。参考页面在隐藏窗口中使用独立的内存 profile 加载；它不是一个 session。

```json
{
  "tool": "veya_visual",
  "arguments": {
    "reference": "http://127.0.0.1:5173/?reference=1",
    "targets": [{ "target": "[data-veya-id=\"dashboard.revenue\"] .muted" }]
  }
}
```

每个 target 是语义 `data-veya-id` 或 CSS selector。`properties` 缩小要比较的 computed style 范围；`compareText` 增加归一化文本比较。工具返回 token 变化、每个 target 的差异（参考值 `expected`、活页面值 `actual` 和活页面源码位置）、两个截图产物 URL，以及 `mismatches`。比较是数值化的，不是像素评分。完成的比较发现差异时，`R009` 会报告它。

工具会把活窗口调整到 `viewport`（默认 1440×900）并保持在那里。`waitFor` 在两个页面等待一个 selector。`timeoutMs`（默认 10000，最大 30000）是加载与稳定等待的总预算；`tolerancePx`（默认 1）是几何容差。参考页面无法加载时返回 `ok: false` 和 `error.code`；错误报告不会替换上一次完成的报告。产物从 `/v1/artifacts/<id>` 提供。

传人类 `sessionId` 就比较人类窗口；参考窗口始终隐藏。

### `veya_screenshot`

```json
{
  "tool": "veya_screenshot",
  "arguments": { "sessionId": "ses_01JABCDEF" }
}
```

结果包含 artifact id 和 URL，例如 `http://127.0.0.1:7317/v1/artifacts/shot_1`。内置 host 会截取整页；`fullPage` 由 schema 接受，预留给更细的 host 控制。

独立 hub 没有可截图的窗口，会返回 host 错误。

### `veya_perform`

`veya_perform` 按顺序执行步骤列表，并在每次点击后验证产品行为。点击生效不等于行为正确。状态断言需要运行时；在黑盒页面上，工具返回 `unsupported_without_runtime`，而不是等待一个无法上报的状态。

- `{ "kind": "click", "target": "project.create" }` 点击语义 id 或 CSS 选择器。
- `{ "kind": "expect", "expect": { "events": [...], "state": { ... } } }` 等待最近一次点击的 trace 中出现这些事件类型，并等待当前点路径状态匹配。

列表以 `click` 开头，至少包含一个 `expect`，最多 12 步。`expect` 步骤必须带 `events` 或 `state`。

```json
{
  "tool": "veya_perform",
  "arguments": {
    "steps": [
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": { "state": { "dashboard.dialogOpen": true } }
      },
      { "kind": "click", "target": "dialog.confirm" },
      {
        "kind": "expect",
        "expect": {
          "events": ["network.request.completed", "state.changed"],
          "state": { "dashboard.projectCount": 1 }
        }
      }
    ],
    "timeoutMs": 5000
  }
}
```

成功结果：

```json
{
  "ok": true,
  "action": {
    "kind": "perform",
    "steps": [
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": { "state": { "dashboard.dialogOpen": true } }
      },
      { "kind": "click", "target": "dialog.confirm" },
      {
        "kind": "expect",
        "expect": {
          "events": ["network.request.completed", "state.changed"],
          "state": { "dashboard.projectCount": 1 }
        }
      }
    ],
    "timeoutMs": 5000
  },
  "traceId": "trc_02",
  "observed": [],
  "stateChanges": [
    { "path": "dashboard.dialogOpen", "previous": false, "current": true },
    { "path": "dashboard.projectCount", "previous": 0, "current": 1 }
  ],
  "steps": [
    { "index": 0, "kind": "click", "ok": true, "traceId": "trc_01" },
    { "index": 1, "kind": "expect", "ok": true, "traceId": "trc_01" },
    { "index": 2, "kind": "click", "ok": true, "traceId": "trc_02" },
    { "index": 3, "kind": "expect", "ok": true, "traceId": "trc_02" }
  ]
}
```

期望失败：

```json
{
  "ok": false,
  "action": {
    "kind": "perform",
    "steps": [
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": { "state": { "dashboard.dialogOpen": true } }
      },
      { "kind": "click", "target": "dialog.confirm" },
      { "kind": "expect", "expect": { "events": ["signal.raised"] } }
    ],
    "timeoutMs": 800
  },
  "traceId": "trc_02",
  "observed": [],
  "stateChanges": [],
  "steps": [
    { "index": 0, "kind": "click", "ok": true, "traceId": "trc_01" },
    { "index": 1, "kind": "expect", "ok": true, "traceId": "trc_01" },
    { "index": 2, "kind": "click", "ok": true, "traceId": "trc_02" },
    {
      "index": 3,
      "kind": "expect",
      "ok": false,
      "traceId": "trc_02",
      "missing": ["event:signal.raised"]
    }
  ],
  "error": {
    "code": "expectation_timeout",
    "message": "Step at index 3 expected event:signal.raised but never observed it",
    "missing": ["event:signal.raised"],
    "stepIndex": 3
  }
}
```

这些示例缩短了 `observed` 和 `stateChanges`。`observed` 包含执行期望步骤时看到的事件（按 id 去重）；`stateChanges` 来自其中的 `state.changed` 事件。完整 trace 仍可通过 `veya_trace` 读取。

列表在第一个未满足的期望或无法解析的点击处停止，后续步骤不会执行。`error.stepIndex` 从 0 开始，指向 `steps` 中失败的条目。

`timeoutMs` 是每个 `expect` 步骤的等待预算，不是整张列表的总预算。默认 5 秒，schema 最大值 60 秒。

`target` 可以是 `project.create` 这样的语义 id，也可以是 `[data-veya-id="project.create"]` 这样的 CSS 选择器。运行时先在拥有该 session 的窗口里点语义元素；Electron host 再回退到 CDP 点击。回退点击之后的期望只看该次点击之后记录的事件。

### `veya_scenario`

`veya_scenario` 运行保存下来的、经过验证的流程。它把文档编译成协议命令——一次 click 及其 expect 变成一个 `perform`；`navigate`、`resize` 和 `screenshot` 一一对应——然后按序执行。校验规则和 CLI 一致：每个 click 都必须在下一个 click 或 capture 之前有 `expect`。

```json
{
  "tool": "veya_scenario",
  "arguments": {
    "name": "Create a project",
    "timeoutMs": 5000,
    "steps": [
      { "kind": "navigate", "url": "http://127.0.0.1:5173/" },
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": { "state": { "dashboard.dialogOpen": true } }
      },
      { "kind": "screenshot", "label": "dialog-open" }
    ]
  }
}
```

报告包含 `ok`、名称与 session、`startedAt`/`finishedAt`、已执行的 `steps` 和第一个 `error`。每个步骤带场景 `index`、`traceId` 或 `artifactId`、`missing` 检查和错误。执行在第一次失败时停止，所以 `steps` 可能比文档短。`error.stepIndex` 是场景下标，不是编译后 `perform` 内部的下标。

`navigate` 会等页面上报加载结果再执行下一步；页面加载了却一直没有上报时，以 `navigate_timeout` 结束。完整的步骤与错误参考见[场景](/zh/guide/scenarios)。

### `veya_navigate`

```json
{
  "tool": "veya_navigate",
  "arguments": {
    "url": "http://127.0.0.1:5173/settings"
  }
}
```

这会让拥有该 session 的窗口加载 URL，session 会跨重载保留。不传 `sessionId` 时是 Agent 窗口；人类窗口保持原页面。

## HTTP 表面

MCP 端点是 Agent 接口。同一个 hub 也通过 HTTP 暴露证据，供不能使用 MCP 的客户端读取：

| 路由                               | 方法      | 用途                                                                    |
| ---------------------------------- | --------- | ----------------------------------------------------------------------- |
| `/v1/health`                       | GET       | 健康状态、协议版本和 session 数。                                       |
| `/v1/sessions`                     | GET       | session 摘要。                                                          |
| `/v1/sessions/:id`                 | GET       | session、snapshot 和替换 id。                                           |
| `/v1/sessions/:id/events`          | GET       | 事件；支持 `since`、`type`、`trace`、`limit`。                          |
| `/v1/sessions/:id/traces/:traceId` | GET       | 一条 trace，按 sequence 排序。                                          |
| `/v1/sessions/:id/signals`         | GET、POST | 评估信号；POST 接受 `{ "viewport": { "width": 390, "height": 844 } }`。 |
| `/v1/sessions/:id/commands`        | POST      | 执行 command：`{ "command": { ... } }`。                                |
| `/v1/sessions/:id/scenario`        | POST      | 运行 scenario 文档并返回报告。                                          |
| `/v1/sessions/:id/stream`          | GET       | 该 session 的 server-sent 更新。                                        |
| `/v1/artifacts/:id`                | GET       | PNG 产物，例如截图。                                                    |
| `/mcp`                             | POST      | MCP Streamable HTTP。                                                   |
| `/v1/runtime`                      | WebSocket | 页面内运行时通道。                                                      |

Command 和协议里的形状一致：`navigate`、`click`、`resize`、`screenshot` 或 `perform`，可带 `target`、`value`、`steps` 和 `timeoutMs`。`perform` 执行与 `veya_perform` 相同的 `click`/`expect` 步骤列表。

## 错误

| 错误码                        | 含义                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| `expectation_timeout`         | 某个 expect 步骤在 `timeoutMs` 内未满足；`stepIndex` 和 `missing` 指出位置。        |
| `action_unavailable`          | `stepIndex` 指向的点击目标找不到或无法点击。                                        |
| `unsupported_without_runtime` | state 断言需要运行时；黑盒页面无法上报状态。                                        |
| `navigate_timeout`            | scenario 的导航已加载，但页面没有在 `timeoutMs` 内上报。                            |
| `command_failed`              | scenario 命令抛出异常，例如截图捕获失败。                                           |
| `steps_required`              | perform command 没有带步骤列表。                                                    |
| `target_required`             | click command 需要 target。                                                         |
| `host_unavailable`            | 操作需要一个拥有该 session 的窗口（例如 navigate 或 screenshot），但当前 hub 没有。 |

需要 session 但一个都没有时，工具会返回普通错误：`No Veya session is connected. Open the app window first.`

## 限制

- 这个 checkout 里 MCP 只有 HTTP。`@veya/mcp` 为嵌入者导出 `serveMcpStdio`；CLI 直接走 hub HTTP，不需要 stdio 包装。
- 端点在本机且无鉴权。不要暴露它。
- 截图和 viewport 探测需要 Electron host。独立 hub 仍然可以提供 session、事件、snapshot 和信号。
- 默认 session 是最新的 Agent session，否则是最新的 session；要操作人类窗口时传 `sessionId`。
- 一个 scenario 最多 24 步、12 张截图；一个 click 组合最多 12 步。

## 下一步

- [信号](/zh/guide/signals)
- [运行时协议](/zh/protocol)
- [故障排查](/zh/guide/troubleshooting)
