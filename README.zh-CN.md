# 团团放送局 · Tulip Live

[English](README.md) · **简体中文** · **[在线彩排](https://wind127.github.io/tulip-live/)** · [50 秒演示](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-demo.mp4) · [快速开始](#快速开始) · [Windows 版](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip)

**开播前，去哪儿找 33 个人帮你彩排？** 主播和场控用一台电脑就能模拟观众点歌、触发双熊跳舞、带队跑操。想把最热闹的一段剪成短视频，可以直接录下不带操作按钮的竖屏画面。

<a href="https://wind127.github.io/tulip-live/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/home/cover.png">
    <img width="1200" src="docs/home/cover.gif" alt="发一句「加入」，小熊就上场！双熊在客厅跳舞，戴着皇冠的领队带大家跑操。点击打开浏览器在线试玩。">
  </picture>
</a>

## 快速开始

**一键部署 Prompt**　复制给本机 AI 助手。

```text
请在本机运行 https://github.com/wind127/tulip-live 的彩排模式，不接入直播间，按终端显示的端口检查 /api/health 中的 app 为 tulip-live 且 ok 为 true，返回同一端口的控制台地址。
```

[打开在线试玩](https://wind127.github.io/tulip-live/)或下载[离线试玩页](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-preview.html)。填好昵称，点「发送『加入』」，就能看到带着你名字的小熊上场。

**完整彩排台**　准备 Git 和 Node.js 22 或更高版本，无需安装 npm 依赖。

```sh
git clone --depth 1 https://github.com/wind127/tulip-live.git
cd tulip-live
node server.mjs
```

1. **检查服务。** 以下链接都用终端显示的实际端口。默认端口下打开[健康检查](http://127.0.0.1:17321/api/health)，应返回 HTTP 200，包含 `"ok": true` 和 `"app": "tulip-live"`。
2. **检查控制台。** 打开[控制台](http://127.0.0.1:17321/)，关闭「直播接入」，确认出现「本机已连接」。彩排无需接入直播间。
3. **可选彩排。** 点「开启声音 → 45 秒演示」。先保存录像，再按 Ctrl+C 停止。

使用当前源码时，可打开[英文观众端](http://127.0.0.1:17321/audience?lang=en)或[中文观众端](http://127.0.0.1:17321/audience?lang=zh)。英文浏览器默认使用英文控件，**Dance**、**Lead** 和 **Song** 仍发送中文口令。舞台、事件回执、礼物和歌名保留中文。在线试玩和旧版下载不受影响。

## Windows 便携版与直播接入

[下载 Windows x64 免安装包](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip)，[核对校验和](https://github.com/wind127/tulip-live/releases/download/v1.1.0/SHA256SUMS)，完整解压后双击 `Start.cmd`。[部署与排错](DEPLOY.md)

默认彩排使用模拟事件。要接收本人或已获授权的抖音直播间弹幕、点赞或礼物，请[配置 DyHub](docs/DYHUB.md)。联动默认断开，登录由 DyHub 管理。团团放送局不处理支付，也不负责推流。

## 观众发一句，画面怎么变？

在模拟观众端发 `加入`，一只带你昵称的小熊就会走进客厅。发 `跳舞` 看双熊起舞，攒够 2,000 赞全队出发。在操场发 `领跑`，就能戴上皇冠站到队伍最前面。

| 双熊起舞 | 全员跑操 | 冲线合影 |
| :---: | :---: | :---: |
| ![麦芽糖触发双熊跳舞，客厅里飘起爱心](docs/evidence/duet.png) | ![郁金香操场上有 33 名跑者，进度 58%](docs/evidence/run.png) | ![本场领队小团子戴上皇冠，合影倒计时](docs/evidence/finish.png) |

## 谁用得上？

- **主播想练开场，却凑不齐人。** 在观众端扮演来客，再点控制台的 **33 人集合**，试试多人同屏时的节奏。
- **场控既要记点歌，又要盯转场。** 点歌自动排队，可置顶或移除。点赞达标自动去操场，歌曲接着播，合影 6 秒后回客厅。
- **短视频创作者不想录进操作按钮。** 直接录制 1080 × 1920 的 WebM。控制台和桌面都不入镜，开启声音后只录台内音乐和音效。

[![主播控制台实拍，左边预览竖屏，中间发弹幕、送礼和切场，右边管点歌与互动记录](docs/evidence/control.png)](docs/GUIDE.md)

## 多人同跑测过吗？

在一台 Windows x64 电脑上，同时打开控制台和采集页，**72 个模拟身份连续跑了 30 分钟，完成 39 场**。采集页平均 59.74 FPS，最长帧间隔 148.9 毫秒。数据仅代表这次本机测试。[查看结果与环境](docs/RESULTS.md) · [复测方法](docs/EVALUATION.md)

用当前源码启动后，打开[中文观众页](http://127.0.0.1:17321/audience?lang=zh)或[英文观众页](http://127.0.0.1:17321/audience?lang=en)，端口以终端为准。英文浏览器默认显示英文按钮，快捷指令仍使用「跳舞」「领跑」「点歌」等中文口令。舞台、事件回执、礼物名和歌名保留原文。试玩页和旧版下载包不变。

[使用手册](docs/GUIDE.md) · [本机接口（中文）](docs/API.md) · [英文调用示例](docs/API.en.md) · [素材来源](docs/ART.md) · [版本下载](https://github.com/wind127/tulip-live/releases/tag/v1.1.0)
