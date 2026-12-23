// What the browser downloads, gzip: the title, the first turn of a match, and everything short of 3D.
// Run after "npm run build": URL=... node docs/v3/qa/weight.cjs [dist folder]
const { gzipSync } = require('node:zlib');
const { readFileSync, readdirSync } = require('node:fs');
const { open, start, clearDialogs } = require('./helpers.cjs');

const dist = process.argv[2] || 'dist';
const size = name => gzipSync(readFileSync(`${dist}/${name}`), { level: 9 }).length;
const kb = bytes => `${(bytes / 1024).toFixed(0)} KB`;

(async () => {
  const { browser, page, problems, requests } = await open({ instant: true });
  const loaded = () => [...new Set(requests.map(url => /\/(assets\/[^?]+\.(?:js|css))/.exec(url)?.[1]).filter(Boolean))];
  await page.locator('.title-menu').waitFor();
  const first = loaded();
  await start(page, 'usa');
  await clearDialogs(page, problems);
  await page.waitForTimeout(4000);
  const match = loaded();
  const all = readdirSync(`${dist}/assets`).filter(f => /\.(js|css)$/.test(f) && !/ArcticMap3D/.test(f)).map(f => `assets/${f}`);
  const sum = list => kb(list.reduce((total, name) => total + size(name), 0));
  console.log(`title ${sum(first)}; first turn of a match ${sum(match)}; everything without 3D ${sum(all)}`);
  console.log(match.map(name => `${kb(size(name)).padStart(8)} ${name}`).sort().reverse().join('\n'));
  await browser.close();
})();
