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

| 字段        | 含义                                    |
| ----------- | --------------------------------------- |
| `id`        | session 身份。                          |
| `url`       | hello 时的页面 URL。                    |
| `route`     | hello 时的页面 route。                  |
| `title`     | 页面标题，已知时提供。                  |
| `mode`      | `human`、`agent` 或 `managed`。         |
| `origin`    | 窗口创建时为 `host`，否则为 `runtime`。 |
| `channel`   | runtime 与 CDP 状态。                   |
| `viewport`  | hello 时的页面 viewport。               |
| `startedAt` | epoch 毫秒。                            |

桌面应用会打开一个人类产品窗口，以及一个使用独立持久 profile 的 Agent 产品窗口。preload 报告窗口类型和宿主分配的 session id，runtime 把它们写进 `session.mode` 和 `session.id`。

session 属于窗口。宿主在页面加载前创建它，此时 `channel.runtime: false`，只有 CDP 证据。页面里的 runtime 启动时用同一个 id 发 `session.hello`，hub 原地升级这个 session：`channel.runtime` 变成 `true`，已有的 CDP 事件和 outline 保留。没有宿主的页面（普通浏览器标签）用自己的 id 创建 session；同一 `url` 且同一 `mode` 出现更新的 session 时，hub 把旧 session 标记为 `replacedBy`。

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
| `navigation.failed`         | browser            | `url`、`code`、`description`                                   |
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

## 页面轮廓

没有 runtime 的页面仍然有结构。`snapshot.outline` 是宿主能从 DOM 证明的可见元素的扁平、限量列表：角色、可访问名称、文本、selector、bounds 和控件状态。它是启发式的，不是 DOM；selector 只是尽力而为的定位符，`data-veya-id` 是唯一稳定的身份。

轮廓默认最多 80 个元素（上限 200）。它是组件树的黑盒对应物：组件说明应用想表达什么，轮廓说明页面显示了什么。

## Snapshot

`inspect` 返回一个 snapshot：协议版本、session、采集时间、URL 与 route、viewport、组件树、页面轮廓、按状态 id 索引的业务状态、diagnostics，以及通道状态（`{ runtime, cdp }`）。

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
| `capabilities`       | 有       | 有   | `evidence`（`black-box`/`white-box`）以及哪些证据 section 存在。                    |
| `signals`            | 有       | 有   | 当前失败信号及其证据。                                                              |
| `outline`            | 有       | 无   | 没有 runtime 时仍然存在的页面轮廓。                                                 |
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
| `R009` | Reference design mismatch          | medium   |

## 命令

命令是 `navigate`、`click`、`resize`、`screenshot` 或 `perform` 之一，可带 `target`、`value`、`steps` 和 `timeoutMs`。

`perform` 执行有序步骤列表。步骤要么是 `{ "kind": "click", "target" }`，要么是 `{ "kind": "expect", "expect": { "events", "state" } }`。列表以 click 开头，至少包含一个 expect，最多 12 步。expect 步骤等待最近一次点击 trace 中的事件类型，并等待当前点路径状态匹配。第一个未满足的期望会停止列表。

命令结果报告 `ok`、action、最后一次点击产生的 `traceId`、验证时观察到的事件、其中的状态变化、逐步结果、证据产物，以及带稳定 `code` 和失败 `stepIndex` 的错误。只有全部期望成立，`perform` 才返回 `ok: true`；点击生效不等于产品行为正确。`timeoutMs` 是每个 expect 步骤的等待预算，不是整张列表的预算。

## 场景

场景是 `POST /v1/sessions/:id/scenario` 接受的命名文档，不是新的 wire 消息。它包含 `navigate`、`resize`、`click`、`expect` 和 `screenshot` 步骤。hub 把它编译成上面的命令——一次 click 及其 expect 变成一个 `perform`，其他步骤一一对应——然后在一个 session 上按序执行编译结果。

