# 决策记录

`Status` 是设计结论，`Implementation` 是 v0.1 落地到哪里。

- **Accepted**：已决定，已实现。
- **Proposed**：方向已同意，尚未构建。
- **Deferred**：故意推迟。
- **Blocked**：已决定，但环境阻止了实现。

> 这是设计记录。当前代码实际交付的行为，以[用户指南](/zh/guide/what-is-veya)为准。

## D —— 架构

| ID    | 决策                                                                                                                                                                                                                                                                                                                                                                                     | 状态     | 实现                |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------- |
| D-001 | 十个包加两个应用；`@veya/protocol` 是唯一的跨边界契约                                                                                                                                                                                                                                                                                                                                    | Accepted | Done                |
| D-002 | 桌面应用就是运行时：它的 Chromium 渲染待开发产品                                                                                                                                                                                                                                                                                                                                         | Accepted | Done                |
| D-003 | 不做 Chromium fork；使用 Electron 自带浏览器加 CDP                                                                                                                                                                                                                                                                                                                                       | Accepted | Done                |
| D-004 | 不用 Playwright，也不用系统 Chrome；下载不可达，浏览器由应用拥有                                                                                                                                                                                                                                                                                                                         | Accepted | Done                |
| D-005 | MCP 由应用在 `POST /mcp` 提供（Streamable HTTP，无状态）；`veya mcp` 是 stdio 桥                                                                                                                                                                                                                                                                                                         | Accepted | Done                |
| D-006 | hub 和 MCP 只监听 `127.0.0.1`，无鉴权：本地开发工具                                                                                                                                                                                                                                                                                                                                      | Accepted | Done                |
| D-007 | 只在开发构建中注入                                                                                                                                                                                                                                                                                                                                                                       | Accepted | Done                |
| D-008 | 确定性信号优先；LLM 评审是之后独立的一层                                                                                                                                                                                                                                                                                                                                                 | Accepted | Done                |
| D-009 | 不用 `@vitejs/plugin-react`：Vite+ 内联 Vite，插件必须保持自包含                                                                                                                                                                                                                                                                                                                         | Accepted | Done                |
| D-010 | Electron 主进程由 `vite-plugin-electron` 构建；应用拥有产品窗口、控制台、hub 和 MCP host                                                                                                                                                                                                                                                                                                 | Accepted | Done；`test/e2e` 绿 |
| D-011 | 上下文按需编译成带预算的简报：`@veya/context` 投影最新 snapshot 与事件，hub 保存有界快照历史供 cursor 使用，控制台读取同一份文档                                                                                                                                                                                                                                                         | Accepted | Done                |
| D-012 | 桌面应用打开默认 profile 的人类产品窗口，以及使用 `persist:veya-agent` 的 Agent 产品窗口；preload 标记窗口类型，`session.mode` 把命令路由到对应 host，MCP 默认操作 Agent session，控制台默认跟随人类 session 并提供选择器                                                                                                                                                                | Accepted | Done                |
| D-013 | hub 只对桌面应用传给 `serveHub` 的 renderer origin 返回 CORS 头，使控制台能从 Vite dev server 轮询 hub；其他 origin 不返回 CORS 头                                                                                                                                                                                                                                                       | Accepted | Done                |
| D-014 | 视觉比较在隐藏的参考窗口中进行，使用同一 viewport：设计 tokens、computed CSS、几何和可选文本，附活页面与参考页面截图。参考窗口保持惰性且从不注册 session；比较串行执行，保留最近一次完成的报告                                                                                                                                                                                           | Accepted | Done                |
| D-015 | session 属于窗口，而不属于构建产物：宿主在页面加载前用纯 CDP 证据创建它；runtime 用同一个 session id 打招呼时原地升级。`snapshot.outline` 是限量、启发式的黑盒结构；`context.capabilities` 说明存在哪些证据；没有运行时时 R004、R008 以“不适用”pass。                                                                                                                                    | Accepted | Done                |
| D-016 | CLI 是 `packages/cli` 里的薄 HTTP 客户端，从 checkout 用 `vpx` 运行；应用启动时写 `~/.veya/runtime.json` 供发现，退出时删除。CLI 不拥有 transport 或 session 状态，MCP 端点保持 HTTP。                                                                                                                                                                                                   | Accepted | Done                |
| D-017 | macOS 发布由 `apps/desktop/build/package-macos.ts` 构建：复制 `Electron.app`、重命名可执行文件、写入 `Contents/Resources/app`、ad-hoc 签名、打 zip，`hdiutil` 可用时再生成 dmg。GitHub Actions 在 `v*` tag 上构建 draft release。v0.1 不做公证、自动更新或 Windows/Linux。                                                                                                               | Accepted | Done                |
| D-018 | 发布包自带可独立运行的 CLI，并在发布前设门禁：`pack.deps.alwaysBundle` 把 `@veya/protocol` 与 `zod` 内联进 `Contents/Resources/cli`；`package-macos.ts` 要求 tag 等于 `v<version>`、随包分发 Electron 与 Apache-2.0 许可证、ad-hoc 签名并校验封签、生成 SHA-256 校验和；`verify-macos.ts` 解压 zip、headless 启动并运行其中的 CLI 后才创建 draft release。仅 arm64；不做公证或自动更新。 | Accepted | Done                |

