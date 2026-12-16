// Build a single, network-free preview for file:// and GitHub Releases.
// Keep the sample on the same renderer and event engine as the product.
// Only local, static imports are allowed. A native import map keeps each module
// unique without a bundler, an install step, a server or file:// module requests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const dir = 'docs/home/';
const read = (key) => readFileSync(key, 'utf8').replaceAll('\r\n', '\n');
const data = (type, buffer) => 'data:' + type + ';base64,' + buffer.toString('base64');
const imports = {};
function embed(path) {
  assert.match(path, /^(?:docs\/home|public\/js|src)\/[a-z-]+\.m?js$/);
  const name = 'tulip/' + path;
  if (Object.hasOwn(imports, name)) return name;
  imports[name] = '';
  const source = read(path).replace(/\bfrom\s+['"](\.[^'"]+)['"]/g, (_, file) => {
    const child = posix.join(posix.dirname(path), file);
    return 'from ' + JSON.stringify(embed(child));
  });
  assert.doesNotMatch(source, /\bimport\s*(?:\(|['"])/, '需要显式打包的模块 ' + path);
  imports[name] = data('text/javascript;charset=utf-8', Buffer.from(source));
  return name;
}
const entry = embed(dir + 'try.js');
const csp =
  "default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
const inline = (tag, source) => '<' + tag + '>' + source + '</' + tag + '>';
const page = read(dir + 'preview.template.html')
  .replace(
    /<meta charset="utf-8"\s*\/?\s*>/,
    '<meta charset="utf-8">\n    <meta http-equiv="Content-Security-Policy" content="' + csp + '">',
  )
  .replace(/((?:href|src)=")([^"]+\.(?:svg|png))"/g, (_, before, file) => {
    const name = posix.join(dir, file);
    assert.match(
      name,
      /^(?:public\/art\/(?:room|field)\.png|public\/art\/logo\.svg|docs\/evidence\/control\.png)$/,
    );
    return before + data(name.endsWith('.svg') ? 'image/svg+xml' : 'image/png', readFileSync(name)) + '"';
  })
  .replace(/<link rel="stylesheet" href="home\.css"\s*\/?\s*>/, () => inline('style', read(dir + 'home.css')))
  .replace('<script src="actions.js"></script>', () => inline('script', read(dir + 'actions.js')))
  .replace(
    '<script type="module" src="try.js"></script>',
    () =>
      '<script type="importmap">' +
      JSON.stringify({ imports }) +
      '</script>\n    <script type="module">import "' +
      entry +
      '";</script>',
  );
assert.ok(page.includes('<script type="importmap">') && page.includes('Content-Security-Policy'));
assert.doesNotMatch(page, /\bsrc="(?!data:)|href="(?!https:\/\/github.com\/wind127\/tulip-live|data:|#)/);
const out = 'dist/Tulip-Live-preview.html';
mkdirSync('dist', { recursive: true });
writeFileSync(out, page);
console.log(
  out,
  Buffer.byteLength(page),
  'bytes',
  Object.keys(imports).length,
  'modules',
  createHash('sha256').update(page).digest('hex'),
);