每个 click 都必须在下一个 click，或下一个 `navigate`、`resize`、`screenshot` 之前，至少有一个 `expect`；`expect` 只出现在这样的组合里。一个组合最多 12 步，整份文档最多 24 步和 12 张截图。`timeoutMs` 为 1–60 秒（默认 10），是每个 expect 以及导航就绪等待的预算。`navigate` 之后，执行器会等新的 `session.hello`、`navigation.committed` 事件或一份新 snapshot 再继续；都没有时报告 `navigate_timeout`。

报告包含 `ok`、名称与 session、`startedAt`/`finishedAt`、已执行的步骤（`index`、`kind`、`ok`、`traceId`、`artifactId`、`label`、`missing`、`error`），以及带场景 `stepIndex` 的第一个 `error`。执行在第一次失败时停止，所以后面的步骤不存在。报告不是事件，不新增事件类型，也不存入 session；`traceId` 和 `artifactId` 是证据句柄。

## 视觉比较

桌面应用保持一个隐藏的参考窗口。`POST /v1/sessions/:id/visual` 在该窗口中加载参考页面，并在同一 viewport 下与活页面比较。参考窗口有自己的内存 profile，从不注册 session：preload 把它标记为 `reference`，运行时在该窗口中保持惰性。

请求形如：

```json
{
  "reference": "http://127.0.0.1:5173/?reference=1",
  "targets": [
    {
      "target": "[data-veya-id=\"dashboard.revenue\"] .muted",
      "compareText": false
    }
  ],
  "viewport": { "width": 1440, "height": 900 },
  "timeoutMs": 10000,
  "tolerancePx": 1
}
```

`reference` 是 http(s) URL。`targets` 有 1–12 项；每项是语义 `data-veya-id` 或 CSS selector，可带 `properties`（要比较的 computed CSS 属性；默认是一组视觉属性）和 `compareText`（默认 false）。`viewport` 默认 1440×900；`timeoutMs` 是加载与稳定等待的总预算（默认 10000，最大 30000）；`tolerancePx` 是几何容差（默认 1，最大 8）。活窗口会像布局探测一样调整到该 viewport。每次比较都会重新加载参考页面。

探测返回两个页面各自在文档根上计算出的 CSS 自定义属性（最多 200 个，超过时 `tokensTruncated`），以及每个 target 的 found、bounds、请求的 computed styles、可选文本、最近的 `data-veya-id` 和最近的 `data-veya-loc`。比较是数值化的：token 按名称；style 按精确的 computed 字符串；bounds 按 x/y/width/height 与 `tolerancePx`；文本仅在请求时比较。任一侧缺少 target 即为差异。活页面与参考页面的实际 viewport（宽、高、dpr）必须一致；否则报告带 `error.code: "viewport_mismatch"`，不做 target 比较。

报告包含 `ok`、参考 URL、请求的 viewport、比较时间、每个 target 的 `status`（`match`、`difference`、`missing_live`、`missing_reference` 或 `missing_both`）、活页面侧的 `componentId` 与 `source`、`differences`（`kind` 为 `style`、`geometry`、`text` 或 `missing_target`，带 `property`、`expected`、`actual`）、token 变化（`changed`、`missing`、`extra`、`truncated`）、`mismatches` 计数（target 差异加 changed 和 missing token；extra token 仅供参考）、两个截图产物 id（`artifacts.live`、`artifacts.reference`），以及可选的稳定 `error.code`。只有没有错误且没有差异时 `ok` 才为 true。错误码有 `host_unavailable`、`reference_unavailable`、`reference_timeout`、`live_unavailable`、`probe_failed`、`capture_failed`、`viewport_mismatch` 和 `visual_failed`。

报告不是事件，也不新增事件类型。它作为该 session 最近一次完成的视觉比较保存，并在 `GET /v1/sessions/:id` 的 `visual` 中返回；以错误结束的比较不会替换上一次完成。规则 `R009` 报告最近一次完成比较中的差异。

## 兼容性

`PROTOCOL_VERSION` 是 `0.1`。hub 接受协议主版本匹配的 session；版本不匹配时会记录到 session 通道，而不是丢弃证据。
