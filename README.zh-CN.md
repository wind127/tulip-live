# 团团放送局

[English](README.md) · **简体中文** · **[在线试玩](https://wind127.github.io/tulip-live/)** · **[Windows 版](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip)** · [离线试玩页](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-preview.html) · [50 秒演示](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-demo.mp4)

**开播前，去哪儿找 33 个人帮你彩排？**<br>互动主播、场控和短视频创作者用一台电脑，就能排练点歌和跑操，顺手录成竖屏短片。

[![本地优先](https://img.shields.io/badge/privacy-local--first-007f72?style=flat-square)](#观众发一句画面怎么变) [![在线试玩](https://img.shields.io/badge/live-GitHub%20Pages-2b7a4b?style=flat-square)](https://wind127.github.io/tulip-live/) [![Node.js 22+](https://img.shields.io/badge/node.js-22%2B-3265bc?style=flat-square)](#手动启动任选一种) [![Windows x64](https://img.shields.io/badge/platform-Windows%20x64-3265bc?style=flat-square)](#手动启动任选一种) [![Release](https://img.shields.io/badge/release-v1.1.0-2b7a4b?style=flat-square)](https://github.com/wind127/tulip-live/releases/tag/v1.1.0) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE)

<a href="https://wind127.github.io/tulip-live/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/home/cover.png">
    <img width="1200" src="docs/home/cover.gif" alt="发一句「加入」，小熊就上场！双熊在客厅跳舞，戴着皇冠的领队带大家跑操。点击打开浏览器在线试玩。">
  </picture>
</a>

**先玩一轮**　直接打开[在线试玩](https://wind127.github.io/tulip-live/)（或下载[离线单文件页](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-preview.html)）。填上昵称，点一首歌，带队跑操，保存一张有你名字的合影。

试玩页和默认彩排使用本机模拟事件。Windows 联动版和源码版可通过 [DyHub 接入抖音直播](docs/DYHUB.md)，让观众发弹幕加入、点赞触发跑操、送礼触发动作。联动版默认断开，登录由 DyHub 管理。团团放送局不处理支付，也不负责推流。

## 一键部署 Prompt

复制给能访问本机和仓库的 AI 助手。

```text
github.com/wind127/tulip-live
按 DEPLOY.md 在本机部署并启动。
```

## 手动启动，任选一种

- **Windows x64**　[下载免安装包（约 47 MB）](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip) → 完整解压 → 双击 `Start.cmd`。在自动打开的「直播接入」里输入房间号或完整直播间网址。收礼物需要先在 DyHub 中登录。
- **已有源码和 Node.js 22+**　在项目根目录运行 `npm start`，无需安装依赖。

如需彩排，关闭「直播接入」，点 **开启声音 → 45 秒演示**。控制台、观众端和采集页只需启动一次。[部署与排错](DEPLOY.md)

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

[使用手册](docs/GUIDE.md) · [本机接口](docs/API.md) · [素材来源](docs/ART.md) · [版本下载](https://github.com/wind127/tulip-live/releases/tag/v1.1.0)
