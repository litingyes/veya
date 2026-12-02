---
title: 信号
description: 确定性规则 R001–R008、它们的证据，以及每条规则需要什么。
---

# 信号

信号是带证据的确定性 finding。每次评估都会为每条规则实例返回一个条目，`status` 为 `"pass"` 或 `"fail"`。只有失败项带证据。

一个信号包含：

| 字段       | 含义                                                                          |
| ---------- | ----------------------------------------------------------------------------- |
| `id`       | 该 finding 的稳定 id。                                                        |
| `rule`     | `R001`–`R008`。                                                               |
| `severity` | `critical`、`high`、`medium` 或 `low`。                                       |
| `status`   | `pass` 或 `fail`。                                                            |
| `title`    | 规则标题。                                                                    |
| `summary`  | 观察到了什么，相关时包含数字。                                                |
| `fixHint`  | 规则期望的修复方向。                                                          |
| `evidence` | 证明该 finding 的 trace id、组件 id、源码位置、请求 id、产物 id 或 selector。 |

信号不是评分，也不是 LLM 判断。它们是应用在已有证据上运行的规则。

## 规则

| 规则 | 标题                               | 严重级别 | 什么会触发失败                                                                                   |
| ---- | ---------------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| R001 | Uncaught error                     | critical | 出现 `error.uncaught` 事件。证据包含 trace、组件，以及已知时的源码位置。                         |
| R002 | Console error                      | medium   | 出现 `error.console` 事件。证据指向 trace。                                                      |
| R003 | Failed request                     | high     | 请求状态失败或传输错误，记录在 diagnostics 中。证据带 request id。                               |
| R004 | Stuck loading                      | high     | 存在失败请求，且组件仍处于 `loading` 或 `dataStatus: "loading"`。证据带组件、源码和 request id。 |
| R005 | Horizontal overflow                | medium   | 在探测的 viewport 下页面横向滚动。hub 检测到溢出时会保存截图。                                   |
| R006 | Interactive control without a name | medium   | 无障碍探测发现没有可访问名称的交互控件。                                                         |
| R007 | Low text contrast                  | low      | 对比度样本低于 4.5:1。                                                                           |
| R008 | Component without source mapping   | low      | 上报的组件 `source: null`。                                                                      |

## 每条规则需要什么

| 规则       | 来源                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------ |
| R001、R002 | 运行时事件。不需要探测。                                                                   |
| R003、R004 | snapshot diagnostics 和组件状态。不需要探测。                                              |
| R005、R006 | viewport 探测：Electron host 可用时，`veya_signals` 带 `viewport`。                        |
| R007       | 对比度样本。v0.1 的内置 Electron host 不采集它们，所以除非 host 提供样本，R007 会报 pass。 |
| R008       | 组件树。不需要探测。                                                                       |

没有 viewport 时 R005 的 pass 表示“没有采集布局探测”，不表示“布局正确”。关心响应式布局时请传 `viewport`。

## 运行规则

通过 MCP：

```json
{
  "tool": "veya_signals",
  "arguments": {
    "viewport": { "width": 390, "height": 844 }
  }
}
```

通过 hub：

```bash
curl -s -X POST http://127.0.0.1:7317/v1/sessions/<sessionId>/signals \
  -H 'content-type: application/json' \
  -d '{"viewport":{"width":390,"height":844}}'
```

host 会调整拥有该 session 的窗口尺寸（默认是 Agent 窗口），等待两个动画帧，探测 `scrollWidth` 和无障碍名称，页面溢出时截图，然后评估规则。传人类 `sessionId` 就 probe 人类窗口。不带 viewport 时，如果该 session 有上一次探测结果，会复用它。

## Demo 里植入的缺陷

`pnpm dev:demo` 提供的 dashboard 故意藏了问题。第一次评估可以这样跑：

```json
{
  "tool": "veya_signals",
  "arguments": { "viewport": { "width": 390, "height": 844 } }
}
```

新 session 上预期会看到这些失败：

| 缺陷                                             | 信号                                                          |
| ------------------------------------------------ | ------------------------------------------------------------- |
| `/api/revenue` 返回 500，组件停在 `loading`。    | R002 console error、R003 failed request、R004 stuck loading。 |
| dashboard 在 390px 下横向溢出。                  | R005 horizontal overflow，带截图产物。                        |
| 项目列表里有一个只有图标、没有可访问名称的按钮。 | R006 unlabelled control。                                     |
| revenue 失败被 `console.error` 记录。            | R002 console error。                                          |

`/api/stats` 的慢请求会作为 slow request 记录在 diagnostics 中，但 v0.1 里它不是信号。项目列表为空时没有引导，是产品缺口，不是确定性规则失败。

## 读一条 finding

失败项直接指向证据：

```json
{
  "rule": "R004",
  "severity": "high",
  "status": "fail",
  "summary": "RevenueChart stayed in a loading state after a request failed",
  "fixHint": "Give the request an error branch so the component leaves its loading state.",
  "evidence": {
    "componentId": "dashboard.revenue",
    "source": { "file": "src/App.tsx", "line": 38, "column": 5 },
    "requestId": "req_01JABCDEF"
  }
}
```

用相关事件里的 trace 调用 `veya_trace`，或者用组件/请求过滤 `veya_events`，读出原因。然后改代码，再评估一次。

## 修复与验证

1. 检查证据和源码位置。
2. 修改组件或请求处理。
3. 刷新产品。这会创建新 session。
4. 再评估规则。
5. 用 `veya_perform` 验证修正后的行为，而不只是点击成功。

```json
{
  "tool": "veya_perform",
  "arguments": {
    "steps": [
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": {
          "events": ["interaction.started", "state.changed"],
          "state": { "dashboard.dialogOpen": true }
        }
      }
    ]
  }
}
```

## 限制

- 规则是确定性的，不评判美观或 UX 质量。
- R005 和 R006 需要 Electron host 做新探测。
- v0.1 的内置 host 不为 R007 提供对比度样本。
- pass 表示规则在它拥有的证据里没有发现问题，不证明缺陷不存在。

## 下一步

- [MCP 工具](/zh/guide/mcp)
- [控制台](/zh/guide/console)
- [运行时协议](/zh/protocol)
