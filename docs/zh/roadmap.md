# 路线图

## M0 —— 初始化

- [x] Vite+ 工具链：一个配置、hooks、staged 检查和 landmines 规则
- [x] `@veya/protocol`，文档参考由测试约束
- [x] 页面内传感器：trace、组件、网络、错误、状态、传输
- [x] React 边界、状态桥和错误边界
- [x] Vite 插件：运行时注入和 JSX 源码标注
- [x] 带植入缺陷的接入版 dashboard
- [x] 基于可注入 target 的 CDP 客户端
- [x] Hub：session、证据存储、SSE、带期望的 command
- [x] 信号 R001–R008
- [x] 九个 MCP 工具，支持 HTTP 和 stdio
- [x] Electron 控制台和产品窗口（shell 可构建；见 D-010）
- [x] 英文与简体中文对外文档站
- [x] 针对真实 Electron 应用的验收套件全绿

## M1 —— 上下文编译（已完成）

- [x] 增量上下文 diff：`veya_context` 的 baseline 与 diff 两种文档。
- [x] 有预算的上下文：默认 8 KiB、UTF-8 字节、显式 `omitted` 与 `next`。
- [x] 带独立 profile 的 Agent 窗口，与人类窗口分开。
- [x] `perform` 表达为有序 click/expect 步骤列表，并返回逐步结果。
- [x] 会话属于窗口：任意页面都是黑盒 session，runtime 在原地把它升级。
- [x] 基于 hub HTTP API 的 CLI、发现文件、`veya_survey` 与 `veya_capabilities`。
- [x] macOS 应用包、首次启动安装 CLI、GitHub Release workflow。

## M2 —— 判断

- [x] 与参考页面做视觉比较，带 tokens 和 computed CSS。
- 任务模拟式 UX 评审，记录为证据而不是分数。
- [x] Scenario DSL，编译成协议里的 command。

## M3 —— 探索

- 通过 CDP 做故障注入：延迟、500、空数据和超大响应。
- 状态空间探索，覆盖组件状态。
- 从探索结果生成回归套件。
