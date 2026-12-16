import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { session } from './browser-kit.mjs';
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
export async function audit(page) {
  await page.evaluate(axe);
  return page.evaluate(async () => {
    const report = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      resultTypes: ['violations', 'incomplete'],
    });
    return {
      passes: report.passes.length,
      incomplete: report.incomplete.length,
      review: report.incomplete.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      violations: report.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.slice(0, 6).map((n) => [n.target, n.failureSummary.slice(-200)]),
      })),
    };
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await session(async ({ web, url }) => {
    for (const path of ['/', '/audience', '/stage']) {
      const p = await web.newPage({ viewport: { width: 1366, height: 768 } });
      p.on('pageerror', (e) => console.error(e.message));
      await p.goto(url + path);
      await p.waitForTimeout(900);
      console.log(path, JSON.stringify(await audit(p)));
      await p.close();
    }
  });
}
