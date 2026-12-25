// Writes a hash of the app's files into sw.js. Run with `npm run stamp`.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (name) => new URL(name, import.meta.url);

export function versions() {
  const sw = readFileSync(path('sw.js'), 'utf8').replaceAll('\r\n', '\n');
  const files = [...sw.match(/FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));
  const hash = createHash('sha256').update(sw.replace(/VERSION = '\w*'/, ''));
  for (const file of files) {
    const bytes = readFileSync(path(file));
    // Ignore line-ending differences between Windows and Git checkouts.
    hash.update(file).update(file.endsWith('.png') ? bytes : bytes.toString('utf8').replaceAll('\r\n', '\n'));
  }
  return { sw, files, stamped: /VERSION = '(\w*)'/.exec(sw)[1], actual: hash.digest('hex').slice(0, 12) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { sw, actual } = versions();
  writeFileSync(path('sw.js'), sw.replace(/VERSION = '\w*'/, `VERSION = '${actual}'`));
  console.log(`Stamped ${actual}`);
}
