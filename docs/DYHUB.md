# 抖音直播互动接入

联动版从本机 [DyHub](https://github.com/ymstar/dyhub) 接收事件，在团团放送局中播放互动效果。DyHub 是独立的第三方项目。请仅连接自己的直播间或已获授权的直播间，遵守平台规则。首次启动不会连接直播间。

## Windows x64 免安装版

[下载联动版 ZIP](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip)，完整解压到可写目录。请使用 Windows x64 和已安装的 Edge 或 Chrome。包内已带 Node.js。双击 `Start.cmd`，等控制台自动显示「直播接入」。填入房间号或完整直播间网址后按回车。礼物登录见下方第 2 步。关闭对话框即可彩排。

重复启动同一目录会复用服务。端口被占用时会自动换端口，请以启动窗口与控制台内的链接为准。结束前先保存录像，双击 `Stop.cmd` 退出这份联动服务。升级请解压到新目录，勿转发使用后的账号目录。

### 桌面快捷方式

双击免安装目录里的 `Create-Desktop-Shortcut.cmd`，即可在当前用户桌面创建 **Tulip Live + DyHub**。以后双击双熊图标就会启动两项服务并打开「直播接入」。移动免安装目录后，请在新位置重新运行创建脚本。重复运行不会复制相同的快捷方式，同名的其他快捷方式会保留，新建的名称会带编号。

已发布的 v1.1.0 ZIP 不含这两个新增文件。可分别下载[创建脚本](https://raw.githubusercontent.com/wind127/tulip-live/main/tools/portable/Create-Desktop-Shortcut.cmd)和[双熊图标](https://raw.githubusercontent.com/wind127/tulip-live/main/tools/portable/Tulip-Live.ico)，按原名放到免安装版的 `Start.cmd` 旁，再运行脚本。请勿放进源码根目录。快捷方式包含本机路径，请只在自己的电脑上使用。

## 源码启动与通用操作

1. Windows 双击源码目录的 `Start-Live.cmd`，或在该目录运行 `npm run live`。看到两个本机地址后，打开[主播控制台](http://127.0.0.1:17321/)。联动版从空场开始。只想彩排可继续用原来的 `Start.cmd`。
2. 需要礼物时，先到 [DyHub 控制台](http://127.0.0.1:8757/) 的「账号管理」，对本机的「默认」账号使用登录功能。登录由你在抖音页面完成。首次启动创建的只是 DyHub 空白本地配置。未登录可能收不到礼物。多账号用户可先在 DyHub 选择账号并连接房间。
3. 在主播控制台的「直播预览」上方点 **直播接入**。填写房间号，或粘贴以 `https://live.douyin.com/` 开头的直播间网址，点 **连接直播间**。订阅会让 DyHub 开始采集。看到「接收中」后，可用「加入」「跳舞」等弹幕验证效果。关闭对话框不会中断接收。
4. 需要推流时，在 OBS 中用浏览器源打开[纯净画面](http://127.0.0.1:17321/stage)，设置为 1080 × 1920。在一个主播控制台开启声音，单独采集它的音频。推流由外部直播软件完成。
5. **停止接收** 只断开团团放送局的订阅。在 DyHub 控制台停止相应房间才能停采。切换直播间前，建议确认上一场已停采，并按需在设置中新开一场。更换订阅不会清空人员、歌单或点赞。

源码版结束整套联动服务前先保存录像。双击 `Stop-Live.cmd`，或从同一源码目录运行 `npm run live:stop`。它只向使用同一数据目录的联动启动器发出停止请求。也可在启动窗口按 Ctrl+C。重新启动需手动连接房间。

## 从源码首次部署

需要 Node.js 22.17 或更高版本、Git，以及 Chrome 或 Chromium。Windows 启动器也会尝试本机 Edge。保持两个仓库同级。旧的独立便携包和在线试玩页不包含此联动流程。

在空的父目录中运行以下 PowerShell 命令。已有源码时，跳过对应的克隆步骤。示例固定到本次验证的 [DyHub 提交](https://github.com/ymstar/dyhub/commit/441276b6cd11262092c1a31868566c8fa4c74a23)。Windows 构建分开执行编译和复制，避免依赖 Unix 命令。

```powershell
git clone https://github.com/wind127/tulip-live.git
git clone https://github.com/ymstar/dyhub.git
Set-Location dyhub
git checkout --detach 441276b6cd11262092c1a31868566c8fa4c74a23
npm.cmd ci --ignore-scripts --no-audit --no-fund
.\node_modules\.bin\tsc.cmd -p tsconfig.json
Copy-Item -LiteralPath src\ui -Destination dist -Recurse -Force
Set-Location ..\tulip-live
npm.cmd run test:dyhub
npm.cmd run live
```

Tulip 的运行时使用 Node 内置 WebSocket，无需安装额外依赖。启动器把两个服务都限制在 `127.0.0.1`，使用独立的无头浏览器配置。可在启动前设置 `DYHUB_CHROME` 指向浏览器可执行文件。如需更换端口，设置 `PORT`（放送台，默认 17321）和 `DYHUB_PORT`（DyHub，默认 8757）。如已独立部署本机 DyHub，可只运行 `npm run serve`，使用相同的 `DYHUB_PORT`。

## 重新打包 Windows x64 版

开发者可按上面的源码部署步骤准备两个仓库和 DyHub 依赖。保持 DyHub 在指定提交且没有本地修改。将 [Node.js 22.24.0 Windows x64 官方压缩包](https://nodejs.org/dist/v22.24.0/node-v22.24.0-win-x64.zip) 中的 `node.exe` 和 `LICENSE` 放在与两个仓库同级的 `toolchain` 目录下，或用 `NODE_WINDOWS_DIR` 指定这两个文件所在的目录。打包脚本会核对文件摘要。

在 Tulip Live 源码目录运行以下命令。打包时会从锁定的依赖重新构建 DyHub，只带浏览器采集模式。验收会解压到独立目录，使用包内运行时和模拟消息，检查启停、房间号提交和互动效果。

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd run package:live
npm.cmd run test:package:live -- dist/Tulip-Live-v1.1.0-win-x64.zip
```

## 互动规则

- 适配器只订阅指定房间的弹幕、点赞、礼物和房间状态。进入直播间不会自动安排角色。发送「加入」或支持的动作指令即可入队。普通弹幕默认不上屏。昵称可能显示在画面和导出的互动记录中。
- 「互动消息」按处理成功的消息条数计数。点赞进度使用当次 `data.count`，例如一条 20 赞的消息只记一条互动，累计进度增加 20。客厅达标后跑操。
- 礼物先按本机配置的 ID 匹配，再按[互动表](API.md#礼物与弹幕)中的礼物名称精确匹配。默认「爱你哟」触发双熊跳舞，「人气票」发放点歌票，「玫瑰」触发香蕉皮。可在数据目录（默认 `.local/`）新建 UTF-8 文件 `dyhub-gifts.json`，内容示例如下。请把示例数字换成 DyHub 显示的实际礼物 ID，保存后停止接收并重新连接。

```json
{
  "123456": "love",
  "234567": "ticket"
}
```

- **每组连击只触发一次效果或一张点歌票**。有组 ID 时按房间、观众、礼物和组去重。缺组 ID 时按消息 ID 识别独立赠送，跳过无法判定归属的追加和收尾消息。重复、未知礼物和不符合格式的消息计入「忽略」，点歌缺票、队列满等场次冲突计入「失败」。
- 同屏上限 72 人。新实时观众需要入队时，轮换最久未互动且符合条件的实时或示例角色。手动加入的观众、持票者、领队和挑战者受保护。轮换下场的角色再次加入时会重建。演示中不轮换，所有位置受保护时入队会失败。
- 本机 WebSocket 意外断开时会自动重试，等待间隔最长 30 秒。手动停采会取消订阅。实际房间离线或登录过期时，请在 DyHub 检查状态。上游协议变化、断线或消息缺失可能导致漏收。两类去重缓存各保留最近 8192 个标识，自动重连期间保留，重启进程后失效。请勿用动画或本机计数核算付费权益。

## 本机数据和验证

房间号只供本次订阅使用。适配器将观众和消息标识转为按房间区分的散列，调用与 [本机事件接口](API.md) 相同的校验和处理逻辑。直播消息无法执行场控、修改设置或导入音乐。放送台不会索取抖音凭据。

请勿将两个服务暴露在公网。不要提交或分享 DyHub 的 `data/`、浏览器配置、放送台 `.local/`、日志或真实观众记录。后续更新 DyHub 前请复核其存储、账号和消息接口。

在 Tulip 源码目录运行 `npm run test:dyhub` 可离线复测。脚本使用同级 DyHub 已构建的事件总线和 WebSocket 分发器，模拟采集端，使用随机本机端口。测试不会登录、访问真实房间或改动正在运行的场次。另可用 `npm test` 检查事件转换、容量轮换及接口。
