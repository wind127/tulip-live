import { writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { continuity } from './continuity.mjs';

function e(text) {
  const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(text ?? '—').replace(/[&<>"']/g, (c) => chars[c]);
}
const css = `
*{box-sizing:border-box}html{scroll-behavior:smooth;background:#f1f5f0;color:#183d36;font:16px/1.7 "Microsoft YaHei","PingFang SC",system-ui,sans-serif}
body{margin:0}main,footer{width:min(1136px,94%);margin:auto}header{background:#163f35;color:white;padding:44px max(3vw,calc(50vw - 568px)) 86px}
nav,.wrap,.title{display:flex;align-items:center;gap:1.2rem;justify-content:space-between;flex-wrap:wrap}nav{padding-bottom:28px;font-size:14px}nav span{margin-right:auto;letter-spacing:2px;display:flex;align-items:center;gap:10px}
svg{width:27px;height:30px}h1,h2,h3,p{margin:0}h1{font-size:clamp(1.85rem,4vw,3.1rem);letter-spacing:1px;line-height:1.3}
header p{margin-top:12px;color:#d8e8df;font-size:.94rem}.score{background:#c8efcb;color:#183d36;border-radius:40px;display:inline-block;padding:10px 20px;font-weight:bold}.score.no,.bad{background:#ffdfd6;color:#8e2929}
a{color:inherit;text-decoration-thickness:1px;text-underline-offset:.25em}a:hover{text-decoration-thickness:2px}
main{margin-top:-48px}section,.metrics{background:white;border:1px solid #e0e9e4;border-radius:20px;margin-bottom:20px;padding:clamp(1rem,3vw,2rem)}
.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}.metrics b,.metrics strong,.metrics small{display:block;font-weight:500}.metrics strong{font-size:clamp(1.35rem,2.7vw,2rem);font-weight:700;line-height:1.35;letter-spacing:-1px}.metrics b{font-size:.9rem}.metrics small,section p,footer,figcaption{color:#516760}.metrics small{font-size:.82rem}
h2{font-size:1.45rem;letter-spacing:.6px;margin-bottom:8px}h3{font-size:1rem;margin:20px 0 6px}
p{font-size:.95rem;margin:5px 0}ul,ol{padding-left:22px;margin:10px 0}
figure{margin:0}img{max-width:100%;border-radius:10px;vertical-align:top}figcaption{font-size:.84rem;margin-top:6px;text-align:center}
.gallery{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:18px 0}
.table{overflow:auto;margin-top:12px}table{border-collapse:collapse;width:100%;font-size:14px;min-width:540px}td,th{text-align:left;border-bottom:1px solid #e4ece7;padding:9px 10px}th{background:#edf3ef;color:#275f4e;font-weight:600}td:first-child{font-weight:600}
.ok,.no{display:inline-block;background:#e7f4e7;color:#165938;padding:2px 10px;border-radius:20px;font-size:13px;white-space:nowrap}
.no{color:#992f24;background:#ffdfd6}details{border-top:1px solid #e1eae3;padding:14px 0}summary{font-weight:600;cursor:pointer}p+details,.table+details{margin-top:18px}
code{font-family:Consolas,monospace}footer{padding:12px 12px 40px;font-size:.9rem}time{white-space:nowrap}
@media(max-width:700px){nav{gap:14px}nav span{width:100%}.metrics,.gallery{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 10px}header{padding-top:24px}h2{font-size:1.2rem}}
@media print{html{font-size:10pt;background:white}header{color:black;background:white;padding:0}nav{display:none}header p{color:black}main{margin-top:24px}section,.metrics{border:0;padding:0}tr,img,.gallery,.metrics{break-inside:avoid}details:not([open]){display:none}}
`;
function table(head, rows) {
  return (
    '<div class="table"><table><thead><tr>' +
    head.map((v) => '<th scope="col">' + e(v) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (row) =>
          '<tr>' +
          row
            .map(
              (v) =>
                '<td>' +
                (typeof v === 'boolean'
                  ? '<span class="' + (v ? 'ok' : 'no') + '">' + (v ? '通过' : '未过') + '</span>'
                  : e(v)) +
                '</td>',
            )
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  );
}
function detail(name, body) {
  return '<details><summary>' + e(name) + '</summary>' + body + '</details>';
}
const pct = (n) => (Number.isFinite(n) ? n + '%' : '缺少基准');
const metric = (title, value, desc) =>
  '<div><b>' + e(title) + '</b><strong>' + e(value) + '</strong><small>' + e(desc) + '</small></div>';
const names = {
  room: '双熊客厅',
  duet: '双熊跳舞',
  run: '郁金香跑操',
  finish: '跑操合影',
  withDesk: '33 人＋控制台',
  full: '72 人＋控制台',
  desk: '主播控制台',
  stage: '采集页',
  audience: '观众端',
};

export function report(r, dir, soak = null, retention = null) {
  const { perf: f, browser: b, visual: v, unit: u, load: l } = r;
  const date = new Date(r.finish).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
  const duration = Math.round((Date.parse(r.finish) - Date.parse(r.start)) / 1000);
  const html = [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>团团放送局 · 本地评测报告</title><style>' +
      css +
      '</style></head><body>',
    '<header><nav><span><svg viewBox="0 0 32 34" aria-hidden="true"><path d="M16 32Q4 32 2 21Q11 21 16 29Q23 20 30 21Q27 32 16 32Z" fill="#a3d8ae"/><path d="M16 24V16" stroke="#a3d8ae" stroke-width="2"/><path d="M16 21Q3 21 5 4L11 9L16 1L21 9L27 4Q29 21 16 21Z" fill="#ff8b80"/></svg>团团放送局 · v' +
      e(r.version) +
      '</span><a href="#checks">验收项</a><a href="#visual">画面</a><a href="#perf">性能</a><a href="results.json">原始数据 ↗</a></nav>',
    '<div class="title"><h1>本地互动直播评测</h1><strong class="score ' +
      (r.success ? '' : 'no') +
      '">' +
      e(r.passed) +
      ' / ' +
      e(r.total) +
      ' 项通过' +
      (r.success ? '' : ' · 未达标') +
      '</strong></div>',
    '<p><time>' +
      e(date) +
      '</time>（北京时间） · 用时 ' +
      duration +
      ' 秒 · ' +
      e(r.platform) +
      ' · Node.js ' +
      e(r.node) +
      ' · Chromium 内核浏览器 ' +
      e(b?.version || f?.browser) +
      '</p></header><main>',
    '<div class="metrics">',
    metric('单元与接口', u ? u.ok + ' / ' + u.total : '—', '规则、身份、音频与几何'),
    metric(
      '浏览器联调',
      b ? b.steps.filter((s) => s.ok).length + ' / ' + b.steps.length : '—',
      '真实页面操作',
    ),
    metric('33 人平均绘制', f ? f.run.meanFps + ' FPS' : '—', '独立 1080 × 1920 画布'),
    metric('指令响应 P95', f ? f.latency.p95 + ' ms' : '—', '本机请求到浏览器刷新'),
    '</div>',
  ];
  if (r.problems.length)
    html.push(
      '<section class="bad"><h2>中断原因</h2>' +
        table(
          ['阶段', '消息'],
          r.problems.map((p) => [p.name, p.error]),
        ) +
        '</section>',
    );
  html.push(
    '<section id="checks"><h2>验收清单</h2><p>每项均有独立门槛。一项失败或执行中断，整次评测即标为未达标。数值只反映本次运行的环境。</p>',
    table(
      ['分组', '检查项', '实测', '通过条件', '状态'],
      r.checks.map((c) => [c.group, c.name, c.value, c.requirement, c.pass]),
    ),
    '</section>',
  );
  if (v) {
    html.push(
      '<section id="visual"><h2>场景与参考图对照</h2><p>打开图片可查看采集画面的固定帧。参考图仅用于标注布局与局部颜色。回归像素差取自本项目已确认的基准画面，不能解读为与原图的相似度。</p>',
      '<div class="gallery">' +
        ['room', 'duet', 'run', 'finish']
          .map(
            (n) =>
              '<figure><a href="evidence/' +
              n +
              '.png"><img src="evidence/' +
              n +
              '.png" width="540" style="height:auto" alt="' +
              names[n] +
              '"></a><figcaption>' +
              names[n] +
              '</figcaption></figure>',
          )
          .join('') +
        '</div>',
      detail(
        '参考图文字锚点 · ' + v.anchors.length + ' 处',
        table(
          ['场景', '文字', '偏离画宽', '偏离画高', '状态'],
          v.anchors.map((a) => [names[a.name], a.label, pct(a.xPct), pct(a.yPct), a.ok]),
        ),
      ),
      detail(
        '参考图区域配色 · ' + v.colors.length + ' 处',
        table(
          ['场景', '采样区域', '参考 RGB', '实测 RGB', '最大通道差', '状态'],
          v.colors.map((a) => [names[a.name], a.label, a.target.join(' '), a.rgb.join(' '), a.err, a.ok]),
        ),
      ),
      detail(
        '固定帧、运动与姓名牌',
        table(
          ['场景', '检查项', '结果', '状态'],
          [
            ...v.ownBaseline.map((a) => [names[a.name], '对项目基准的差异像素', pct(a.percent), a.ok]),
            ...v.motion.map((a) => [names[a.name], '不同时刻的差异像素', pct(a.percent), a.ok]),
            ...v.labels.map((a) => [names[a.name], '姓名牌数量', a.count + ' / ' + a.expected, a.ok]),
            ...(v.overlays ?? []).map((a) => ['上屏文字', a.label, a.ok ? '符合预期' : '需要核对', a.ok]),
          ],
        ),
      ),
      '</section>',
    );
  }
  if (soak) html.push(continuity(soak, retention));
  if (f || l) {
    html.push('<section id="perf"><h2>帧间隔、延迟与长轮次</h2>');
    if (f)
      html.push(
        '<p>在无头浏览器中记录可见画布的实际绘制起点。33 人独立跑操采样约 5 秒，其余约 3 秒。P95 指按时间从短到长排列后，至少 95% 的样本不超过该值。</p>',
        table(
          ['场景', '帧数', '平均 FPS', '中位 FPS', '帧间隔 P95', '最慢一帧', '超 100 ms'],
          ['room', 'run', 'withDesk', 'full'].map((key) => {
            const a = f[key];
            return [
              key === 'run' ? '33 人跑操' : names[key],
              a.frames,
              a.meanFps,
              a.medianFps,
              a.gapP95 + ' ms',
              a.worst + ' ms',
              a.over100,
            ];
          }),
        ),
        '<p>' +
          f.latency.samples +
          ' 次本机点赞请求从发出到采集页绘制对应版本后的下一次刷新，中位 ' +
          f.latency.median +
          ' ms，P95 为 ' +
          f.latency.p95 +
          ' ms，最慢 ' +
          f.latency.worst +
          ' ms。未计入推流、平台分发与观众网络。</p>',
      );
    if (l) {
      const h = l.http,
        s = l.simulation;
      html.push(
        '<h3>并发事件</h3><p>' +
          h.concurrency +
          ' 路并发，' +
          h.requests +
          ' 次本地 HTTP 请求，成功 ' +
          h.acknowledged +
          ' 次，去重 ' +
          h.duplicates +
          ' 次。实际累计 ' +
          h.likes +
          ' 个赞。处理吞吐 ' +
          h.throughput +
          ' 次/秒，请求 P95 为 ' +
          h.p95 +
          ' ms。</p>',
        '<h3>模拟长轮次</h3><p>模拟时钟推进 ' +
          s.virtualHours +
          ' 小时，共 ' +
          s.rounds +
          ' 场，异常 ' +
          s.wrong +
          ' 次。日志最多 ' +
          s.maxLog +
          ' 条，去重记录 ' +
          s.receiptCount +
          ' 条。未进行等时长的持续直播或真人并发测试。</p>',
      );
    }
    html.push('</section>');
  }
  html.push('<section><h2>操作证据与测试明细</h2>');
  if (b) {
    if (b.recording)
      html.push(
        '<p>浏览器导出的 WebM 解码为 ' +
          b.recording.width +
          ' × ' +
          b.recording.height +
          '，时长 ' +
          e(b.recording.seconds) +
          ' 秒。音轨峰值 ' +
          b.recording.peak +
          '，共 ' +
          b.recording.audioFrames +
          ' 个音频采样帧。</p>',
      );
    html.push(
      table(
        ['浏览器流程', '用时', '状态'],
        b.steps.map((s) => [s.name, s.ms ? s.ms + ' ms' : '—', s.ok]),
      ),
      detail(
        '多尺寸布局与无障碍规则',
        table(
          ['视口', '超宽像素', '裁剪面板'],
          b.dimensions.map((d) => [d.width + ' × ' + d.height, d.excess, d.clipping.length]),
        ) +
          table(
            ['检查页面', '通过规则', '需人工判断', '自动违规'],
            b.a11y.map((a) => [names[a.name] || a.name, a.passes, a.incomplete, a.violations.length]),
          ) +
          '<p>自动检查无法覆盖所有读屏、视觉或操作体验。</p>',
      ),
    );
  }
  if (u)
    html.push(
      detail('通过的单元与接口用例', '<ol>' + u.names.map((n) => '<li>' + e(n) + '</li>').join('') + '</ol>'),
    );
  if (r.music)
    html.push(
      detail(
        '原创内置音乐波形',
        table(
          ['曲名', '时长（秒）', '有效值 RMS', '峰值'],
          r.music.map((a) => [a.title, (a.durationMs / 1000).toFixed(2), a.rms, a.peak]),
        ),
      ),
    );
  html.push(
    '</section></main><footer>复测时在源码目录执行 <code>npm ci</code> 和 <code>npm run evaluate</code>。完整结果写入 <code>artifacts/</code>。本报告覆盖本地模拟系统，未连接抖音账号、真实礼物或直播推流。</footer></body></html>',
  );
  writeFileSync(join(dir, 'report.html'), html.join('\n') + '\n');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const dir = resolve('artifacts');
  report(JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8')), dir);
}
