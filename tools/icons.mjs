import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const keys =
  'activity audio-lines arrow-up-right arrow-right camera check check-check chevron-down chevron-right circle-help circle-plus clipboard-list copy crown download expand external-link eye flag flower-2 gift heart home house info list-music loader lock maximize-2 message-circle message-square minus music music-2 music-4 octagon-pause panels-top-left pause paw-print person-standing play plus radio repeat rotate-ccw save search send settings settings-2 shuffle skip-forward sliders-horizontal sparkles square square-check star timer trophy upload user user-round user-round-plus users users-round volume-1 volume-2 volume-x waves wifi wifi-off x Zap'
    .toLowerCase()
    .split(' ');
const symbols = [];
for (const name of keys) {
  try {
    const file = readFileSync('node_modules/lucide-static/icons/' + name + '.svg', 'utf8');
    symbols.push(
      '<symbol id="' +
        name +
        '" viewBox="0 0 24 24">' +
        file
          .slice(file.indexOf('>', file.indexOf('<svg')) + 1, file.indexOf('</svg>'))
          .trim()
          .replace(/\s+/g, ' ') +
        '</symbol>',
    );
  } catch {
    console.log('skipped ' + name);
  }
}
writeFileSync(
  'public/art/controls.svg',
  '<svg xmlns="http://www.w3.org/2000/svg"><!-- Lucide, see THIRD-PARTY-LUCIDE.txt -->\n' +
    symbols.join('\n') +
    '\n</svg>\n',
);
copyFileSync('node_modules/lucide-static/LICENSE', 'THIRD-PARTY-LUCIDE.txt');
