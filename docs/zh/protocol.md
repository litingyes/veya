# Veya 运行时协议 0.1

Veya 的每个参与者都说这套协议：接入版应用通过它上报，hub 存储并关联它，MCP 工具投影它，Agent 读取它。`packages/protocol/src/` 里的 zod 定义是唯一真相来源；英文版 [`docs/protocol.md`](/protocol) 与这些定义在 `packages/protocol/src/docs.test.ts` 中保持同步。

> 本页是英文规范的中文镜像。字段名、事件类型、规则 ID 和代码标识保持英文；发生歧义时以英文版和 zod schema 为准。

## Envelope

每个事件都是一个 envelope。

| 字段           | 类型                            | 含义                              |
| -------------- | ------------------------------- | --------------------------------- |
| `id`           | string                          | 事件身份，在 session 内唯一。     |
| `seq`          | integer                         | session 内的单调顺序，从 0 开始。 |
| `sessionId`    | string                          | 事件所属的 session。              |
| `traceId`      | string                          | 该事件源自的那次用户操作。        |
| `spanId`       | string                          | 发出该事件的工作单元。            |
| `parentSpanId` | string?                         | 导致该 span 的父 span。           |
| `t`            | integer                         | Epoch 毫秒。                      |
| `source`       | `runtime` \| `browser` \| `hub` | 哪个通道观察到了它。              |
| `type`         | event type                      | 下面列出的类型之一。              |
| `payload`      | JSON object                     | 类型相关字段。                    |

一条 trace 就是所有共享同一个 `traceId` 的 envelope，按 `seq` 排序。Agent 问“产品为什么这样做”时，读的就是这条因果链。

## Session

一个 session 就是一个接入过的页面。

| 字段        | 含义                            |
| ----------- | ------------------------------- |
| `id`        | session 身份。                  |
| `url`       | hello 时的页面 URL。            |
| `route`     | hello 时的页面 route。          |
| `title`     | 页面标题，已知时提供。          |
| `mode`      | `human`、`agent` 或 `managed`。 |
| `channel`   | runtime 与 CDP 状态。           |
| `viewport`  | hello 时的页面 viewport。       |
| `startedAt` | epoch 毫秒。                    |

桌面应用会打开一个人类产品窗口，以及一个使用独立持久 profile 的 Agent 产品窗口。preload 报告窗口类型，runtime 把它写进 `session.mode`。

每次页面加载都会创建一个 session。同一 `url` 且同一 `mode` 出现更新的 session 时，hub 会把旧 session 标记为 `replacedBy`，并把 `session.replaced` 事件写入新 session。同一 URL 的人类 session 和 Agent session 可以共存，不会互相替换。

## 事件类型

| 类型                        | 来源               | Payload                                                        |
| --------------------------- | ------------------ | -------------------------------------------------------------- |
| `session.hello`             | runtime            | `route`、`viewport`、`framework`、`channel`                    |
| `session.replaced`          | hub                | `reason`、`previousSessionId`                                  |
| `interaction.started`       | runtime            | `kind`（`click`、`input`、`submit`、`key`）、`target`、`label` |
| `interaction.completed`     | runtime            | `durationMs`、`outcome`（`ok`、`blocked`）                     |
| `state.changed`             | runtime            | `id`、`path`、`previous`、`current`                            |
| `network.request.started`   | runtime \| browser | `requestId`、`method`、`url`、`resourceType`                   |
| `network.request.completed` | runtime \| browser | `requestId`、`status`、`durationMs`、`size`                    |
| `network.request.failed`    | runtime \| browser | `requestId`、`message`、`durationMs`                           |
| `component.mounted`         | runtime            | `componentId`、`type`、`source`                                |
| `component.unmounted`       | runtime            | `componentId`                                                  |
| `error.uncaught`            | runtime \| browser | `message`、`stack`、`componentId`                              |
| `error.console`             | runtime \| browser | `level`、`message`                                             |
| `navigation.committed`      | browser            | `from`、`to`                                                   |
| `human.feedback`            | runtime            | `target`、`note`、`artifactId`                                 |
| `signal.raised`             | hub                | `signalId`、`rule`、`severity`                                 |
| `cdp.detached`              | hub                | `reason`                                                       |

## 组件

组件节点是应用对自己的描述，不是 DOM 的样子。

| 字段                                       | 含义                                                            |
| ------------------------------------------ | --------------------------------------------------------------- |
| `id`                                       | 语义身份，来自 `<AgentComponent id>`。                          |
| `type`                                     | 组件名，来自编译标记或 React 边界。                             |
| `purpose`                                  | 组件为什么存在，来自 `<AgentComponent purpose>`。               |
| `role`                                     | `primary-action`、`navigation`、`content`、`status` 或 `form`。 |
| `status`、`visible`、`disabled`、`loading` | 采集时的运行时状态。                                            |
| `dataStatus`                               | `idle`、`loading`、`ready` 或 `error`。                         |
| `source`                                   | 构建生成的 `{ file, line, column? }`，未知时为 `null`。         |
| `children`                                 | 嵌套组件，按渲染顺序。                                          |

`source: null` 是事实，不是需要填补的缺口。规则 `R008` 会报告构建从未标注的组件。

## Snapshot

