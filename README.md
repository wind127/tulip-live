# Tulip Live · 团团放送局

**English** · [简体中文](README.zh-CN.md) · **[Play online](https://wind127.github.io/tulip-live/)** · **[Windows x64](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip)** · [Offline HTML](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-preview.html) · [50s demo](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-demo.mp4)

**Where do you find 33 viewers to rehearse before going live?**<br>Interactive streamers, stage managers and short-video creators can rehearse song requests, dancing bears and 33-runner drills on one PC, then record a clean vertical short.

[![Local-first](https://img.shields.io/badge/privacy-local--first-007f72?style=flat-square)](#how-it-works) [![Live Preview](https://img.shields.io/badge/live-GitHub%20Pages-2b7a4b?style=flat-square)](https://wind127.github.io/tulip-live/) [![Node.js 22+](https://img.shields.io/badge/node.js-22%2B-3265bc?style=flat-square)](#manual-launch) [![Windows x64](https://img.shields.io/badge/platform-Windows%20x64-3265bc?style=flat-square)](#manual-launch) [![Release](https://img.shields.io/badge/release-v1.1.0-2b7a4b?style=flat-square)](https://github.com/wind127/tulip-live/releases/tag/v1.1.0) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE)

<a href="https://wind127.github.io/tulip-live/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/home/cover.png">
    <img width="1200" src="docs/home/cover.gif" alt="Send 加入 to bring a bear onstage, trigger a duet dance in the living room, and lead 33 runners across the tulip track. Click to play the interactive browser preview.">
  </picture>
</a>

**Try one round right in your browser.** Open the [online preview](https://wind127.github.io/tulip-live/) (or download the [offline HTML](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-preview.html)). Enter a nickname, request a song, lead the track drill and save a group photo with your name.

The preview and rehearsal mode use simulated events. The Windows bundle and source build can also receive chats, likes and gifts from your own or an authorized Douyin room through [DyHub setup](docs/DYHUB.md). This optional integration starts disconnected. DyHub handles login separately. Tulip Live does not process payments or broadcast video.

## One-prompt setup

Give this prompt to an AI assistant that can run commands on your PC.

```text
Deploy and launch https://github.com/wind127/tulip-live locally following DEPLOY.md.
```

## Manual launch

- **Windows x64** — [Download the portable ZIP (~47 MB)](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip), extract all files and double-click `Start.cmd`. Enter a room number or full live.douyin.com URL in **直播接入**. Sign in to DyHub locally for gifts. Close the dialog to rehearse offline.
- **Source + Node.js 22+** — Run `npm start` in the repository root. No `npm install` is required at runtime.

Once the control desk opens, click **开启声音** (Enable audio) → **45 秒演示** (45-second demo). The control desk, audience page and capture stage share one local server. [Deployment and troubleshooting (Chinese)](DEPLOY.md)

## How it works

In the simulated audience page, send `加入` (join) and a bear wearing your nickname enters the living room. Send `跳舞` (dance) for a two-bear duet; reach 2,000 likes to move the whole crew onto the tulip track. On the track, send `领跑` (lead) to wear the crown at the front of the pack.

| Two-bear duet | 33-runner track drill | Finish-line group photo |
| :---: | :---: | :---: |
| ![A viewer triggers the two-bear duet as hearts float across the living room](docs/evidence/duet.png) | ![33 runners sprint across the tulip track at 58% progress](docs/evidence/run.png) | ![The round leader wears the crown as the group photo countdown runs](docs/evidence/finish.png) |

## Who is it for?

- **Streamers rehearsing an opening without a crowd.** Play a viewer in the audience tab, then click **33 人集合** (Gather 33) on the control desk to test pacing with a full screen.
- **Stage managers juggling song queues and scene cues.** Song requests queue automatically and can be pinned or removed. Crossing the like goal switches to the track while music keeps playing, returning to the living room 6 seconds after the group photo.
- **Short-video creators who want clean vertical footage.** Record 1080 × 1920 WebM directly from the capture stage. Control buttons and your desktop stay out of frame, and enabling audio records only stage music and effects.

[![Host control desk showing the vertical stage preview on the left, chat/gift/scene triggers in the middle, and song queue and activity log on the right](docs/evidence/control.png)](docs/GUIDE.md)

## Does it hold up with a full crowd?

On one Windows x64 machine running both the control desk and capture stage, **72 simulated identities ran continuously for 30 minutes across 39 rounds**. The capture stage averaged **59.74 FPS** with a longest frame gap of **148.9 ms**. Numbers describe that single local run. [Test results and environment](docs/RESULTS.md) · [How to re-run](docs/EVALUATION.md)

[User guide (Chinese)](docs/GUIDE.md) · [Local API](docs/API.md) · [Asset credits](docs/ART.md) · [v1.1.0 release](https://github.com/wind127/tulip-live/releases/tag/v1.1.0)
