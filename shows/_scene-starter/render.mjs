// node render.mjs <show-slug> stills t1,t2,... [tileWidth] [name]  ->  shows/<slug>/out/sheet-<name>.jpg (+ out/timeline.json)
// node render.mjs <show-slug> video [start end]                    ->  shows/<slug>/out/<slug>.mp4 (video only; a partial clip is <slug>-<start>-<end>.mp4) + out/timeline.json
// node render.mjs <show-slug> check                                ->  prints problems with times, "CHECK OK" and exit 0 when clean, else exit 1
// node render.mjs <show-slug> frames                               ->  24 review frames + sheet1.jpg, sheet2.jpg of out/<slug>.mp4 in out/review
// The show holds shows/<slug>/words.json and shows/<slug>/scene/scene.js (which imports /starter/stage.js). Exit 3 = still under 2 GB free memory after waiting 8 minutes, exit 4 = no turn at Chrome in that time (only one at a time in the project; frames needs neither).
import http from 'node:http'; import net from 'node:net'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { pathToFileURL, fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), [slug, mode, ...args] = process.argv.slice(2);
if (!slug || !['stills', 'video', 'check', 'frames'].includes(mode)) { console.error('usage: node render.mjs <show-slug> stills t1,t2,... [width] [name] | video [start end] | check | frames'); process.exit(2); }
const SHOW = path.join(REPO, 'shows', slug), SCENE = path.join(SHOW, 'scene'), OUT = path.join(SHOW, 'out');
for (const f of [path.join(SCENE, 'scene.js'), path.join(SHOW, 'words.json')]) if (!fs.existsSync(f)) { console.error('missing', f); process.exit(2); }
const probe = f => { const [w, h, n] = String(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames', '-of', 'csv=p=0', f])).trim().split(',').map(Number); return { w, h, n }; };
if (mode === 'frames') { frames(); process.exit(0); }   // ffmpeg only, no Chrome
// at most 8 minutes in all: with a check of up to 6 that stays under the 15 a builder's command may take (child_env in pipeline/engine.py)
const freeGB = () => os.freemem() / 2 ** 30, giveUp = Date.now() + 8 * 60000, TURN = 47391; let turn;
// one Chrome at a time in the whole project, for every show: the turn is this local port, which Windows frees however its holder ends
for (let said = false, e; ; await new Promise(ok => setTimeout(ok, 2000))) {
  turn = net.createServer();      // a new one each try, so no listeners pile up
  if (!(e = await new Promise(ok => turn.once('error', ok).listen(TURN, '127.0.0.1', () => ok(null))))) break;
  if (e.code !== 'EADDRINUSE') throw e;
  if (!said) { said = true; console.error('another render of this project has the turn at Chrome: waiting up to 7 minutes for this one'); }
  // 7, so at least 1 of the 8 is left for the memory of the Chrome before, which may still be on its way back
  if (Date.now() >= giveUp - 60000) { console.error(`no turn at Chrome after 7 minutes: another render still has it (port ${TURN} on 127.0.0.1)`); process.exit(4); }
}
turn.unref();   // held until this process ends
if (freeGB() < 2) console.error(`only ${freeGB().toFixed(2)} GB free, need 2: waiting up to ${Math.ceil((giveUp - Date.now()) / 60000)} minutes for memory`);
for (let free; (free = freeGB()) < 2; await new Promise(ok => setTimeout(ok, 5000))) if (Date.now() >= giveUp) { console.error(`only ${free.toFixed(2)} GB free, need 2`); process.exit(3); }
// file times before the scene is read: a changed one later means another run replaced that file meanwhile
const stamp = f => fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs, before = new Map(fs.existsSync(OUT) ? fs.readdirSync(OUT).map(f => [f, stamp(path.join(OUT, f))]) : []);
// 24 frames of the finished video: first, last, the middle of every spoken sentence (timing.txt), the rest in the widest gaps
function frames() {
  const mp4 = path.join(OUT, `${slug}.mp4`), timing = path.join(SHOW, 'timing.txt'), dir = path.join(OUT, 'review');
  for (const f of [mp4, timing]) if (!fs.existsSync(f)) { console.error('missing', f); process.exit(2); }
  const { n } = probe(mp4), mids = fs.readFileSync(timing, 'utf8').split(/\r?\n/).filter(l => l.trim()).map(l => { const m = l.match(/^\s*([\d.]+)-([\d.]+)/); if (!m) throw new Error('bad timing.txt line: ' + l); return Math.round((+m[1] + +m[2]) * 15); });
  if (mids.some(i => i >= n)) throw new Error(`timing.txt runs past the end of the video (${(n / 30).toFixed(2)} s)`);
  const pick = new Set([0, n - 1, ...mids]);
  if (pick.size > 24 || n < 24) throw new Error(`cannot fit ${mids.length} sentences plus first and last into 24 frames of ${n}`);
  while (pick.size < 24) { const s = [...pick].sort((a, b) => a - b); let k = 1; for (let i = 2; i < s.length; i++) if (s[i] - s[i - 1] > s[k] - s[k - 1]) k = i; pick.add(Math.floor((s[k] + s[k - 1]) / 2)); }
  const ids = [...pick].sort((a, b) => a - b), vf = `select='${ids.map(i => `eq(n,${i})`).join('+')}',scale=540:-2`;
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^(f\d\d_.*|sheet[12])\.jpg$/.test(f)) fs.rmSync(path.join(dir, f));
  const ff = (filter, to) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-vf', filter, '-fps_mode', 'passthrough', '-q:v', '3', path.join(dir, to)], { stdio: 'inherit' });
  ff(vf, 'f%02d_.jpg'); ff(vf + ',tile=6x2', 'sheet%d.jpg');
  ids.forEach((id, i) => { const k = String(i + 1).padStart(2, '0'); fs.renameSync(path.join(dir, `f${k}_.jpg`), path.join(dir, `f${k}_${(id / 30).toFixed(2)}s.jpg`)); });
  console.log(`${ids.length} frames + sheet1.jpg, sheet2.jpg ->`, dir);
}
const puppeteer = (await import(pathToFileURL(createRequire(REPO + '/package.json').resolve('puppeteer-core')))).default;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const route = p => p.startsWith('/three/') ? path.join(REPO, 'node_modules/three', p.slice(7)) : p.startsWith('/starter/') ? path.join(HERE, p.slice(9)) : p === '/' ? path.join(HERE, 'index.html') : p === '/words.json' ? path.join(SHOW, 'words.json') : path.join(SCENE, p);
const srv = http.createServer((q, r) => { const f = route(decodeURIComponent(new URL(q.url, 'http://x').pathname)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));   // port 0: each run gets its own free port
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 600000, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = []; let over = false;
// a crash alone leaves the pending evaluate waiting: closing Chrome makes it fail at once, in every mode
const crash = who => { if (over) return; over = true; console.error(`CRASH: ${who} crashed or was killed (often out of memory)`); process.exitCode = 1; b.close().catch(() => {}); };
b.on('disconnected', () => crash('Chrome'));
try {
  const pg = await b.newPage(); pg.on('error', () => crash('the Chrome page')); let loadFail; const failed = new Promise((_, no) => loadFail = no); failed.catch(() => {});
  pg.on('pageerror', e => { errors.push('PAGE ' + e.message); console.error('PAGE', e.message); loadFail(e); }); pg.on('console', m => m.type() === 'error' && (errors.push('CON ' + m.text()), console.error('CON', m.text())));
  await pg.goto(`http://127.0.0.1:${srv.address().port}/`);
  await Promise.race([pg.waitForFunction('window.__ready', { timeout: 120000 }), failed]);   // a broken scene fails at once, not after 120 s
  console.log('GPU:', await pg.evaluate('window.__gpu'));
  const meta = await pg.evaluate('window.__meta'), DUR = meta.duration;
  if (!(Number.isFinite(DUR) && DUR > 0)) throw new Error(`run() needs a duration above 0, got ${DUR}`);
  for (const m of await pg.evaluate('window.__selfCheck')) console.error('SELF-CHECK', m);
  if (mode !== 'check') { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify(meta, null, 1)); }
  if (mode === 'stills') {
    const ts = args[0].split(',').map(Number), tw = +(args[1] || 360), name = args[2] || 'stills';
    const jpg = await pg.evaluate((ts, tw) => { const th = tw * 16 / 9, cols = Math.min(ts.length, Math.floor(2400 / tw)) || 1, rows = Math.ceil(ts.length / cols);
      const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * th; const g = c.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height);
      ts.forEach((t, i) => { window.__draw(t); const x = (i % cols) * tw, y = Math.floor(i / cols) * th; g.drawImage(window.__out, x, y, tw, th); g.font = 'bold 22px Arial'; g.fillStyle = '#0f0'; g.fillText('t=' + t, x + 6, y + 24); g.strokeStyle = '#000'; g.strokeRect(x, y, tw, th); });
      const s = c.toDataURL('image/jpeg', .9).slice(23); window.__alive(ts[ts.length - 1]); return s; }, ts, tw);
    fs.writeFileSync(path.join(OUT, `sheet-${name}.jpg`), Buffer.from(jpg, 'base64')); console.log('sheet', ts.length, 'stills ->', path.join(OUT, `sheet-${name}.jpg`));
  } else if (mode === 'video') {
    const a = +(args[0] ?? 0), z = +(args[1] ?? DUR), n = Math.round((z - a) * 30), t0 = Date.now();
    if (!(a >= 0 && n > 0)) throw new Error(`bad range ${args.join(' ')}`);
    const part = a !== 0 || n !== Math.round(DUR * 30), file = path.join(OUT, part ? `${slug}-${a}-${z}.mp4` : `${slug}.mp4`), tmp = file.replace(/mp4$/, `tmp-${process.pid}.mp4`);   // own temp name per run
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
    let exit; const done = new Promise(ok => { ff.on('close', c => ok(exit = c ?? 'killed')); ff.on('error', e => ok(exit = e.message)); }), grab = t => pg.evaluate(x => window.__grab(x), t).then(s => Buffer.from(s, 'base64'));
    ff.stdin.on('error', () => {});   // ffmpeg gone: its exit code says why
    try {
      for (let i = 0; i < n && exit === undefined; i++) if (!ff.stdin.write(await grab(a + i / 30))) await Promise.race([done, new Promise(ok => ff.stdin.once('drain', ok))]);
      ff.stdin.end(); if (await done) throw new Error(`ffmpeg exit ${exit}`);
      const got = probe(tmp); console.log(`frames ${got.n} of ${n} expected, ${got.w}x${got.h}`);
      if (got.n !== n || got.w !== 1080 || got.h !== 1920) throw new Error('wrong frame count or size');
    } catch (e) { ff.kill(); await done; fs.rmSync(tmp, { force: true }); throw new Error(`video not written, ${path.basename(file)} left as it was: ${e.message}`); }
    let kept = file, why; const now = stamp(file);
    if (now !== undefined && now !== before.get(path.basename(file))) why = 'another run replaced it after this run started';
    else try { fs.renameSync(tmp, file); } catch (e) { why = `it is in use by another program (${e.code})`; }   // Windows: no replacing a file another program has open
    if (why) { kept = file.replace(/mp4$/, `new-${t0}.mp4`); try { fs.renameSync(tmp, kept); } catch { kept = tmp; }   // own name, or the next run would overwrite it
      console.error(`did not replace ${file}: ${why}. That file was left as it is, the video of this run is kept as ${kept}`); process.exitCode = 1; }
    console.log(`${n} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s ->`, kept);
    if (part) console.log(`PARTIAL clip ${a}-${z} s of ${DUR} s, not the full video`);
    if (errors.length) { console.error(`video kept, but the page had ${errors.length} error(s): exit 1`); process.exitCode = 1; }
  } else {
    const t0 = Date.now(), ts = []; for (let i = 0; i * .25 < DUR; i++) ts.push(i * .25); ts.push(DUR - 1 / 30);
    const S = await pg.evaluate(ts => { const c = document.createElement('canvas'); c.width = 135; c.height = 240; const q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high';
      return ts.map(t => { window.__draw(t); q.drawImage(window.__out, 0, 0, 135, 240); const d = q.getImageData(0, 0, 135, 240).data, px = new Array(d.length / 4); window.__alive(t);
        for (let i = 0; i < px.length; i++) px[i] = .299 * d[4 * i] + .587 * d[4 * i + 1] + .114 * d[4 * i + 2]; return { t, px, rects: window.__rects }; }); }, ts);
    console.log(`${S.length} samples in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const absent = await pg.evaluate(DUR => (window.__expect || []).map(([s, t]) => { if (!(Number.isFinite(t) && t >= 0 && t <= DUR)) return { s, t: String(t), bad: true }; window.__draw(t); if (window.__rects.some(r => (r.kind === 'label' || r.kind === 'text') && r.s === String(s))) return null; return { s, t }; }).filter(Boolean), DUR);
    const missing = absent.map(({ s, t, bad }) => ({ msg: bad ? `expect: "${s}" has time ${t}, which is not inside the video (0 to ${DUR} s)` : S.some(x => x.rects.some(r => r.s === String(s) && r.kind !== 'caption')) ? `expect: "${s}" is not visible at ${t} s` : `expect: "${s}" never appears (wanted at ${t} s)` }));
    const silent = meta.events.filter(e => !fs.existsSync(path.join(REPO, 'assets/sfx', `${e.sfx}.wav`))).map(e => ({ msg: `sound "${e.sfx}" at ${e.t} s has no file in assets/sfx` }));
    const words = checkWords(await pg.evaluate(n => Array.from({ length: n }, (_, i) => window.__words(i / 30)), Math.round(DUR * 30))), warnings = words.filter(p => p.warn);
    const self = await pg.evaluate('window.__selfCheck');   // errors is read after both evaluates, which can add to it
    const problems = checkSamples(S, DUR).concat(missing, silent, [...new Set(errors)].map(e => ({ msg: 'page error: ' + e })), self.map(m => ({ msg: 'self-check: ' + m })), words.filter(p => !p.warn));
    const show = (p, tag) => console.log(p.a === undefined ? '        ' : `${p.a.toFixed(2)}-${p.b.toFixed(2)}s`.padEnd(14), tag + p.msg);
    for (const p of problems) show(p, ''); for (const p of warnings) show(p, 'WARNING: ');
    console.log(problems.length ? `CHECK FAILED: ${problems.length} problem(s)` : 'CHECK OK'); if (problems.length) process.exitCode = 1;
  }
} catch (e) { console.error('FAILED:', e.message); process.exitCode = 1; }
finally { over = true; await b.close(); srv.close(); console.log('page errors:', errors.length); }

// F[i]: { text: opacity } at i / 30 s. Each text stands alone, except texts that differ only in digits join as one (a counter) when one
// replaces the other on the very next frame and the two are never asked for in the same frame (opacity 0 counts as asked).
// Returns [{a, b, msg, warn}]; a warning does not fail check.
function checkWords(F) {
  // a minus directly before a digit is part of the number, unless a letter or digit precedes it (COVID-19, 3-5)
  const T = new Map(), out = [], on = (s, i) => T.get(s)[i] >= 0, key = s => s.replace(/(?:(?<![\p{L}\p{N}%°])[-−](?=\d))?[\d.,]+/gu, '#');
  F.forEach((f, i) => { for (const [s, a] of Object.entries(f)) if (s.trim()) (T.get(s) ?? T.set(s, new Float64Array(F.length).fill(-1)).get(s))[i] = a; });   // -1: not asked. 64-bit: 0.9 stays 0.9
  const up = new Map([...T.keys()].map(s => [s, s])), root = s => up.get(s) === s ? s : root(up.get(s)), apart = (x, y) => !T.get(x).some((a, i) => a >= 0 && on(y, i));
  for (let i = 0; i + 1 < F.length; i++) for (const x of T.keys()) if (on(x, i) && !on(x, i + 1))
    for (const y of T.keys()) if (y !== x && key(y) === key(x) && on(y, i + 1) && !on(y, i) && apart(x, y)) up.set(root(y), root(x));
  const G = new Map(); for (const s of T.keys()) (G.get(root(s)) ?? G.set(root(s), []).get(root(s))).push(s);
  for (const m of G.values()) { const o = F.map((_, i) => Math.max(...m.map(s => T.get(s)[i]))), top = Math.max(...o), runs = [];
    const name = i => m.reduce((p, s) => T.get(s)[i] > T.get(p)[i] ? s : p);   // the counter's text shown at frame i
    for (let i = 0; i < o.length; i++) if (o[i] >= .1) { const a = i; let full = 0; for (; i < o.length && o[i] >= .1; i++) if (o[i] >= .9) full++; runs.push({ a: a / 30, b: i / 30, full: full / 30, s: name(a), e: name(i - 1) }); }
    if (top < .5) { out.push({ a: runs[0]?.a, b: runs.at(-1)?.b, msg: `"${name(o.indexOf(top))}" is never readable (highest opacity ${top.toFixed(2)})` }); continue; }
    runs.forEach((r, i) => { const n = runs[i + 1];
      if (r.full < .8) out.push({ ...r, warn: true, msg: `"${r.s}" is fully visible for only ${r.full.toFixed(2)} s (want 0.8)` });
      if (n && n.a - r.b < 2) out.push({ a: r.b, b: n.a, warn: true, msg: `"${r.e}" disappears and is back ${(n.a - r.b).toFixed(2)} s later` }); }); }
  return out.sort((p, q) => (p.a ?? 0) - (q.a ?? 0));
}

// samples: [{t, px: 135x240 grey values, rects: [{kind, s, x, y, w, h}]}] (rects in 1080x1920 pixels). Returns [{a, b, msg}].
function checkSamples(S, DUR) {
  const W = 1080, H = 1920, ABOVE = 175 * 135, out = [], open = new Map();   // ABOVE: thumbnail pixels above y 1400 (the captions sit below)
  const hit = (msg, t) => { const key = msg.replace(/\d+/g, '#'), r = open.get(key); if (r && t - r.b < .3) r.b = t; else { const n = { a: t, b: t, msg }; open.set(key, n); out.push(n); } };
  const mean = (px, n = px.length) => { let s = 0; for (let i = 0; i < n; i++) s += px[i]; return s / n; };
  const diff = (p, q, n) => { let s = 0; for (let i = 0; i < n; i++) s += Math.abs(p[i] - q[i]); return s / n; };
  const name = r => r.kind === 'caption' ? 'the caption' : `${r.kind} "${r.s}"`, words = r => r.kind === 'text' || r.kind === 'label' || r.kind === 'caption';
  const run = (bad, msg) => { let a = null; S.forEach((s, i) => { if (bad(s)) { a ??= s.t; if (s.t - a >= 1 && (i + 1 === S.length || !bad(S[i + 1]))) out.push({ a, b: s.t, msg }); } else a = null; }); };
  for (const { t, rects } of S) {
    for (const r of rects) if (r.x < 40 || r.x + r.w > W - 40 || r.y < 150 || r.y + r.h > H - 300) hit(`${name(r)} outside the safe area (box ${r.x | 0},${r.y | 0} ${r.w | 0}x${r.h | 0})`, t);
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const p = rects[i], q = rects[j];
      if (!words(p) && !words(q) || p.kind === 'measure' && q.s === p.s || q.kind === 'measure' && p.s === q.s) continue;   // marks may cross each other; a measure bar sits under its own text
      if(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h) hit(`${name(p)} overlaps ${name(q)}`, t); }
  }
  run(s => mean(s.px) < 20, 'picture too dark (average brightness under 20 of 255 for 1 s or more)');
  run(s => mean(s.px) > 235, 'picture too bright (average brightness over 235 of 255 for 1 s or more)');
  let anchor = S[0];   // still test compares with the last frame that differed, so slow drift still counts as motion
  for (const s of S.slice(1)) { if (diff(anchor.px, s.px, ABOVE) >= .5) { anchor = s; continue; } if (s.t - anchor.t > .8) hit(`picture above the captions unchanged since ${anchor.t.toFixed(2)} s`, s.t); }
  for (const r of out) if (r.msg.includes('unchanged since')) r.a = +r.msg.match(/since ([\d.]+)/)[1];
  const loop = diff(S[0].px, S[S.length - 1].px, ABOVE); if (loop > 8) out.push({ a: 0, b: S[S.length - 1].t, msg: `first and last frame clearly different (mean difference ${loop.toFixed(1)} of 255), the video will not loop` });
  return out.sort((p, q) => p.a - q.a);
}
