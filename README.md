# Tulip Live · 团团放送局

**English** · [简体中文](README.zh-CN.md) · **[Try a rehearsal](https://wind127.github.io/tulip-live/)** · [50-second video](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-demo.mp4) · [Quick start](#quick-start) · [Windows x64](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip)

**How do you rehearse a live show for 33 people when only you are online?** Streamers and stage managers can simulate a crowd on one PC, cue a duet, lead a track drill and record a vertical video with the controls out of frame.

<a href="https://wind127.github.io/tulip-live/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/home/cover.png">
    <img width="1200" src="docs/home/cover.gif" alt="Send 加入 to bring a bear onstage, trigger a duet dance in the living room, and lead 33 runners across the tulip track. Click to play the interactive browser preview.">
  </picture>
</a>

## Quick start

**One-line setup prompt** for a local AI assistant

```text
Run https://github.com/wind127/tulip-live in local rehearsal mode without connecting a live room, verify that /api/health on the printed port identifies tulip-live with ok set to true and return the control desk URL on that port.
```

[Try the browser preview](https://wind127.github.io/tulip-live/) or open the [offline HTML](https://github.com/wind127/tulip-live/releases/download/v1.0.0/Tulip-Live-preview.html). Enter a nickname and click **发送「加入」** to see your bear onstage. The interface is in Chinese.

**Full rehearsal studio** · With Git and Node.js 22+, run the following commands. No npm install required.

```sh
git clone --depth 1 https://github.com/wind127/tulip-live.git
cd tulip-live
node server.mjs
```

1. **Check the service.** Use the port printed in the terminal for every link below. At the default port, [open /api/health](http://127.0.0.1:17321/api/health). Expect HTTP 200 with `"ok": true` and `"app": "tulip-live"`.
2. **Check the desk.** Open the [control desk](http://127.0.0.1:17321/), close **直播接入** (Live connection) and look for **本机已连接** (Connected locally). You can rehearse without connecting a live room.
3. **Optional rehearsal.** Choose **开启声音 → 45 秒演示**. Save recordings before stopping with Ctrl+C.

With the current source, open [Audience in English](http://127.0.0.1:17321/audience?lang=en) or [简体中文](http://127.0.0.1:17321/audience?lang=zh). Replace the port if needed. English browsers get English controls by default. **Dance**, **Lead** and **Song** keep the Chinese commands. The stage, event receipts, gift names and song titles stay in Chinese. The preview and earlier downloads are unchanged.

## Windows and live chat

[Download the Windows x64 ZIP](https://github.com/wind127/tulip-live/releases/download/v1.1.0/Tulip-Live-v1.1.0-win-x64.zip), [verify the checksum](https://github.com/wind127/tulip-live/releases/download/v1.1.0/SHA256SUMS), extract it fully and double-click `Start.cmd`. [Deployment and troubleshooting](DEPLOY.md)

Rehearsals use simulated events. To receive chat, likes and gifts from your own or an authorized Douyin room, [configure DyHub](docs/DYHUB.md). It starts disconnected and handles sign-in separately. Tulip Live does not handle payments or broadcast video.

## How it works

In the simulated audience page, send `加入` (join) and a bear wearing your nickname enters the living room. Send `跳舞` (dance) for a two-bear duet. Reach 2,000 likes to move the whole crew onto the tulip track. On the track, send `领跑` (lead) to wear the crown at the front of the pack.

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

[User guide (Chinese)](docs/GUIDE.md) · [Local API example (English)](docs/API.en.md) · [Full API reference (Chinese)](docs/API.md) · [Asset credits](docs/ART.md) · [v1.1.0 release](https://github.com/wind127/tulip-live/releases/tag/v1.1.0)
