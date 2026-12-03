---
title: 接入你的应用
description: 为 Vite + React 应用加入 Veya 运行时、Provider、组件边界、状态桥和源码标注。
---

# 接入你的应用

Veya 的白盒通道来自三个包：

- `@veya/vite-plugin` —— 在开发期注入运行时，并给 JSX host 元素标注源码位置。
- `@veya/runtime` —— 页面内的传感器和传输。
- `@veya/react` —— Provider、组件边界、状态桥和错误边界。

这里的一切都**只用于开发**。不要把 `@veya/*` 或虚拟运行时模块带进生产构建。

## 要求

- Vite+（Vite）和 React 19。
- 应用由 Vite dev server 提供。插件使用 `apply: "serve"`。
- 应用和运行中的 Veya 在同一台机器上，hub 可通过 `ws://127.0.0.1:7317/v1/runtime` 访问。

每个页面都有黑盒 session。插件增加的是白盒通道：组件边界、业务状态、源码位置和 trace。没有运行时的页面仍然有页面轮廓和 CDP 证据，工具照常可用；`veya_context` 会在 `capabilities` 里说明缺了哪些 section。

## 1. 加入 Vite 插件

```ts
import { defineConfig } from "vite-plus";
import { veyaPlugin } from "@veya/vite-plugin";

export default defineConfig({
  plugins: [
    veyaPlugin({
      hubUrl: "ws://127.0.0.1:7317/v1/runtime",
      appName: "my-app",
    }),
  ],
});
```

`veyaPlugin` 接受：

| 选项      | 含义                                                             |
| --------- | ---------------------------------------------------------------- |
| `hubUrl`  | 运行时 WebSocket 地址。不填时运行时只在本地收集，不向 hub 发送。 |
| `appName` | 在 `session.hello` 中上报，多个应用共用 hub 时有用。             |
| `enabled` | 设为 `false` 时关闭 JSX 标注和 index 注入。默认 `true`。         |

插件会把运行时客户端注入 `index.html`，并在 dev transform 中加源码标注。

## 2. 创建运行时并注入

插件的虚拟模块会启动运行时并导出它：

```tsx
// src/main.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { VeyaProvider } from "@veya/react";
import runtime from "virtual:veya-client";
import { App } from "./App.tsx";

createRoot(document.getElementById("root") ?? document.body).render(
  <StrictMode>
    <VeyaProvider runtime={runtime}>
      <App />
    </VeyaProvider>
  </StrictMode>,
);
```

为 TypeScript 声明虚拟模块：

```ts
// src/virtual.d.ts
declare module "virtual:veya-client" {
  import { type VeyaRuntime } from "@veya/runtime";

  const runtime: VeyaRuntime;

  export default runtime;
}
```

`AgentComponent`、`useVeyaState` 和 `VeyaErrorBoundary` 都要求外层有 `VeyaProvider`。Provider 不启动运行时；虚拟客户端负责启动。

::: warning 仅开发期导入
`virtual:veya-client` 由插件在 serve 模式提供。生产构建如果导入它，会解析失败。把导入留在开发入口，或者为仅开发构建手动接入运行时。生产产物里不应包含接入代码。
:::

## 3. 标记语义组件

把 Agent 需要理解的区域包起来：

```tsx
import { AgentComponent } from "@veya/react";

<AgentComponent
  id="dashboard.revenue"
  name="RevenueChart"
  purpose="Show the revenue trend for the current quarter"
  productRole="content"
>
  <RevenueChart />
</AgentComponent>;
```

`AgentComponent` 会渲染一个 `div` 包裹层，并把节点注册到运行时。这个包裹层参与布局，所以请放在可以接受块级容器的地方。

| Prop          | 含义                                                            |
| ------------- | --------------------------------------------------------------- |
| `id`          | 语义身份。事件和命令都用这个 id 引用组件。                      |
| `name`        | snapshot 中显示的组件名。默认等于 `id`。                        |
| `purpose`     | 一句话说明组件为什么存在。                                      |
| `productRole` | `primary-action`、`navigation`、`content`、`status` 或 `form`。 |

使用稳定的产品级 id。`project.create` 或 `dashboard.revenue` 有用；`div-17` 没有。

## 4. 上报业务状态

```tsx
import { useVeyaState } from "@veya/react";

useVeyaState("dashboard", {
  projectCount: projects.length,
  dialogOpen,
});
```

