---
title: 快速开始
description: 运行 demo，启动 Veya 环境，并连接一个 MCP 客户端。
---

# 快速开始

本指南把仓库里的 demo 应用放进 Veya 运行，并通过 MCP 读取它。demo 是看到完整闭环最快的方式；它故意植入了缺陷，正是信号规则要发现的东西。

要使用下载的构建，请先看[安装应用](/zh/guide/install)。本页其余部分从源码运行。

## 环境要求

- Node.js 26 或更新版本（`.nvmrc` 是 `26`）。
- pnpm 12.23.0，即 `packageManager` 锁定的版本。
- 能运行 Electron 的桌面环境。无头环境需要额外配置，不是默认路径。
- 没有发布到 npm 的包：`@veya/*` 都是本仓库的 workspace 包。

## 安装

```bash
pnpm install
```

安装会执行 `vp config --no-agent` 并下载 Electron。如果 Electron 二进制下载失败，见[故障排查](/zh/guide/troubleshooting)。

## 启动 demo 和环境

使用两个终端。顺序不重要：两个产品窗口每秒各重试一次，直到待开发应用开始监听。

```bash
# 终端 1 —— 待开发应用
pnpm dev:demo
```

```bash
# 终端 2 —— Veya 环境
pnpm dev
```

`pnpm dev:demo` 在 `http://127.0.0.1:5173` 提供接入好的 dashboard。`pnpm dev` 启动 Electron 应用、`7317` 端口上的 hub、MCP 端点和控制台。

等 Veya 终端出现类似下面的一行：

```text
veya:ready {"hub":"http://127.0.0.1:7317","mcp":"http://127.0.0.1:7317/mcp"}
```

会打开三个窗口：

- **人类产品窗口**：待开发页面，使用默认 profile，默认加载 `http://127.0.0.1:5173`。
- **Agent 产品窗口**：同一页面，使用独立的持久 profile（`persist:veya-agent`）。Agent 操作默认落在这里。
- **Veya 控制台**：session、时间线、组件、Agent 上下文和信号，带 session 选择器。

两个产品窗口都会一直重试，直到 demo 启动；Veya 终端会定期打印一次 `veya:load-waiting`。如果重试一直不停止，先启动 `pnpm dev:demo`。

## 连接 MCP 客户端

把支持 Streamable HTTP 的 MCP 客户端指向正在运行的应用：

```json
{
  "mcpServers": {
    "veya": {
      "url": "http://127.0.0.1:7317/mcp"
    }
  }
}
```

有些客户端把传输类型写成 `"type": "http"`。按客户端的文档来写；URL 和协议本身是固定的。

端点只监听本机，没有鉴权。不要把 `7317` 端口暴露到网络。

## 第一次查询

列出 session：

```json
{
  "tool": "veya_sessions",
  "arguments": {}
}
```

要检查没有插件的页面，把 `VEYA_TARGET` 指向任意 URL。该 session 是黑盒：`veya_context` 返回 `capabilities.evidence: "black-box"`、页面轮廓、网络和 console 诊断，但没有组件、状态和源码。

读取带预算的简报：

```json
{
  "tool": "veya_context",
  "arguments": {}
}
```

把返回的 `cursor` 作为下一次调用的 `since`，就只拿变化。需要完整树时，再取 snapshot：

```json
{
  "tool": "veya_inspect",
  "arguments": { "depth": 3 }
}
```

评估信号规则，并带上移动端布局探测：

```json
{
  "tool": "veya_signals",
  "arguments": {
    "viewport": { "width": 390, "height": 844 }
  }
}
```

把变暗的 revenue 文本与 Demo 的参考版本比较。活页面使用偏离令牌的 `--color-muted: #9ca3af`；`/?reference=1` 使用设计值 `#6b7280`：

```json
{
  "tool": "veya_visual",
  "arguments": {
    "reference": "http://127.0.0.1:5173/?reference=1",
    "targets": [{ "target": "[data-veya-id=\"dashboard.revenue\"] .muted" }]
  }
}
```

报告会带 `RevenueChart.tsx` 源码位置和两张截图，点名 token 与 computed `color` 差异。隐藏的参考窗口不会出现在 `veya_sessions` 里。

执行一次点击，并用产品行为验证结果：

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

`veya_perform` 按顺序执行步骤，只有全部期望成立才返回 `ok: true`。第一个失败的期望会停止列表，并返回它的 `stepIndex` 和未满足的 `missing`。点击生效不等于行为正确。

同一套流程需要重复运行时，把它保存成 scenario：MCP 用 `veya_scenario`，终端用 `veya scenario --file`。见[场景](/zh/guide/scenarios)。

## 命令

| 命令              | 作用                                                   |
| ----------------- | ------------------------------------------------------ |
| `pnpm install`    | 安装 workspace 和 Electron。                           |
| `pnpm dev:demo`   | 在 `127.0.0.1:5173` 提供接入好的 demo。                |
| `pnpm dev`        | 启动 Electron 环境、hub、MCP 端点和控制台。            |
| `pnpm check`      | 格式、lint、类型检查、单测和文档检查，然后构建文档站。 |
| `pnpm test`       | 运行包测试和文档 i18n 检查。                           |
| `pnpm test:e2e`   | 运行 Electron 验收套件。与文档路径分开。               |
| `pnpm docs:dev`   | 在 `127.0.0.1:5175` 提供本文档站。                     |
| `pnpm docs:build` | 构建静态文档站。                                       |

## 环境变量

桌面应用在启动时读取这些变量。默认值适合本地开发。

| 变量                    | 默认值                  | 含义                                                |
| ----------------------- | ----------------------- | --------------------------------------------------- |
| `VEYA_HUB_PORT`         | `7317`                  | hub 和 MCP 端口。修改后同步更新 MCP 客户端 URL。    |
| `VEYA_TARGET`           | `http://127.0.0.1:5173` | 人类产品窗口加载的 URL。                            |
| `VEYA_AGENT_TARGET`     | `VEYA_TARGET`           | Agent 产品窗口加载的 URL。                          |
| `VEYA_HEADLESS`         | 未设置                  | 设为 `1` 时隐藏所有窗口并禁用 GPU 加速。            |
| `VEYA_WAIT_FOR_SESSION` | 未设置                  | 设为 `1` 时等待人类和 Agent 两个 session 后 ready。 |
| `VEYA_READY_FILE`       | 未设置                  | 把 `veya:ready` 行追加到该文件。                    |
| `VEYA_RENDERER_URL`     | 未设置                  | 从 URL 加载控制台，而不是构建产物。                 |

## 验证 checkout

```bash
pnpm check
```

这会运行格式化、lint、类型检查、单测、中英文文档检查和文档构建。Electron 验收套件是单独的命令：

```bash
pnpm test:e2e
```

## 下一步

- [接入你的应用](/zh/guide/instrument-your-app)，让 Veya 看到组件和状态。
- [使用控制台](/zh/guide/console)实时读取 session。
- [通过 MCP 连接 Agent](/zh/guide/mcp)查看完整工具参考。
