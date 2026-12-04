---
title: 场景
description: 把已验证的流程保存成 JSON 文档，编译成协议命令，通过 MCP 或 CLI 运行。
---

# 场景

场景（scenario）就是保存下来的、经过验证的流程：把 navigate、resize、click/expect 组合和 screenshot 放进一份命名文档。MCP 用 `veya_scenario` 运行它，终端用 `veya scenario --file` 运行它；两者走同一个 hub 路由，拿到同样的逐步报告。

当流程需要重复运行时用场景——修完之后、重构之后、交付之前。只想在当前页面临时点一下并验证，用 `veya_perform`。

## 文档

```json
{
  "name": "Create a project",
  "description": "Open the dialog, capture it, close it and verify the state.",
  "timeoutMs": 5000,
  "steps": [
    { "kind": "navigate", "url": "http://127.0.0.1:5173/" },
    { "kind": "resize", "width": 1280, "height": 800 },
    { "kind": "click", "target": "project.create" },
    {
      "kind": "expect",
      "expect": { "state": { "dashboard.dialogOpen": true } }
    },
    { "kind": "screenshot", "label": "dialog-open" },
    { "kind": "click", "target": "dialog.cancel" },
    {
      "kind": "expect",
      "expect": {
        "events": ["state.changed"],
        "state": { "dashboard.dialogOpen": false }
      }
    }
  ]
}
```

`name` 必填；`description` 是给人看的说明。`timeoutMs` 是每个 expect 步骤以及导航就绪等待的预算；默认 10000，最大 60000。

## 步骤

| 类型         | 字段                              | 作用                                                               |
| ------------ | --------------------------------- | ------------------------------------------------------------------ |
| `navigate`   | `url`                             | 在拥有该 session 的窗口里加载 http(s) URL；下一步会等页面确认。    |
| `resize`     | `width`、`height`                 | 设置窗口内容尺寸；窗口会停在这个尺寸。                             |
| `click`      | `target`                          | 点击 `data-veya-id` 或 CSS selector。                              |
| `expect`     | `expect.events?`、`expect.state?` | 等最近一次 click 的 trace 里出现指定事件类型，并等点路径状态匹配。 |
| `screenshot` | `label?`                          | 截取整页 PNG 存入证据仓库，并返回 artifact id。                    |

`expect` 总是归属于它前面的 click：`events` 在该 click 的 trace 内匹配，状态路径从当前 snapshot 读取。

## 验证规则

每个 click 都必须在下一个 click，或下一个 `navigate`、`resize`、`screenshot` 之前，至少跟一个 `expect`。`expect` 也只能出现在这样的组合里。

这和 `perform` 是同一个原则：点击生效不等于行为正确。文档如果连续 click 却不检查第一次的结果，会在触碰页面之前被拒绝。

一个 click 组合最多 12 步——一次 click 加它的 expect——因为它会编译成一个 `perform`。

## 编译成什么

hub 不新增命令类型，而是把文档编译成协议已有的命令：

| 场景              | 编译结果                                                  |
| ----------------- | --------------------------------------------------------- |
| `navigate`        | `{ "kind": "navigate", "value": "<url>" }`                |
| `resize`          | `{ "kind": "resize", "value": "<width>x<height>" }`       |
| `screenshot`      | `{ "kind": "screenshot" }`                                |
| click 及其 expect | `{ "kind": "perform", "steps": [...], "timeoutMs": ... }` |

编译后的命令按顺序在一个 session 上执行。协议仍是 0.1：没有新命令，也没有新事件类型。

## 运行

通过 MCP；不传 `sessionId` 时使用最新的 Agent session，人类窗口不受影响：

```json
{
  "tool": "veya_scenario",
  "arguments": {
    "name": "Create a project",
    "timeoutMs": 5000,
    "steps": [
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": { "state": { "dashboard.dialogOpen": true } }
      }
    ]
  }
}
```

在终端里：

```bash
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json --json
```

已安装的 `veya` 命令接受同样的参数。文件会在 scenario 请求之前校验，所以格式错误的文档以退出码 3 失败，并且不会触碰页面。

## 报告

```json
{
  "ok": false,
  "name": "Create a project",
  "sessionId": "ses_...",
  "startedAt": 1796312480403,
  "finishedAt": 1796312481403,
  "steps": [
    { "index": 0, "kind": "click", "ok": true, "traceId": "trc_12" },
    { "index": 1, "kind": "expect", "ok": true, "traceId": "trc_12" },
    {
      "index": 2,
      "kind": "screenshot",
      "ok": true,
      "artifactId": "shot_4",
      "label": "dialog-open"
    },
    {
      "index": 3,
      "kind": "expect",
      "ok": false,
      "missing": ["state:dashboard.projectCount"]
    }
  ],
  "error": {
    "code": "expectation_timeout",
    "message": "Expected state:dashboard.projectCount but never observed it",
    "stepIndex": 3,
    "missing": ["state:dashboard.projectCount"]
  }
}
```

- `steps` 只包含已执行的步骤，按顺序排列。执行在第一次失败时停止，所以后面的步骤不会出现。
- `index` 与 `error.stepIndex` 是场景文档里的 0-based 下标，不是编译后 `perform` 内部的下标。
- `traceId` 是 `veya_trace` 的句柄；`artifactId` 是 `/v1/artifacts/<id>` 的句柄。
- 报告不会存进 session。证据请读取 trace、事件或 artifact。

### 错误码

| 代码                          | 含义                                                               |
| ----------------------------- | ------------------------------------------------------------------ |
| `expectation_timeout`         | expect 步骤在 `timeoutMs` 内没有满足；`missing` 给出未满足的检查。 |
| `action_unavailable`          | click 目标不存在，或无法点击。                                     |
| `unsupported_without_runtime` | 在黑盒页面上做 state 期望；报告把它归到 expect 步骤。              |
| `host_unavailable`            | `navigate`、`resize` 或 `screenshot` 需要窗口；独立 hub 没有窗口。 |
| `navigate_timeout`            | 页面已加载，但在 `timeoutMs` 内没有上报导航。                      |
| `command_failed`              | 命令抛出异常，例如截图捕获失败。                                   |

非法文档是 hub 路由返回的 400（CLI 视为用法错误），不是报告。合法文档没有验证通过时，CLI 退出码为 1。

## 限制

- 每个场景最多 24 步、12 张截图。
- 每个 click 组合最多 12 步（一次 click 加它的 expect）。
- `timeoutMs` 在 1000 到 60000 之间，默认 10000。
- resize 必须在 320–2560 × 240–1600 之间。

`veya_capabilities` 通过 `limits.scenarioSteps` 报告步数上限。

## 并发与副作用

场景就是在同一个窗口上按顺序执行普通命令。同一 session 同时跑两个流程会互相穿插；命令没有串行化。像 `veya_perform` 和 `veya_visual` 一样，一次只跑一个。

`resize` 会让窗口停在该尺寸。`navigate` 会重新加载页面，session 会跨重载保留。`screenshot` 截取整页，不只是 viewport。

state 期望需要 runtime。黑盒页面请用 `events` 期望，并配合 `veya_survey` 提供的 selector；或者把场景跑在接入了运行时的构建上。

## 场景不是什么

没有循环、条件、变量或模板。场景里不做视觉比较；需要时单独调用 `veya_visual`。没有 LLM 判断：场景只编译成确定性命令。

## 下一步

- [面向 Agent 的 MCP](/zh/guide/mcp)
- [CLI](/zh/guide/cli)
- [信号](/zh/guide/signals)
