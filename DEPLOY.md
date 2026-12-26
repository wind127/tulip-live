# 本机部署

Windows x64 免安装版已包含 DyHub 和 Node.js。双击启动后，输入直播间号或完整网址即可接入。需要接收礼物时请先[登录 DyHub](docs/DYHUB.md)。纯彩排可关闭接入窗口。

只想体验互动？[下载试玩页](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-preview.html)，用浏览器打开即可。要点歌、录制或采集画面，请启动完整版。

## 一键部署 Prompt

复制给能操作本机且能读取此仓库的 AI 助手。

```text
github.com/wind127/tulip-live
按 DEPLOY.md 在本机部署并启动。
```

## 手动启动，任选一种

| 你手里有 | 怎么做 |
| --- | --- |
| Windows x64 电脑 | [下载免安装包](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip)，完整解压到可写目录，双击 `Tulip-Live/Start.cmd`。电脑需有 Edge 或 Chrome。 |
| 源码和 Node.js 22 或更高版本 | 在含 `server.mjs` 的目录运行 `npm start`。运行时不需要 `npm install`。 |

彩排时关闭「直播接入」，看到 **本机已连接** 后，点 **开启声音 → 45 秒演示**。演示会改变当前场次。使用期间保留启动窗口，结束前先保存录像，再在该窗口按 `Ctrl+C`。关闭浏览器不会停止服务。

- **下载显示 404**　请核对[发布页](https://github.com/wind127/tulip-live/releases/tag/v1.1.0)中的最新文件名，Windows 免安装包以 `win-x64.zip` 结尾。
- **浏览器没打开**　用 Edge 或 Chrome 打开启动窗口显示的控制台地址，默认是 [127.0.0.1:17321](http://127.0.0.1:17321/)。端口被占用时可能自动换端口。
- **系统找不到 Node.js 或 npm**　免安装包请完整解压，确认 `runtime/node.exe` 存在。已有 Node.js 22+ 时也可直接运行 `node server.mjs --open`。

## 给部署助手的执行步骤

目标是在用户电脑启动一份可用的控制台，保留已有场次和数据。仅监听本机，无需开防火墙、配置平台账号或修改系统环境。

1. **先复用。** 优先使用当前项目目录或已解压的便携版。检查启动窗口或默认地址的 `/api/health`。如果返回 `ok: true` 且 `app: "tulip-live"`，直接进入第 4 步。不要结束占用端口的进程。
2. **缺文件再下载。** 从 [本仓库](https://github.com/wind127/tulip-live) 获取文件，在可写的新目录里操作，保留旧目录、未提交的改动和 `.local/`。
   - Windows x64 联动部署优先下载上面的便携包。解压前请将 ZIP 的 SHA-256 与[同版本校验文件](https://github.com/wind127/tulip-live/releases/download/v1.1.0/SHA256SUMS)核对。
   - 需要源码部署联动版请见 [DyHub 联动文档](docs/DYHUB.md)。独立彩排已有 Node.js 22+ 时可执行 `git clone --depth 1 https://github.com/wind127/tulip-live.git`，进入 `tulip-live`。也可用 GitHub CLI 的 `gh repo clone wind127/tulip-live -- --depth 1`。其他系统缺少运行时时，用当前用户可用的 Node.js 22+ 环境。无法取得所需权限时，说明缺什么。
3. **启动一次。** 在便携版内运行 `Start.cmd`，或在源码根目录运行 `npm start`。用可长期运行的终端启动并保留日志，读取输出中的实际控制台地址。两种方式都会尝试打开浏览器。无图形界面时可用 `Start.cmd --headless` 或 `node server.mjs`，返回地址。
4. **只读验收。** 按实际地址核对 `/api/health` 的两项字段，确认 `/`、`/stage`、`/audience` 都能返回对应页面。能操作浏览器时，在本机打开或复用控制台，确认出现“本机已连接”。已有场次保持原样。报告控制台地址、启动目录、验收结果和停止方式。

[中文首页](README.zh-CN.md) · [English README](README.md) · [操作、采集与录制](docs/GUIDE.md) · [本机接口](docs/API.md)
