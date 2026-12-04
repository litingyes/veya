---
title: 故障排查
description: 处理端口、session、接入、CDP 和 MCP 的常见问题。
---

# 故障排查

第一条规则最重要：**应用必须在运行**。hub、MCP 端点和证据存储都在 Electron 进程里。没有应用，CLI 或 MCP 客户端无法检查产品。

## 应用没有运行

症状：

- MCP 客户端连不上 `127.0.0.1:7317`。
- 控制台是空的。
- command 返回没有连接 session。

处理：

```bash
pnpm dev
```

等待 `veya:ready`。如果进程退出，查看 `veya:error` 行。应用会明确打印这一行，而不是挂起。

## 端口被占用

| 端口   | 归属                            |
| ------ | ------------------------------- |
| `5173` | 待开发应用（`pnpm dev:demo`）。 |
| `5174` | 控制台 dev server。             |
| `7317` | hub 和 MCP 端点。               |
| `5175` | 本文档站（`pnpm docs:dev`）。   |

如果 `7317` 被占用，给应用和 MCP 客户端一起换端口：

```bash
VEYA_HUB_PORT=7417 pnpm dev
```

MCP URL 变成 `http://127.0.0.1:7417/mcp`。控制台内置的 hub URL 固定为 `7317`，所以 v0.1 的控制台面板不会跟随自定义端口，但 MCP 端点会。

如果 `5173` 被占用，demo 会因为 `strictPort` 启动失败。停掉占用的进程，或者同时修改 demo 端口和 `VEYA_TARGET`。

## Electron 安装

`pnpm install` 会下载 Electron 二进制。下载被阻断时，使用镜像并重新安装：

```bash
ELECTRON_MIRROR=https://registry.npmmirror.com/-/binary/electron/ pnpm install
```

如果仍然缺二进制，删除 `node_modules` 里的 Electron 包后重装。Electron 下载失败是安装失败，不是应用错误。

## 没有产品 session

症状：

- `veya_sessions` 返回空列表。
- 控制台显示 "No product session yet"。

检查：

1. 人类和 Agent 产品窗口都已打开并加载。默认目标是 `VEYA_TARGET` 和 `VEYA_AGENT_TARGET`（未修改时是 `http://127.0.0.1:5173`）。
2. 使用 demo 时，`pnpm dev:demo` 正在运行。
3. 页面接入了 `@veya/vite-plugin`，且插件在 serve 模式生效。
4. 如果你期待组件、状态和源码，页面应是接入了 `@veya/vite-plugin` 的 Vite + React 应用。没有运行时的页面仍会创建黑盒 session。
5. 运行时能访问 `ws://127.0.0.1:7317/v1/runtime`。自定义 hub 端口时同步修改 `hubUrl`。

`pnpm dev` 每秒重试两个产品 URL，所以先启动它再启动 demo 也没问题。`veya_sessions` 应该显示一个 `mode: human` 和一个 `mode: agent` session。

## Agent 窗口不见了

如果 `veya_sessions` 里没有 `mode: agent` 的 session，或者 Agent 窗口一直是空白：

- `VEYA_AGENT_TARGET` 必须指向接入过的页面；默认等于 `VEYA_TARGET`。
- Agent 窗口使用 `.cache/electron-user-data/Partitions` 下的 `persist:veya-agent` partition。如果旧 profile 卡住，清掉那个目录。
- Veya preload 必须暴露窗口类型。自定义 Electron shell 如果不用 `apps/desktop/electron/preload.ts`，所有窗口都会报告 `human`，两个 session 会互相替换。
- 两个窗口都有 session；没有插件的页面在两个窗口里都是黑盒，没有组件和状态。

不传 `sessionId` 时，MCP 工具默认操作最新的 Agent session。如果工具作用到了错误的页面，传 `veya_sessions` 里的 session id。

## 没有 snapshot

如果 `veya_inspect` 或 `veya_context` 返回 `null`，session 存在，但 hub 还没有收到 snapshot。

常见原因：

- 页面刚加载；等运行时 hello 和第一份 snapshot 到达后重试。
- 运行时发出了格式错误的 snapshot；检查浏览器 console 和 hub 日志。
- 运行时没有运行。没有插件时 session 是黑盒：有页面轮廓，但没有组件和状态。

## 上下文简报退回 baseline 或被截断

