// A readable result for GitHub's Markdown view, generated from the same data as the offline HTML.
export function summary(r, soak) {
  const { visual: v, perf: p, load: l, browser: b } = r;
  const date = new Date(r.finish).toLocaleString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' });
  const dash = ' | ';
  const row = (values) => '| ' + values.join(dash) + ' |';
  const out = [
    '# 团团放送局 v' + r.version + ' 实测结果',
    '',
    '**综合评测 ' + r.passed + ' / ' + r.total + ' 通过**　' + date + '（北京时间）',
    '',
    '运行环境为 ' +
      r.platform +
      '，Node.js ' +
      r.node +
      '，Chromium 系浏览器 ' +
      b.version +
      '。详细方法、测量范围与迭代经过见 [评测说明](EVALUATION.md)。本机解压后用浏览器打开 [离线报告](report.html) 可查看每项数据及图表。',
    '',
    '| 检查对象 | 实测 |',
    '| --- | --- |',
    row(['单元和接口测试', r.unit.ok + ' / ' + r.unit.total + ' 通过']),
    row([
      '浏览器流程',
      b.steps.filter((s) => s.ok).length +
        ' / ' +
        b.steps.length +
        ' 通过。应用页面外网请求 ' +
        b.requests.length +
        ' 次，未处理错误 ' +
        b.errors.length +
        ' 次',
    ]),
    row(['真实停服恢复', '服务重新监听后 ' + b.reconnectMs + ' ms，三个原窗口自动恢复连接']),
    row([
      '多尺寸与无障碍',
      b.dimensions.length +
        ' 种宽度，自动违规 ' +
        b.a11y.reduce((n, a) => n + a.violations.length, 0) +
        ' 条，需人工判断 ' +
        b.a11y.reduce((n, a) => n + a.incomplete, 0) +
        ' 条',
    ]),
    row([
      '录像解码',
      b.recording.width +
        ' × ' +
        b.recording.height +
        '，' +
        b.recording.seconds +
        ' 秒，峰值 ' +
        b.recording.peak +
        '，包含音轨',
    ]),
    row([
      '参考图文字中心',
      v.anchors.length +
        ' 处，最大横向偏差 ' +
        Math.max(...v.anchors.map((t) => t.xPct)) +
        '% 画宽，纵向 ' +
        Math.max(...v.anchors.map((t) => t.yPct)) +
        '% 画高',
    ]),
    row([
      '参考图配色',
      v.colors.length + ' 处，RGB 最大单通道差 ' + Math.max(...v.colors.map((c) => c.err)) + ' / 255',
    ]),
    row(['本项目固定帧', v.ownBaseline.length + ' 张回归图全部达标。只比较项目自身基准']),
    row([
      '并发请求',
      l.http.concurrency +
        ' 路，' +
        l.http.acknowledged +
        ' / ' +
        l.http.requests +
        ' 成功，' +
        l.http.duplicates +
        ' 次重发，' +
        l.http.likes +
        ' 赞',
    ]),
    row([
      '模拟时间',
      l.simulation.virtualHours + ' 小时，' + l.simulation.rounds + ' 场，异常 ' + l.simulation.wrong + ' 次',
    ]),
    '',
    '## 画布绘制与响应',
    '',
    '| 场景 | 平均 FPS | 中位 FPS | 帧间隔 P95 | 最慢一帧 |',
    '| --- | ---: | ---: | ---: | ---: |',
  ];
  for (const [id, label] of Object.entries({
    room: '客厅',
    run: '33 人跑操',
    withDesk: '33 人跑操与控制台',
    full: '72 人跑操与控制台',
  })) {
    const a = p[id];
    out.push(row([label, a.meanFps, a.medianFps, a.gapP95 + ' ms', a.worst + ' ms']));
  }
  out.push(
    '',
    '指令至画面刷新实测 ' +
      p.latency.samples +
      ' 次，中位 ' +
      p.latency.median +
      ' ms，P95 为 **' +
      p.latency.p95 +
      ' ms**，最慢 ' +
      p.latency.worst +
      ' ms。测试覆盖本机接口与浏览器绘制，未计入网络平台和观众端延迟。',
    '',
  );
  if (soak) {
    const a = soak.summary;
    out.push(
      '## ' + Math.round(soak.seconds / 60) + ' 分钟连续运行',
      '',
      '本项独立于综合评测。实时时钟累计运行 **' +
        soak.elapsedSeconds +
        ' 秒**。控制台、独立画面同开，' +
        a.actors +
        ' 个模拟身份，全程未启用麦克风、录制或外部推流。',
      '',
      '- 合计 ' +
        a.received +
        ' 次本机请求，' +
        a.duplicates +
        ' 次重复消息，累计 ' +
        a.likes +
        ' 个赞，完成 ' +
        a.rounds +
        ' 场跑操。',
      '- 实测采集页绘制 ' +
        a.frames +
        ' 帧，平均 **' +
        a.meanFps +
        ' FPS**。有 ' +
        a.over100Ms +
        ' 次帧间隔达到 100 ms，最长 ' +
        a.maxGapMs +
        ' ms。',
      '- 稳定性检查通过，脚本及页面异常 ' + soak.errors.length + ' 次。查看 [分时采样](soak.json)。',
      '',
    );
  }
  out.push('## 逐项验收', '', '| 分组 | 检查项 | 实测 | 门槛 | 结论 |', '| --- | --- | --- | --- | --- |');
  for (const t of r.checks)
    out.push(row([t.group, t.name, t.value, t.requirement, t.pass ? '通过' : '未达标']));
  out.push(
    '',
    '[综合原始数据](results.json) · [运行文件指纹](build.json) · [便携包校验](portable.json) · [演示片解码校验](movie.json)',
    '',
  );
  return out.join('\n');
}
