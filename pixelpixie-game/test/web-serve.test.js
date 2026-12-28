import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { effectAssets } from '../src/art.js';

test('local browser server serves every smoke and star frame', { timeout: 10_000 }, async (t) => {
  const server = spawn(process.execPath, ['tools/serve.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => server.kill());
  const lines = createInterface({ input: server.stdout });
  let base;
  for await (const line of lines) {
    const url = line.match(/http:\/\/127\.0\.0\.1:\d+\//);
    if (url) { [base] = url; break; }
  }
  assert.ok(base, 'the local preview server did not start');
  await Promise.all(effectAssets.map(async ([path]) => {
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('content-type'), 'image/png');
    const expected = await readFile(new URL(`../dist/web/${path}`, import.meta.url));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected, path);
  }));
});
