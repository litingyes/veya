---
title: CLI
description: 在终端里驱动运行中的 Veya，并通过 runtime.json 发现 hub。
---

# CLI

`veya` 是 hub HTTP API 的薄客户端。它发现运行中的应用，读取一个 session，然后打印结果；它不拥有 transport，也不保存 session 状态。Agent 可以在终端里用它，也可以通过 MCP 使用同一个 hub。

应用启动时会写 `~/.veya/runtime.json`，退出时删除：

```json
{
  "version": "0.1.0",
  "protocol": "0.1",
  "hubUrl": "http://127.0.0.1:7317",
  "mcpUrl": "http://127.0.0.1:7317/mcp",
  "pid": 12345,
  "startedAt": 1796312480403
}
```

CLI 按以下顺序解析 hub：`--hub`、`VEYA_HUB_URL`、runtime 文件、`http://127.0.0.1:7317`。用 `--runtime-file` 或 `VEYA_RUNTIME_FILE` 覆盖文件路径。

## 运行

安装 macOS 应用后，`veya` 会在 `PATH` 里（见[安装应用](/zh/guide/install)）。在这个 checkout 里，直接运行源码入口：

```bash
veya status
veya context --json

# 或者不使用已安装的命令
pnpm exec vpx packages/cli/src/bin.ts status
```

## 命令

| 命令                           | 作用                                                        |
| ------------------------------ | ----------------------------------------------------------- |
| `status`                       | hub、MCP URL、版本和 session 数。                           |
| `pages`                        | 每个存活 session 的 mode、evidence、route 和 id。           |
| `open <url>`                   | 在 Agent 窗口（或 `--mode human`）打开 URL。                |
| `context`                      | 有预算的简报；转发 `--since` 和 `--max-bytes`。             |
| `inspect`                      | snapshot，或组件/轮廓计数。                                 |
| `survey`                       | 页面的 landmarks、controls、links、headings 和 forms。      |
| `signals`                      | 评估 R001–R009；`--viewport 390x844` 会做布局和无障碍探测。 |
| `events`                       | 最近事件；用 `--type`、`--trace`、`--limit` 过滤。          |
| `screenshot`                   | 打印产物 URL，或用 `--out` 写 PNG。                         |
| `perform --steps <file\|json>` | 运行可验证的 click/expect 流程；期望失败时退出 1。          |
| `scenario --file <path>`       | 运行已验证的 scenario 文档；步骤失败时退出 1。              |
| `capabilities`                 | 这个构建能做什么，包括信号要求和限制。                      |
| `mcp`                          | 打印当前应用的 MCP 客户端配置。                             |
| `doctor`                       | 检查发现文件、健康、版本和 session。                        |

每个命令都接受 `--json` 稳定机器输出和 `--session <id>` 选择 session。不传 session 时，读取命令使用最新的 Agent session，没有则用最新 session。

## 示例

```bash
# 没有 SDK 的普通页面仍然有黑盒简报和 survey。
pnpm exec vpx packages/cli/src/bin.ts context
pnpm exec vpx packages/cli/src/bin.ts survey --json

# 点击轮廓里的 selector，并验证它引发的请求。
pnpm exec vpx packages/cli/src/bin.ts perform --steps \
  '[{"kind":"click","target":"#load"},{"kind":"expect","expect":{"events":["network.request.completed"]}}]'
```

`perform` 在 `ok: false` 时退出 1，并打印失败步骤，脚本可以据此分支。点击生效不等于行为正确。

scenario 文件是同一思路的可重复形式：

```bash
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json --json
```

文档会在请求之前校验：格式错误的文件以退出码 3 失败，不会触碰页面。合法文档没有验证通过时退出 1，并打印 scenario 步骤下标、类型和缺失的检查。文档格式见[场景](/zh/guide/scenarios)。

## 退出码

| 码  | 含义                                          |
| --- | --------------------------------------------- |
| `0` | 命令完成。                                    |
| `1` | 工具执行了但结果失败，或流程没有验证通过。    |
| `2` | 应用不可达，或者没有打开的 session。          |
| `3` | 用法错误：未知命令、缺少参数、viewport 非法。 |

## 发现失败

如果 `status` 说应用没在运行，打开 Veya 应用并等待 `veya:ready`。检查 `~/.veya/runtime.json` 是否指向预期的端口，或者直接传 `--hub`：

```bash
pnpm exec vpx packages/cli/src/bin.ts --hub http://127.0.0.1:7417 status
```

`doctor` 会打印实际使用的来源以及 runtime 文件是否存在。陈旧的发现文件不会造成误判：CLI 仍然会尝试连接 hub，并报告连接错误，而不是盲信文件。