第一个参数是状态 id，第二个是可 JSON 序列化的值。Veya 会对值做 diff，只为变化的键发出 `state.changed`。Date、Map、Set 和循环引用会被安全处理，不会抛错。

用 `veya_state` 和点路径读回来：

```json
{
  "tool": "veya_state",
  "arguments": { "path": "dashboard.projectCount" }
}
```

## 5. 加入错误边界

```tsx
import { VeyaErrorBoundary } from "@veya/react";

<VeyaErrorBoundary
  id="dashboard.revenue"
  fallback={<p>Revenue unavailable.</p>}
>
  <RevenueChart />
</VeyaErrorBoundary>;
```

被捕获的渲染错误会以 `error.uncaught` 上报，并带上边界的 `id`，这样信号 R001 能关联到组件和源码位置。

## 6. 标注控件和状态

`AgentComponent` 覆盖的是区域。单个控件可以直接加 `data-veya-id`：

```tsx
<button
  type="button"
  data-veya-id="project.create"
  onClick={() => setDialogOpen(true)}
>
  Create project
</button>
```

`data-veya-id` 让控件可以被 command 和交互事件寻址。它本身不会创建组件节点；需要出现在 snapshot 中时，用 `AgentComponent` 包住区域。

状态放在真正反映它的元素上：

```tsx
<section className="panel" data-veya-status={status}>
  {status === "loading" ? <Spinner /> : <RevenueChart />}
</section>
```

可用值是 `idle`、`loading`、`ready` 和 `error`。`loading` 还会设置组件的 `loading` 标记，信号 R004 会用到。

被 `AgentComponent` 覆盖的元素不需要这些属性；区域内部需要单独寻址的控件才需要。

## 7. 源码位置

Vite 插件在 dev transform 中给 JSX host 元素加 `data-veya-loc`。运行时把这个属性变成组件 snapshot 上的 `source: { file, line, column }`。

- 源码位置是构建事实，不是猜测。
- `source: null` 是一个真实 finding。通常意味着组件不是通过被标注的 JSX 元素渲染的，或者文件没有被插件 transform。
- 信号 R008 会报告所有没有源码位置的组件。

不要手写 `data-veya-loc`；插件正常工作时它已经在那里了。

## 8. 验证通道

在 Veya 中打开产品，然后请求 snapshot：

```json
{
  "tool": "veya_inspect",
  "arguments": { "depth": 3 }
}
```

确认：

- `channel.runtime` 是 `true`。
- 组件出现在 `components` 中，带 `purpose` 和 `source`。
- `state` 包含传给 `useVeyaState` 的键。
- 点击标记过的控件会产生 `interaction.started`，相关时同一 trace 里还有 `state.changed` 或网络事件。

然后评估信号：

```json
{
  "tool": "veya_signals",
  "arguments": { "viewport": { "width": 390, "height": 844 } }
}
```

## 手动接入

如果不想用虚拟模块，可以自己创建运行时并传给 `VeyaProvider`：

```ts
import { createRuntime } from "@veya/runtime";

const runtime = createRuntime({
  hubUrl: "ws://127.0.0.1:7317/v1/runtime",
  appName: "my-app",
});

runtime.start();
```

这样你需要自己调用 `runtime.start()`、维护 Provider 树，并确保运行时不进入生产 bundle。

## 参考窗口

桌面应用为 `veya_visual` 在隐藏窗口中加载参考页面。它的 preload 把 `window.veyaWindow.kind` 暴露为 `reference`；运行时检查该值，并在该窗口中不启动 transport 或传感器。页面正常渲染、可以被比较，但从不注册 session。另外两种 kind 是 `human` 和 `agent`。如果自定义 shell 嵌入运行时，设置同样的 bridge 值，参考页面就不会进入 session 列表。

## 限制

- **没有 Fast Refresh。** Vite+ 内联了 Vite，`@vitejs/plugin-react` 没有可解析的 `vite` 包。保存文件会整页刷新。
- **仅 Vite + React。** 插件标注 JSX；其他框架和打包器得不到组件身份、状态和源码映射。
- **仅开发期。** 插件只在 serve 模式生效，不属于生产构建。
- **Workspace 包。** `@veya/*` 在 v0.1 没有发布到 npm。

## 下一步

- [使用控制台](/zh/guide/console)
- [阅读信号规则](/zh/guide/signals)
- [通过 MCP 连接 Agent](/zh/guide/mcp)