`inspect` 返回一个 snapshot：协议版本、session、采集时间、URL 与 route、viewport、组件树、按状态 id 索引的业务状态、diagnostics，以及通道状态（`{ runtime, cdp }`）。

Diagnostics 包含观察到的错误、console 错误数、失败和慢请求、待处理请求数，以及运行时测量的 Web 性能条目。

## 上下文文档

`veya_context` 返回一个 `ContextDocument`，它是 session 快照历史和事件流的投影。它不是事件，也没有新增事件类型。

不带 `since` 时返回 baseline（`baseline: true`）；带上一次响应里的 cursor 时返回 diff（`baseline: false`）。两种文档里的 `signals` 都是当前失败项，不是 delta。

| 字段                 | baseline | diff | 含义                                                                                |
| -------------------- | -------- | ---- | ----------------------------------------------------------------------------------- |
| `cursor`             | 有       | 有   | 下一次调用要传回的 cursor。                                                         |
| `generatedAt`        | 有       | 有   | 编译时间。                                                                          |
| `baselineReason`     | 可选     | 无   | 传入 cursor 找不到时为 `cursor_unavailable`。                                       |
| `since`              | 无       | 有   | 调用方传入的 cursor。                                                               |
| `budget`             | 有       | 有   | `maxBytes`、精确的 UTF-8 `usedBytes` 和 `truncated`。                               |
| `page`               | 有       | 有   | snapshot 时间、URL、route、标题、mode、viewport、通道和最后一次 probe 的 viewport。 |
| `signals`            | 有       | 有   | 当前失败信号及其证据。                                                              |
| `components`         | 有       | 无   | 扁平、前序的组件轮廓，带 `parentId` 和 `source`。                                   |
| `state`              | 有       | 无   | 业务状态，以顶层 state id 为粒度打包。                                              |
| `diagnostics`        | 有       | 无   | 计数器、失败与慢请求、错误和性能数据。                                              |
| `events`             | 有       | 无   | 最近事件摘要。                                                                      |
| `changes.components` | 无       | 有   | `added`、`removed` 和 `changed`。                                                   |
| `changes.state`      | 无       | 有   | `path`、`previous` 和 `current`。                                                   |
| `changes.events`     | 无       | 有   | `since` 之后的事件摘要。                                                            |
| `omitted`            | 有       | 有   | 各 section 被省略的候选数量。                                                       |
| `next`               | 有       | 有   | 能取回被省略内容的工具调用。                                                        |

cursor 是不透明的、session 作用域的。它指向有界历史中的一个快照，默认 32 个点。未知、过期或来自别的 session 的 cursor 会返回 baseline 和 `baselineReason: "cursor_unavailable"`，不是错误。

预算单位是 compact JSON 的 UTF-8 字节。`usedBytes` 是精确值，`truncated` 表示是否有内容被省略。打包优先级是：失败信号、有问题组件、状态、diagnostics、导航组件、最近事件、其余组件。

`components` 省略 `bounds`、`props` 和 `children`；`source: null` 作为事实保留。`events` 是带 `seq`、`t`、`type`、`traceId` 和 `summary` 的摘要，不是事件 payload。简报从不 probe：布局信号复用上一次 probe 的结果，`page.probe` 在有 probe 时报告其 viewport。

该文档是协议 0.1 的加法。没有新增事件类型，也没有改变 `PROTOCOL_VERSION`。

## 信号

信号是带证据的确定性 finding。`status` 是 `pass` 或 `fail`；`severity` 是 `critical`、`high`、`medium` 或 `low`；`evidence` 指向证明它的 trace、组件、源码文件、请求或产物。

| 规则   | 标题                               | 严重级别 |
| ------ | ---------------------------------- | -------- |
| `R001` | Uncaught error                     | critical |
| `R002` | Console error                      | medium   |
| `R003` | Failed request                     | high     |
| `R004` | Stuck loading                      | high     |
| `R005` | Horizontal overflow                | medium   |
| `R006` | Interactive control without a name | medium   |
| `R007` | Low text contrast                  | low      |
| `R008` | Component without source mapping   | low      |

## 命令

命令是 `navigate`、`click`、`resize`、`screenshot` 或 `perform` 之一，可带 `target`、`value`、`steps` 和 `timeoutMs`。

`perform` 执行有序步骤列表。步骤要么是 `{ "kind": "click", "target" }`，要么是 `{ "kind": "expect", "expect": { "events", "state" } }`。列表以 click 开头，至少包含一个 expect，最多 12 步。expect 步骤等待最近一次点击 trace 中的事件类型，并等待当前点路径状态匹配。第一个未满足的期望会停止列表。

命令结果报告 `ok`、action、最后一次点击产生的 `traceId`、验证时观察到的事件、其中的状态变化、逐步结果、证据产物，以及带稳定 `code` 和失败 `stepIndex` 的错误。只有全部期望成立，`perform` 才返回 `ok: true`；点击生效不等于产品行为正确。`timeoutMs` 是每个 expect 步骤的等待预算，不是整张列表的预算。

## 兼容性

`PROTOCOL_VERSION` 是 `0.1`。hub 接受协议主版本匹配的 session；版本不匹配时会记录到 session 通道，而不是丢弃证据。
