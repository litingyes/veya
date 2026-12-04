---
layout: home
title: Agent 开发环境
hero:
  name: Veya
  text: 能向 Agent 解释自己的软件。
  tagline: 你的 Agent 写完了界面。这里让它知道界面到底做了什么。预发布。
  actions:
    - theme: brand
      text: 快速开始
      link: /zh/guide/getting-started
    - theme: alt
      text: 为什么应用本身就是运行时
      link: /zh/rfc/0001-app-as-runtime
features:
  - title: 运行时优先
    details: 正在运行的应用才是主体。Veya 读取活的页面，而不是源码树或截图。
    link: /zh/guide/what-is-veya
    linkText: 什么是 Veya
  - title: 带源码位置的证据
    details: 组件、状态、请求和错误都带着产生它的文件与行号，Agent 可以直接去改代码。
    link: /zh/guide/instrument-your-app
    linkText: 接入应用
  - title: 确定性信号
    details: R001–R009 把证据变成 finding，并附带 trace、组件、请求或产物。规则里没有模型参与。
    link: /zh/guide/signals
    linkText: 了解规则
  - title: 参考比较
    details: 在同一 viewport 下把活页面与参考构建比较：设计 tokens、computed CSS、几何和可选文本，带源码位置和截图。它是数值比较，不是像素评分。
    link: /zh/guide/mcp
    linkText: 比较页面
  - title: 可验证的场景
    details: 把流程保存成 JSON 场景——navigate、resize、click/expect 和 screenshot。它编译成协议命令，在第一次验证失败时停止，并返回逐步 trace id 和截图。
    link: /zh/guide/scenarios
    linkText: 运行场景
  - title: 面向 Agent 的 MCP
    details: 在 127.0.0.1:7317/mcp 上通过 Streamable HTTP 提供十四个工具。任何 MCP 客户端都能读取带预算的简报、检查、追踪、评估、比较、运行场景并操作正在运行的应用。
    link: /zh/guide/mcp
    linkText: 连接 Agent
---
