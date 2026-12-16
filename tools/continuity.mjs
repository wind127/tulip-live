// Reports are self-contained. Accessible SVG plots remain readable without JavaScript or a network.
const fmt = (value, digits = 2) => Number(value.toFixed(digits));
function plot(rows, series, unit, max) {
  const seconds = rows.at(-1).at,
    width = 920,
    height = 162;
  const x = (t) => 48 + fmt((width * t) / seconds);
  const y = (n) => 22 + height - fmt((height * n) / max);
  const parts = [
    '<svg role="img" aria-label="' +
      series.map((s) => s.title).join('、') +
      '随时间变化，纵轴单位 ' +
      unit +
      '" viewBox="0 0 990 226" style="width:100%;min-width:540px;height:auto;display:block;font-size:14px">',
  ];
  for (let i = 0; i <= 4; i++) {
    const v = fmt((max * i) / 4, 1);
    parts.push(
      '<line x1="48" x2="968" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#dfeae5"/>',
      '<text x="36" y="' + (y(v) + 5) + '" fill="#536b62" text-anchor="end">' + v + '</text>',
    );
  }
  const minutes = Math.round(seconds / 60);
  const every = minutes >= 10 ? Math.ceil(minutes / 6) : 1;
  for (let i = 0; i <= minutes; i += every) {
    const pos = x(Math.min(i * 60, seconds));
    parts.push('<text x="' + pos + '" y="211" fill="#536b62" text-anchor="middle">' + i + ' 分</text>');
  }
  for (const { key, color, title } of series) {
    const data = rows.filter((v) => Number.isFinite(v[key]));
    parts.push(
      '<polyline fill="none" stroke="' +
        color +
        '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="' +
        data.map((o) => x(o.at) + ',' + y(o[key])).join(' ') +
        '"/>',
    );
    for (const row of data) {
      parts.push(
        '<circle cx="' +
          x(row.at) +
          '" cy="' +
          y(row[key]) +
          '" r="3.1" fill="' +
          color +
          '"><title>第 ' +
          fmt(row.at, 1) +
          ' 秒 · ' +
          title +
          ' ' +
          row[key] +
          ' ' +
          unit +
          '</title></circle>',
      );
    }
  }
  parts.push('</svg>');
  return (
    '<div class="table">' +
    parts.join('') +
    '</div><p style="text-align:center">' +
    series
      .map(
        (s) => '<span style="padding:0 10px;font-weight:600;color:' + s.color + '">● ' + s.title + '</span>',
      )
      .join('') +
    '（' +
    unit +
    '）</p>'
  );
}

function isolatedCheck(run) {
  if (!run?.success) return '';
  const retained = run.samples.filter((s) => s.receipts === 8192).map((s) => s.heapMiB);
  return (
    '<h3>单独启动服务测内存</h3><p>为排除测试工具的堆开销，另起一个服务子进程，保持 ' +
    run.streams +
    ' 路状态订阅。共发出 ' +
    run.total.toLocaleString('en-US') +
    ' 个事件，每 ' +
    run.batch.toLocaleString('en-US') +
    ' 个事件在空闲时强制回收再测量。去重记录达到 8,192 条上限后，服务堆占用介于 <b>' +
    Math.min(...retained) +
    ' 至 ' +
    Math.max(...retained) +
    ' MiB</b>，极差 ' +
    run.afterCapSpreadMiB +
    ' MiB。此项只验证给定负载下的回收后占用。<a href="retention.json">独立进程采样 ↗</a></p>'
  );
}
export function continuity(r, retention = null) {
  if (!r?.success || !r.summary || r.samples?.length < 2) return '';
  const { summary: a, samples } = r;
  const fps = [{ title: '采集页平均绘制帧率', key: 'meanFps', color: '#1c7758' }];
  const memory = [
    { title: '本机服务与测试进程', key: 'nodeMiB', color: '#35639a' },
    { title: '控制台页面', key: 'deskMiB', color: '#8f507f' },
    { title: '采集页面', key: 'stageMiB', color: '#1c7758' },
  ];
  const memMax = Math.max(...samples.flatMap((s) => memory.map((m) => s[m.key])));
  const peak = Math.max(...samples.slice(1).map((s) => s.meanFps));
  const low = Math.min(...samples.slice(1).map((s) => s.meanFps));
  return [
    '<section id="soak"><h2>附加实测 · ' + Math.round(r.seconds / 60) + ' 分钟连续放送</h2>',
    '<p>独立于上方验收清单。本机按真实时间运行 ' +
      r.elapsedSeconds +
      ' 秒，同时打开控制台和采集页，保留 ' +
      a.actors +
      ' 个模拟角色。约每秒发一次互动，自动补歌，穿插重复请求。每轮 37 秒、2 圈，合影后再从客厅达标起跑。浏览器静音，未打开录像。</p>',
    '<p>共处理 <b>' +
      a.received +
      '</b> 次请求，识别 ' +
      a.duplicates +
      ' 次重发，记录 ' +
      a.likes +
      ' 个赞和 ' +
      a.giftCount +
      ' 次送礼，完成 <b>' +
      a.rounds +
      '</b> 场。采样期间角色数量、点赞累计、缓存上限与预期一致，页面异常 ' +
      r.errors.length +
      ' 次。本机 HTTP 回执耗时 P95 为 ' +
      a.httpP95 +
      ' ms。</p>',
    '<h3>连续绘制</h3><p>共绘制 ' +
      a.frames +
      ' 帧，加权平均 <b>' +
      a.meanFps +
      ' FPS</b>。相邻采样区间的均值在 ' +
      low +
      ' 至 ' +
      peak +
      ' FPS 之间。帧间隔达到 100 ms 的情况有 ' +
      a.over100Ms +
      ' 次，最长 ' +
      a.maxGapMs +
      ' ms。</p>',
    plot(samples, fps, 'FPS', Math.max(60, Math.ceil(peak / 20) * 20)),
    '<details><summary>查看 JavaScript 堆占用</summary>',
    plot(samples, memory, 'MiB', Math.ceil(memMax / 20) * 20),
    '<p>每约 10 秒读取 Node.js 堆及浏览器 Performance 指标。未强制回收内存。数值包含测试代码开销，未计入 GPU、原生音视频缓冲或其他进程，不能单独用于判断内存泄漏。</p></details>',
    isolatedCheck(retention),
    '<p>趋势图覆盖这次运行所在电脑的负载波动。每个点代表相邻采样之间的平均值或该时刻堆快照。<a href="soak.json">查看完整实测数据 ↗</a></p></section>',
  ].join('\n');
}
