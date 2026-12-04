---
title: 什么是 Veya？
description: 一个以运行中的应用为主体的 Agent 开发环境，每一条 finding 都带着证据。
---

# 什么是 Veya？

Veya 是一个 **Agent 开发环境**：Agent 用它理解、体验、评估并改进自己正在编写的软件。

一个刚写完界面的 Agent，仍然可能回答不了几个基本问题：

- 这个组件是做什么的？
- 它现在是什么状态，是什么把它带到这个状态的？
- 哪个请求在给它提供数据？
- 为什么它一直停在 loading？
- 我应该改哪个文件？

截图只有像素，源码树只有意图，两者都没有告诉 Agent 产品实际做了什么。Veya 把正在运行的应用变成主体，从而补上这一段。

## 三个缺口

1. **意图**：截图不会说明这个界面本来要做什么。
2. **诊断**：一个失败状态不会说明是哪个组件、请求、状态变化或源码行造成的。
3. **验证**：改完之后，产品的行为真的变了吗？

Veya 在同一个环境里回答这三个问题，因为应用同时托管了浏览器、证据存储、信号规则和 Agent 接口。

## 各个部分在哪里

| 表面       | 包或应用                                            | 作用                                                                                               |
| ---------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 桌面应用   | `apps/desktop`                                      | 托管人类与 Agent 产品窗口、控制台、hub、MCP 端点和 CDP 连接。                                      |
| 运行时 SDK | `@veya/runtime`、`@veya/react`、`@veya/vite-plugin` | 页面内的开发期传感器：组件、状态、交互、网络、错误和源码位置。                                     |
| Agent 接口 | `@veya/mcp`                                         | 在 `http://127.0.0.1:7317/mcp` 上通过 Streamable HTTP 提供十四个 MCP 工具，并有同一 hub 上的 CLI。 |
| 质量       | `@veya/signals`                                     | 带证据的确定性规则 R001–R009。                                                                     |

产品窗口是应用自己拥有的真实 Chromium 窗口。人类窗口使用默认 profile，Agent 窗口使用独立的持久 profile。CDP 报告每个页面“是什么”，运行时 SDK 报告它“意味着什么”。hub 把两个通道合并进每个窗口各自的一个 session。

## 闭环

```text
在产品里点击
  → interaction.started        运行时，带 trace id
  → network.request.completed  运行时，状态码和耗时
  → state.changed              运行时，只报变化的键
  → snapshot                   带源码位置的组件树
        ↓
   hub 证据存储（JSONL + 产物）
        ↓
   信号 R001–R009（确定性，附带证据）
        ↓
   上下文编译器 — 带预算的简报，cursor 指向下一次 diff
        ↓
   MCP → Agent 读取因果链并修改源码
```

一个 trace 就是所有共享同一个 `traceId` 的事件，按 sequence 排序。它回答的是：产品为什么做出了这个行为。

`veya_visual` 把参考比较加入同一个闭环：在隐藏窗口里加载参考页面，在同一 viewport 下比较 tokens、computed CSS、几何和可选文本，并在活页面存在差异时报告 `R009`。

`veya_scenario` 把流程本身保存下来：由 navigate、resize、click/expect 和 screenshot 步骤组成的命名 JSON 文档，编译成协议命令，改动之后可以重跑。它在第一次验证失败时停止，并返回逐步 trace id 和截图。

## 适合谁

- **运行 coding agent 的开发者**：受够了 Agent 看一眼截图就宣布界面完成。
- **Agent 工具作者**：需要一个稳定的运行时协议，而不是反复逆向浏览器。
- **团队**：希望把确定性的、带证据的产品检查放进代码生成的同一个闭环。

## 它能做什么

- 打开人类产品窗口和 Agent 产品窗口，各自使用独立的持久 profile。
- 把每个产品窗口注册为带 `human` 或 `agent` mode 的 session；没有运行时的页面是黑盒 session，runtime 出现后在原地升级。
- 报告带源码位置的组件、业务状态、交互、网络、错误和诊断。
- 采集 CDP 证据：截图、几何、无障碍名称和 viewport 探测。
- 存储事件与产物，并评估 R001–R009。
- 通过 HTTP 暴露十四个 MCP 工具，并提供同一 hub 上的 CLI。
- 在同一 viewport 下把活页面与参考页面比较：tokens、computed CSS、几何和可选文本，带源码位置和截图。
- 把有序的 click/expect 步骤列表作为一个 action result 验证。
- 运行保存下来的场景：navigate、resize、经过验证的 click/expect 组合和 screenshot，编译成协议命令。
- 编译带预算的上下文简报，支持增量 diff。
- 提供包含 session、时间线、组件、Agent 上下文、信号和最近一次参考比较的控制台。

## 它不做什么

- 不是 Chromium fork，也不会接管你日常使用的浏览器 profile。
- 应用打开的每个页面都会创建一个 session。装了插件的 Vite + React 应用会把该 session 升级到白盒通道；没有插件的页面保持黑盒：页面轮廓、网络、console、截图和输入可用，但没有组件树、业务状态和源码映射。
- 没有 LLM 视觉或 UX 评审。信号是确定性的；判断是之后的独立层。
- 没有像素级视觉 diff，也不导入设计文件。参考比较是数值化的，需要可达的参考页面。
- 还没有故障注入或状态空间探索。
- macOS 构建是 ad-hoc 签名、未公证；没有 Windows/Linux 构建、自动更新或发布到 npm 的包。
- 应用首次启动时安装 `veya`；这个 checkout 里的源码入口（`pnpm exec vpx packages/cli/src/bin.ts`）仍然可用。
- 没有 Fast Refresh：Vite+ 内联了 Vite，`@vitejs/plugin-react` 无法解析它，Veya 插件保持自包含。保存文件会整页刷新。

::: info 设计记录与已交付行为
[设计文档](/zh/rfc/0001-app-as-runtime)记录架构和背后的决策；用户指南描述当前代码实际做什么。两者不一致时，以本指南作为行为参考，把决策记录当作设计记录。
:::

## 下一步

- [把 demo 跑起来](/zh/guide/getting-started)
- [接入你自己的应用](/zh/guide/instrument-your-app)
- [通过 MCP 连接 Agent](/zh/guide/mcp)
- [运行场景](/zh/guide/scenarios)
- [阅读运行时协议](/zh/protocol)