D-010 在首次构建时被阻塞：`require("electron")` 返回包路径字符串，ESM named exports 缺失。`vite-plugin-electron` 现在负责构建主进程，验收套件直接驱动真实应用。

## V —— 工具链

| ID    | 决策                                                                                                                                                                                             | 状态     | 实现 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ---- |
| V-010 | Vite+ 是工具链：一个 `vite.config.ts` 承载 fmt、lint、staged、run 和 test；`vp check` = Oxfmt + Oxlint + tsrs                                                                                    | Accepted | Done |
| V-011 | 启用 landmines 规则并设置 `denyWarnings: true`；内置 Oxlint 限定在 correctness、suspicious 和 perf                                                                                               | Accepted | Done |
| V-012 | Node 直接运行 TypeScript；测试从 `vite-plus/test` 导入；不单独依赖 vitest                                                                                                                        | Accepted | Done |
| V-013 | `test/`（单数）只放跨功能套件；单元测试与被测对象放在一起                                                                                                                                        | Accepted | Done |
| V-014 | 对外文档是 VitePress 1.6 站点，内容来自 `docs/`：英文在根目录，中文在 `zh/`，内部计划排除，i18n parity 和生产构建纳入 `pnpm check`                                                               | Accepted | Done |
| V-015 | 控制台 UI 使用 shadcn/ui 与 Tailwind CSS v4，由 preset `b0`（Nova、neutral、Inter、Lucide）在 Base UI 上生成；组件源码 vendored 在 `apps/desktop/src/components/ui`，控制台保持深色 neutral 主题 | Accepted | Done |

`@/*` 指向 `apps/desktop/src`，且不设 `baseUrl`（tsrs 遇到 `baseUrl` 会跳过类型检查）；因此手写的 `@/` 导入带显式 `.tsx`/`.ts` 后缀，与仓库的 `nodenext` 解析一致。之后用 `shadcn add` 新增的组件，其 `@/` 导入也需要同样的后缀。

## T —— 协议

| ID    | 决策                                                                                                                                                                   | 状态     | 实现 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---- |
| T-001 | 每个事件一个 envelope：`seq`、`sessionId`、`traceId`、`spanId`、`source`、`type`、`payload`                                                                            | Accepted | Done |
| T-002 | `traceId` 把一次用户操作与它引发的每个请求、状态变化和组件连接起来                                                                                                     | Accepted | Done |
| T-003 | snapshot 中的组件用 `source: null` 表示未知，而不是缺分支；`R008` 报告它们                                                                                             | Accepted | Done |
| T-004 | 不可序列化的状态会被安全处理（`Date`、`Map`、`Set`、循环引用），绝不抛出                                                                                               | Accepted | Done |
| T-005 | 信号同时返回 pass 和 fail；只有失败项带证据                                                                                                                            | Accepted | Done |
| T-006 | `ContextDocument` 是协议 0.1 的加法投影：不新增事件类型、不升版本；cursor 是不透明的 session 快照指针                                                                  | Accepted | Done |
| T-007 | `session.mode` 是路由判别字段：同 URL 替换按 mode 隔离，人类与 Agent session 可以共存；不需要新增字段                                                                  | Accepted | Done |
| T-008 | `perform` 是有序的 click/expect 步骤列表：每个期望作用于最近一次点击的 trace，第一个失败即停止，`timeoutMs` 按每个期望计算；单 target 形状在 v0.1 前被替换，不保留别名 | Accepted | Done |
| T-009 | `veya_visual` 是协议 0.1 的加法查询：新增报告类型和 `R009`，不新增事件类型、不升版本；最近一次完成的报告保存在 session 上，由 `R009` 报告                              | Accepted | Done |

## 推迟

- Scenario DSL 和故障注入。
- 以人工评审校准的 LLM 视觉与 UX 评审。
- 像素级视觉 diff、设计图导入、命名视觉基线和需要鉴权的参考页面。
- 状态空间探索和回归生成。
- Electron Web 运行时之外的桌面和移动运行时。
- 应用打包、SQLite、OpenTelemetry 导出。
- VitePress 2 稳定后升级。