- `baseline: true` 且 `baselineReason: "cursor_unavailable"`，说明 cursor 早于最近 32 个快照、来自别的 session，或者 hub 重启过。这不是错误；用新的 `cursor` 继续。
- `budget.truncated: true` 且 `omitted` 非零，说明简报在预算内装不下全部内容。提高 `maxBytes`（最大 65536），或者按 `next` 调 `veya_inspect`、`veya_events`、`veya_state` 或 `veya_signals`。
- 简报只报告当前失败信号，不做 probe。需要新的布局和无障碍检查时，带 `viewport` 调用 `veya_signals`。
- 读取简报不会创建历史点，所以控制台轮询不会让 Agent 的 cursor 失效。

## 组件没有 source

`source: null` 是事实，不是需要补上的缺失字段。它表示构建没有标注该组件。

检查：

- 组件是通过插件 transform 过的 JSX 渲染的。
- 组件在 `AgentComponent` 内；单独一个 `data-veya-id` 不会创建组件节点。
- 文件在 Vite 项目根目录内，并在 dev 期被 transform。
- 组件不是由绕过插件的库创建的。

信号 R008 会报告所有没有源码位置的组件。

## MCP 连不上

- 确认应用在运行，并且打印了 `veya:ready`。
- 确认 URL 是 `http://127.0.0.1:7317/mcp`，或者自定义的 `VEYA_HUB_PORT`。
- 使用客户端的 Streamable HTTP 传输。有些客户端需要显式写 `"type": "http"`。
- 如果客户端把 `localhost` 解析成 IPv6，而服务端只监听 IPv4，改用 `127.0.0.1`。
- 端点没有鉴权，它不是远程服务。

## `veya_perform` 返回 `ok: false`

读 `error.code`、`error.stepIndex` 和 `error.missing`：

- `expectation_timeout` —— `stepIndex` 指向的步骤在 `timeoutMs` 内没有看到预期事件或状态。对照产品流程检查该步骤；后续步骤没有执行。完整 trace 仍可通过 `veya_trace` 读取。
- `action_unavailable` —— `stepIndex` 指向的点击目标没找到，或者点击失败。检查语义 id 或 selector。
- `steps_required` —— perform command 没有携带步骤列表。
- `target_required` —— click command 没有携带 target。
- `host_unavailable` —— 操作需要一个拥有该 session 的窗口，但当前 hub 没有。

点击成功不等于行为成功。如果期望状态写错了，先修那一步，再判断产品是否有问题。

## scenario 没有验证通过

报告包含 `ok`、已执行的步骤和第一个 `error`。读 `error.code`、`error.stepIndex` 和 `missing`：

- `expectation_timeout` —— `stepIndex` 指向的步骤在 `timeoutMs` 内没有看到预期事件或状态。`stepIndex` 是场景下标，不是编译后 `perform` 内部的下标；后续步骤没有执行。
- `action_unavailable` —— 点击目标没找到，或者点击失败。检查 `data-veya-id` 或 selector。
- `unsupported_without_runtime` —— 在黑盒页面上做 state 期望。改用 `events` 期望，或把场景跑在接入了运行时的构建上。
- `navigate_timeout` —— 页面已加载，但一直没有上报导航。确认 URL 可访问后重试；recorder 会上报加载。
- `host_unavailable` —— `navigate`、`resize` 或 `screenshot` 需要窗口；独立 hub 没有窗口。
- `command_failed` —— 命令抛出异常，例如 DevTools 打开时截图失败。

文档校验失败时 hub 返回 400、CLI 退出 3，并且不会执行。合法文档没有验证通过时退出 1，并打印失败步骤。

## 信号全部 pass

pass 可能只是规则没有证据可看。

- R005 和 R006 需要 Electron host 可用时调用 `veya_signals` 并传 `viewport`。
- v0.1 的内置 host 不为 R007 提供对比度样本，所以它默认 pass。
- R009 需要一次完成的 `veya_visual`；没有比较时它以“未采集视觉比较”pass。
- R003 和 R004 需要失败请求。还没加载数据的页面没有可报告的内容。
- R008 只对应用真正上报的组件生效；没有运行时时它会报告“不适用”。

先与产品交互，再带 viewport 运行规则。

## 截图和探测失败

截图、输入分发、几何和 viewport 探测都通过 `webContents.debugger` 上的 Chrome DevTools Protocol 工作。在某个产品窗口打开 DevTools 可能会把那个窗口的 debugger session 从应用手里拿走。截图和 probe 使用拥有该 session 的窗口。

关闭 DevTools 后重试。客户端会在下一次命令时重新 attach。v0.1 不会发出 `cdp.detached` 时间线事件，所以探测失败时应重试，而不是去时间线里找条目。

