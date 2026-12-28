import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TUTORIAL_NO_MATCH, effectAssets, hitAssets, legacyAssets, tutorialAssets, UI } from '../src/art.js';

const dist = fileURLToPath(new URL('../dist/web/', import.meta.url));
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/icon.svg', ['icon.svg', 'image/svg+xml']],
  ['/game.js', ['game.js', 'text/javascript; charset=utf-8']],
  ['/audio/eat.wav', ['audio/eat.wav', 'audio/wav']],
  ['/audio/level.wav', ['audio/level.wav', 'audio/wav']],
  ...[UI.fontLatin, UI.fontHan, TUTORIAL_NO_MATCH, ...[...legacyAssets, ...tutorialAssets, ...hitAssets, ...effectAssets].map(([output]) => output)].map(
    (path) => [`/${path}`, [path, 'image/png']],
  ),
  ['/art/UNIFONT-LICENSE.txt', ['art/UNIFONT-LICENSE.txt', 'text/plain; charset=utf-8']],
]);
const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT 必须是 0–65535 的整数');
await readFile(resolve(dist, 'index.html')).catch(() => {
  throw new Error('没有浏览器构建产物，请先运行 npm run build');
});

const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const entry = files.get((req.url ?? '').split('?')[0]);
  if (!entry) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(resolve(dist, entry[0]));
    res.writeHead(200, {
      'Content-Type': entry[1],
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }).end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(500).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log(`像素精灵试玩：http://127.0.0.1:${server.address().port}/`));
