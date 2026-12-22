// node render.mjs stills 0,3.5,9 [tileWidth] [name]   |   node render.mjs video 0 54.85
// stills: one labelled contact sheet in ../out/sheet-<name>.jpg. video: video-only ../out/pupils-custom.mp4 + ../out/timeline.json
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import { pathToFileURL, fileURLToPath } from 'node:url';
const REPO = 'E:/Youtube Project/whatif-3d', HERE = path.dirname(fileURLToPath(import.meta.url)), SHOW = path.dirname(HERE), OUT = path.join(SHOW, 'out');
const puppeteer = (await import(pathToFileURL(createRequire(REPO + '/package.json').resolve('puppeteer-core')))).default;
const free = os.freemem() / 2 ** 30; if (free < 2) { console.error(`only ${free.toFixed(2)} GB free, need 2`); process.exit(3); }
fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const p = new URL(q.url, 'http://x').pathname, f = p.startsWith('/three/') ? REPO + '/node_modules/three/' + p.slice(7) : p === '/words.json' ? path.join(SHOW, 'words.json') : path.join(HERE, p === '/' ? 'index.html' : p); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 600000, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
let errors = 0;
try {
  const pg = await b.newPage(); pg.on('pageerror', e => { errors++; console.error('PAGE', e.message); }); pg.on('console', m => m.type() === 'error' && (errors++, console.error('CON', m.text())));
  await pg.goto(`http://127.0.0.1:${srv.address().port}/`); await pg.waitForFunction('window.__ready', { timeout: 120000 }); console.log('GPU:', await pg.evaluate('window.__gpu'));
  const DUR = await pg.evaluate('window.__timeline.duration');
  fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify(await pg.evaluate('window.__timeline'), null, 1));
  if (process.argv[2] === 'stills') {
    const ts = process.argv[3].split(',').map(Number), tw = +(process.argv[4] || 360), name = process.argv[5] || 'stills';
    const jpg = await pg.evaluate((ts, tw) => { const th = tw * 16 / 9, cols = Math.min(ts.length, Math.floor(2400 / tw)) || 1, rows = Math.ceil(ts.length / cols);
      const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * th; const g = c.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height);
      ts.forEach((t, i) => { window.__draw(t); const x = (i % cols) * tw, y = Math.floor(i / cols) * th; g.drawImage(window.__out, x, y, tw, th); g.font = 'bold 22px Arial'; g.fillStyle = '#0f0'; g.fillText('t=' + t, x + 6, y + 24); g.strokeStyle = '#000'; g.strokeRect(x, y, tw, th); });
      return c.toDataURL('image/jpeg', .9).slice(23); }, ts, tw);
    fs.writeFileSync(path.join(OUT, `sheet-${name}.jpg`), Buffer.from(jpg, 'base64')); console.log('sheet', ts.length, 'stills');
  } else {
    const a = +(process.argv[3] ?? 0), z = +(process.argv[4] ?? DUR), n = Math.round((z - a) * 30), t0 = Date.now();
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30', path.join(OUT, 'pupils-custom.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    const grab = t => pg.evaluate(x => window.__grab(x), t).then(s => Buffer.from(s, 'base64'));
    for (let i = 0; i < n; i++) if (!ff.stdin.write(await grab(a + i / 30))) await new Promise(ok => ff.stdin.once('drain', ok));
    ff.stdin.end(); await new Promise(ok => ff.on('close', ok)); console.log(`${n} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
} finally { await b.close(); srv.close(); console.log('page errors:', errors); }