独立 hub 没有可用的产品窗口，不能截图或运行 viewport 探测。

## 视觉比较失败

`veya_visual` 在报告里返回 `error.code`：

- `host_unavailable` —— hub 没有可比较的参考窗口。内置桌面应用提供参考窗口；独立 hub 没有。
- `reference_unavailable` 或 `reference_timeout` —— 参考 URL 在 `timeoutMs` 内无法加载或稳定。确认参考构建已启动并且应用可达。
- `viewport_mismatch` —— 活页面和参考页面的实际内部尺寸不同，通常是滚动条差异。换一个两者都放得下的 viewport。
- target 为 `missing_live`、`missing_reference` 或 `missing_both` —— 该页面里没有这个 selector 或 `data-veya-id`。使用两个页面共有的 target。
- `live_unavailable`、`probe_failed` 或 `capture_failed` —— 某个窗口的 CDP 侧失败；关闭 DevTools 后重试。

工具会把活窗口调整到 viewport 并保持在那里。参考窗口隐藏，且从不成为 session。错误报告不会替换上一次完成的比较；`R009` 继续报告上一次。像素级图像 diff 和设计文件导入不属于 v0.1。

## 控制台显示旧 session

桌面宿主在每个窗口的刷新和导航之间保持同一个 session。独立 runtime session 在同一 URL 且同一 mode 出现新 session 时才会被替换，hub 会把旧的标记为 `replacedBy`。人类和 Agent session 可以共存；控制台跟随选中的 session，默认是人类 session。

如果需要旧证据，在刷新前按 session id 查询。`.veya/` 下的 JSONL 存储保留了已经写入的内容，但应用重启后内存中的 registry 会清空。

## 没有 Fast Refresh

Vite+ 内联了 Vite，`@vitejs/plugin-react` 无法解析它，Veya 插件保持自包含。保存文件会刷新页面，而不是热更新。桌面 session 会跨刷新保留，这是预期行为。

## 重置本地状态

hub 默认写入 `.veya/`。要从干净状态开始：

1. 停止应用。
2. 如果不再需要证据，删除 `.veya/`。
3. 重新启动应用。

session 由运行中的 hub 保存在内存里；即使 JSONL 文件还在，重启应用也会清空 session。Agent 窗口的 profile 位于 `.cache/electron-user-data/Partitions`；想要干净的 Agent profile 时单独删除那个目录。

## 文档站

- `pnpm docs:dev` 在 `http://127.0.0.1:5175` 提供文档。
- `pnpm docs:build` 输出到 `docs/.vitepress/dist`。
- `pnpm docs:preview` 提供生产构建预览。
- 缺少中文页面会让 `pnpm check` 通过 i18n parity 测试失败。

## 安装后的应用

- **macOS 拒绝打开应用。** 它是 ad-hoc 签名、未公证。右键应用并选择 **打开**，或者运行 `xattr -dr com.apple.quarantine /Applications/Veya.app`。
- **找不到 `veya`。** 首次启动后开一个新终端。控制台顶部会显示安装路径；`VEYA_CLI_DIR` 可以指定目录，`VEYA_SKIP_CLI_INSTALL=1` 跳过安装。如果目录不在 `PATH` 中，安装器会向 `~/.zshrc` 追加 `# >>> veya cli >>>` 块。
- **Release 没有 dmg。** workflow 总会产出 zip；dmg 是可选的，取决于 runner 上的 `hdiutil`。
- **控制台没有页面。** 在 Target 输入框填入 URL 并按 Open。下载的构建默认打开 `about:blank`。
- **数据位置不对。** 打包应用写到 `~/Library/Application Support/Veya/data`；测试时可用 `VEYA_DATA_DIR` 覆盖。

## v0.1 已知缺口

- 只有 macOS：应用是 ad-hoc 签名、未公证；没有 Windows/Linux 构建、自动更新或发布到 npm 的包。
- CLI 由应用在首次启动时安装；还没有独立的 CLI 包。MCP 是 HTTP。
- 时间线里没有 `cdp.detached` 事件。
- 内置 host 不为 R007 提供对比度样本。
- 没有像素级视觉 diff 或设计文件导入；`veya_visual` 对可达的参考页面做数值比较。
- 没有 Fast Refresh。
- 没有 LLM 视觉或 UX 评审。

后续计划见[路线图](/zh/roadmap)。

## 下一步

- [快速开始](/zh/guide/getting-started)
- [接入你的应用](/zh/guide/instrument-your-app)
- [信号](/zh/guide/signals)
