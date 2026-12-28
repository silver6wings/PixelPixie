import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { TUTORIAL_NO_MATCH, effectAssets, hitAssets, legacyAssets, tutorialAssets, UI } from '../src/art.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const appid = process.env.WX_APPID || 'touristappid';
if (appid !== 'touristappid' && !/^wx[0-9a-f]{16}$/i.test(appid)) {
  throw new Error('WX_APPID 需要是微信公众平台提供的小游戏 AppID');
}
const web = resolve(root, 'dist/web');
const wechat = resolve(root, 'dist/wechat');
const legacyRoot = resolve(root, '../PixelPixie-master/Objc/Resource');
const picturesRoot = resolve(root, '../PixelPixie-master/Pictures');
for (const target of [web, wechat]) await mkdir(resolve(target, 'audio'), { recursive: true });

async function copyArt(target) {
  const files = [
    ...legacyAssets.map(([output, source]) => [output, resolve(legacyRoot, source)]),
    ...[...tutorialAssets, ...effectAssets].map(([output, source]) => [output, resolve(picturesRoot, source)]),
    [TUTORIAL_NO_MATCH, resolve(root, 'assets/tutorial-no-match.png')],
    ...hitAssets.map(([output, source]) => [output, resolve(root, 'assets/hit-outlined', source)]),
    [UI.fontLatin, resolve(root, 'assets/mouse-atlas.png')],
    [UI.fontHan, resolve(root, 'assets/han-atlas.png')],
    ['art/UNIFONT-LICENSE.txt', resolve(root, 'assets/UNIFONT-LICENSE.txt')],
  ];
  await Promise.all([...new Set(files.map(([output]) => dirname(resolve(target, output))))].map(
    (dir) => mkdir(dir, { recursive: true }),
  ));
  await Promise.all(files.map(([output, source]) => copyFile(source, resolve(target, output))));
}

const bundle = (entry, output) => build({
  absWorkingDir: root,
  entryPoints: [entry],
  outfile: resolve(output, 'game.js'),
  bundle: true,
  minify: true,
  charset: 'utf8',
  format: 'iife',
  platform: 'browser',
  target: 'es2018',
});
const json = (output, file, value) => writeFile(resolve(output, file), `${JSON.stringify(value, null, 2)}\n`);

function tone(notes, noteLength) {
  const rate = 22050;
  const total = Math.round(rate * noteLength * notes.length);
  const wav = Buffer.alloc(44 + total * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(total * 2, 40);
  for (let i = 0; i < total; i++) {
    const time = i / rate;
    const index = Math.min(notes.length - 1, Math.floor(time / noteLength));
    const local = time - index * noteLength;
    const amp = Math.max(0, Math.min(1, local / 0.006, (noteLength - local) / 0.025));
    const phase = 2 * Math.PI * notes[index] * local;
    const sound = Math.sin(phase) + 0.17 * Math.sin(phase * 2);
    wav.writeInt16LE(Math.round(4900 * amp * sound), 44 + i * 2);
  }
  return wav;
}

await Promise.all([
  bundle('src/web.js', web),
  bundle('src/wechat.js', wechat),
  copyArt(web),
  copyArt(wechat),
  ...['index.html', 'style.css', 'icon.svg'].map((file) => copyFile(resolve(root, 'web', file), resolve(web, file))),
  json(wechat, 'game.json', { deviceOrientation: 'portrait' }),
  json(wechat, 'project.config.json', {
    appid,
    projectname: 'PixelPixie',
    compileType: 'game',
    setting: { es6: false, minified: true, urlCheck: true },
  }),
  ...[web, wechat].flatMap((dir) => [
    writeFile(resolve(dir, 'audio/eat.wav'), tone([523.25, 659.25], 0.07)),
    writeFile(resolve(dir, 'audio/level.wav'), tone([523.25, 659.25, 783.99, 1046.5], 0.075)),
  ]),
]);
console.log('浏览器：dist/web/index.html  |  微信开发者工具：dist/wechat');
if (appid === 'touristappid') console.log('微信包使用占位 AppID；上传前请用真实游戏 AppID 重新构建或导入时设置。');
