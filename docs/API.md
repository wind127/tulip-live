# 本机事件接口

[English example](API.en.md) · [简体中文](API.md)

这份协议用于本机联调、编排模拟观众和后续适配授权来源。服务只监听 `127.0.0.1`。没有远程账号鉴权，可信任的本机调用者能执行场控动作。不要转发端口到外网。浏览器请求需要同源，跨站请求会被拒绝。

## 最小联动示例

启动后，用浏览器打开 [采集画面](http://127.0.0.1:17321/stage)。另开一个 PowerShell 执行以下示例。若启动窗口显示其他端口，先替换地址中的端口号。示例在默认设置的新场次中运行。每次执行都会创建新观众。

```powershell
$base = 'http://127.0.0.1:17321'
$actor = @{id = [guid]::NewGuid().ToString(); name = '春天'; skin = 'milk'}
function Send-TulipInteraction([hashtable]$event) {
    $event.id = [guid]::NewGuid().ToString()
    $body = [Text.Encoding]::UTF8.GetBytes(($event | ConvertTo-Json -Compress))
    Invoke-RestMethod -Uri "$base/api/event" -Method Post -ContentType 'application/json' -Body $body
}
Send-TulipInteraction @{type = 'join'; actor = $actor}
Send-TulipInteraction @{type = 'gift'; actor = $actor; gift = 'ticket'}
Send-TulipInteraction @{type = 'comment'; actor = $actor; text = '点歌 郁金香跑操'}
Send-TulipInteraction @{type = 'control'; action = 'crowd'; count = 33}
Send-TulipInteraction @{type = 'like'; actor = $actor; count = 2000}
Send-TulipInteraction @{type = 'gift'; actor = $actor; gift = 'lead'}
```

`actor.id` 指观众。顶层的 `id` 指消息。两者用途不同。实际重试时请保留同一个消息 ID。

| 方法与路径 | 内容 |
| --- | --- |
| `GET /api/health` | 返回 `ok`、`app`、进程内该服务的 `instance`。实例改变表示已重启 |
| `GET /api/dyhub` | [直播接入](DYHUB.md)的状态、房间号、端口、事件计数和最近一次错误 |
| `POST /api/dyhub` | 发送 `{"action":"connect","roomId":"房间号"}` 订阅，或 `{"action":"disconnect"}` 停止接收。订阅可能触发 DyHub 连接真实房间 |
| `GET /api/state` | 当前完整 JSON 快照，包括场景、成员、设置、队列、曲库和最新日志 |
| `GET /api/stream` | Server-Sent Events。首次连接立即下发快照，后续合并微小时间间隔内的更新，无更新时约 2.5 秒一次心跳快照 |
| `POST /api/event` | 单条 JSON 事件。必须用 `application/json`，UTF-8，最大 16 KiB |
| `POST /api/music` | 音频原始字节。用 `application/octet-stream`，详见下文 |
| `GET /music/<trackId>` | 读取已导入的本地曲目，支持单段字节范围请求与 HEAD |

## 事件与回执

```json
{
  "id": "local-gift-104",
  "type": "gift",
  "actor": {"id": "seat-21", "name": "栗子", "skin": "cocoa"},
  "gift": "love"
}
```

成功会返回 `ok`、`rev`、`text` 与日志 `key`。回执中的 `rev` 是本次处理后的状态版本，后续可能已经发生更新。失败返回 `ok: false` 与 `error`。常见状态码有 400 参数错误、403 非本机或跨站、404 资源不存在、409 当前状态冲突、413 内容过大、415 格式不受支持。

- 观众 ID 必填。消息 ID 可选，建议提供。ID 仅使用 ASCII 字母、数字、连字符或下划线，长 1 至 80 字符。昵称 1 至 20 个 Unicode 码点，弹幕 1 至 96 个。服务会统一全半角、清理控制字符和多余空白。
- 成功事件按消息 ID 去重，保留最近 8,192 条带 ID 的成功回执。同一内容重发得到原回执和 `duplicate: true`。同一 ID 被用于不同内容时返回 409。清场保留去重记录，重启进程后失效。
- 观众以 `actor.id` 唯一识别。首次入场可以指定 `skin` 为 `milk` 或 `cocoa`，省略时按 ID 分配。再次加入同一 ID 会更新昵称并招手。单独点赞和普通聊天不会凭空创建队员。有效的互动指令、送礼、成功点歌可以触发入队。

| type | 字段 | 效果 |
| --- | --- | --- |
| `join` | `actor` | 加入或更新同一观众 |
| `like` | `actor, count` | 每次 1 至 1,000,000，默认 1。只有客厅计入本轮目标，所有场景计入累计点赞 |
| `comment` | `actor, text` | 解析指令，普通弹幕按设置决定是否上屏 |
| `gift` | `actor, gift` | 执行下表中的模拟礼物 |
| `control` | `action` 及其参数 | 本机场控 |
| `music` | `action` 及其参数 | 播放与队列管理 |
| `settings` | `changes` 对象 | 只更新提供的字段。校验成功后保存在本地 |

## 礼物与弹幕

| gift | 模拟礼物 | 弹幕快捷词 | 行为 |
| --- | --- | --- | --- |
| `love` | 爱你哟 | 跳舞 | 双熊同台 |
| `shades` | 墨镜 | 墨镜 | 戴墨镜表演 |
| `ticket` | 人气票 | — | 点歌票加一，单人最多 99 张 |
| `belly` | 小心心 | 摸肚子 | 揉肚子笑出爱心 |
| `swap` | 啤酒 | — | 切换蝴蝶结造型 |
| `magic` | 棒棒糖 | 变身 | 在小熊、小兔和小猫之间切换 |
| `banana` | 玫瑰 | 香蕉皮 | 让按入场顺序的下一位同伴滑倒后起身 |
| `outfit` | 仙女棒 | 换装 | 切换全队常服、运动衫、围巾和背带裤 |
| `solo` | 啵啵 | 出列 | 离队到中央表演，结束后自动归队 |
| `lead` | 亲亲 | 领跑 | 戴领队皇冠，移动到第一排 |
| `hook` | 小衣架 | 上衣架 | 发起 30 秒衣架挑战 |
| `save` | 心疼 | 心疼 | 挑战减 20 秒，没有挑战时播放拥抱反馈 |

发送 `加入`、`报到`、`上车`、`跑操` 或 `入队` 都可以加入。发送 `加油` 记一次助威。点歌用 `点歌 郁金香跑操` 或 `点歌+郁金香跑操`。匹配歌名时忽略大小写、空白和全半角差别。缺票、查无歌曲、队列已满时不会扣票。

## 场控与点歌

`control.action` 支持下列值。

| 操作 | 参数与效果 |
| --- | --- |
| `crowd` | `count` 默认为 33，范围 1 至 72，补足人数，不移除已经入场的观众 |
| `start`、`finish`、`home` | 从客厅起跑、提前合影、立刻回场。合影会在 6 秒后自动回场 |
| `tour`、`stopTour` | 启动或结束演示。演示中的互动会保留到当前场次，不会覆盖保存的跑操时长和圈数 |
| `pause`、`resume` | 暂停或恢复统一场景时钟，音乐、动作和倒计时同步。暂停期间仍可编辑或发新事件 |
| `focus` | 传入观众 ID 字段 `target`，聚焦并招手 |
| `clearLikes` | 只清零本轮进度 |
| `clear` | 开启新场次，清除内存中的本场人员、队列和记录。保留设置、本地歌库和去重缓存 |

`music.action` 的 `add` 和 `next` 需要 `song` 值为 `library[].id`。前者排至队尾，后者插到待播第一位，无正在播放的歌曲时立即播。已有待播项可用 `promote` 置顶或 `remove` 移除，此时传 `key` 为 `music.queue[].key`，相同歌曲可有多个不同条目。`play`、`pause`、`skip` 控制当前曲目。`clear` 仅清待播队列。已消耗的点歌票不会因移除而退回。

配置只需传入变化的字段，示例为默认值。

```json
{
  "type": "settings",
  "changes": {
    "target": 2000,
    "duration": 240,
    "laps": 1,
    "ticket": true,
    "tags": true,
    "hints": true,
    "effects": true,
    "chat": false
  }
}
```

`target` 为 1 至 1,000,000 的整数。客厅降目标时若已达标，立刻开场。`duration` 为 15 至 1,800 秒，`laps` 为 1 至 5 圈，均从下一轮生效。其他五项为布尔值，分别控制是否需要点歌票、是否显示昵称、操场玩法提示、互动提示与飘花及提示音、是否显示普通聊天正文。

## 本地音乐与时间

音频由控制台读取元数据，使用 `POST /api/music?title=湖边&ext=wav&duration=18000` 导入。查询参数需使用 URL 编码。扩展名为小写 `wav`、`mp3`、`m4a`、`flac`、`ogg`。时长是 1,000 至 3,600,000 的整数毫秒。服务检查文件签名、标题、大小和重复内容，实际解码在浏览器中完成。成功返回 201 与 `track`。服务信任本机提供的时长，外部适配器须先检查文件可读性与时长。

所有场景时间均为本场时钟上的毫秒值。客户端按 `state.now` 与本地单调时钟差值插值，暂停时停止推进。`rev` 随业务变化增长，心跳不会增加它。订阅传递完整快照，可能合并短时间内的多个事件。需要审计时请保存自己的输入与回执，不能靠快照恢复所有消息。未开放跨机器访问。
