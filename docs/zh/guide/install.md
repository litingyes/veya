---
title: 安装应用
description: 下载 macOS 构建、完成首次启动，并使用安装好的 veya 命令。
---

# 安装应用

第一个公开构建是面向 Apple Silicon 的 macOS 应用，使用 ad-hoc 签名，未公证。每个 GitHub Release 都提供 zip、dmg 和 `SHA256SUMS.txt`。

## 下载

打开仓库的 Releases 页面，下载 `Veya-<version>-macos-arm64.zip`（或 dmg）以及 `SHA256SUMS.txt`。该构建需要 macOS 13 或更高版本，且仅支持 Apple Silicon（arm64）；Intel Mac 不受支持。

校验下载：

```bash
shasum -a 256 -c SHA256SUMS.txt
```

解压 zip，或打开 dmg 后把 `Veya.app` 拖进 `/Applications`。

应用没有公证。首次启动时 macOS 可能拒绝：

- 右键 `Veya.app`，选择 **打开**，再确认；或者
- `xattr -dr com.apple.quarantine /Applications/Veya.app`

之后应用可以正常启动。没有自动更新；安装新版本时替换应用即可。

## 首次启动

Veya 启动 hub 和 `http://127.0.0.1:7317/mcp` 上的 MCP 端点，打开人类、Agent 和控制台窗口，并写入 `~/.veya/runtime.json`，让终端能找到它。

它还会安装一次 `veya` 命令。安装器优先选择登录 `PATH` 里可写的目录——`/opt/homebrew/bin`、`/usr/local/bin`、`~/.local/bin`，最后是 `~/.veya/bin`。如果选中的目录不在 `PATH` 中，它会向 `~/.zshrc` 追加一个带标记的块：

```sh
# >>> veya cli >>>
export PATH="$HOME/.local/bin:$PATH"
# <<< veya cli <<<
```

打开新终端检查：

```bash
veya status
```

控制台顶部会显示安装好的 CLI 路径。设置 `VEYA_SKIP_CLI_INSTALL=1` 跳过安装，或用 `VEYA_CLI_DIR` 指定目录。

## 打开页面

在控制台的 **Target** 输入框里填入 URL，按 **Open**。人类窗口和 Agent 窗口都会加载它。任何页面都可以；接入 Veya 插件的 Vite + React 应用会把同一个 session 升级到白盒通道。

在终端里：

```bash
veya open https://example.com
veya context --json
veya survey
```

## 连接 Agent

打印 MCP 配置：

```bash
veya mcp
```

输出：

```json
{
  "mcpServers": {
    "veya": {
      "url": "http://127.0.0.1:7317/mcp"
    }
  }
}
```

把 Claude Code、Cursor、Codex 或其他支持 Streamable HTTP 的客户端指向这个 URL。端点只监听本机，没有鉴权；不要把端口暴露出去。

## 验证

```bash
veya status          # hub、MCP、版本和 session
veya pages           # 人类和 Agent session
veya survey --json   # 当前页面的 landmarks、controls、links
veya context         # 有预算的简报
```

如果找不到 `veya`，首次启动后开一个新终端，或者查看控制台顶部的路径。`veya doctor` 会打印发现来源和健康状态。

## 数据位置

- `~/.veya/runtime.json` —— CLI 的发现文件，应用退出时删除。
- `~/Library/Application Support/Veya/data` —— session、证据和截图。
- `~/.veya/` —— runtime 文件，以及使用时的 CLI shim。
- `~/Library/Application Support/Veya/` —— 产品窗口的 Electron profile。

## 卸载

退出应用，删除 `Veya.app`，然后删除 CLI shim（控制台显示的目录里的 `veya`）、`~/.veya` 目录，以及 `~/.zshrc` 里 `# >>> veya cli >>>` 标记的块。`~/Library/Application Support/Veya` 下的应用数据也可以删除。

## 发布一个版本

`apps/desktop/package.json` 里是版本号，tag 必须与它一致。把 `"version"` 改成 `x.y.z`（不能带预发布后缀），提交后打 tag 并推送：

```bash
git tag v0.1.0
git push origin v0.1.0
```

Release workflow 先在 Ubuntu 上运行 `pnpm check`，再在 macOS 上运行 `pnpm test:e2e`、构建应用、打包，并解压启动产物做验证，然后上传 `Veya-<version>-macos-arm64.zip`、对应 dmg 与 `SHA256SUMS.txt`，创建 draft GitHub Release。检查草稿后发布它。

tag 与 `v<version>` 不一致、带预发布后缀、签名失败或打包后验证失败，都会在创建 release 之前终止。手动 `workflow_dispatch` 只上传 artifact，不创建 release。

本地执行同样的步骤：

```bash
pnpm --filter @veya/desktop build
pnpm exec vpx apps/desktop/build/package-macos.ts
pnpm exec vpx apps/desktop/build/verify-macos.ts
```

受限的 shell 无法挂载磁盘映像，本地打包可能跳过 dmg 并保留 zip；CI 必须有 dmg。

## 限制

- 这个版本只支持 macOS；Windows 和 Linux 后续提供。
- 仅支持 Apple Silicon（arm64）；Intel Mac 不受支持。
- ad-hoc 签名，没有公证。Gatekeeper 需要上面的一次性操作。
- 没有自动更新，也没有发布到 npm 的包。
- SDK 是可选的：没有它，每个页面都是黑盒 session，有轮廓、网络、console、截图和 CDP 操作。
