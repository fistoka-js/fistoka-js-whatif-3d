// Measures what props really draw: triangles and on-screen size, per time. Prints only; writes no file.
// Usage: node tools/measure.mjs <slug> [--t 1.5,20]     (default: the middle of every shot)
// Sizes are in FINAL VIDEO pixels: the page is opened at 1080x1920 (browser.mjs openShow default) and
// __boxes rectangles are in page pixels (stage.js project(), from renderer.getSize), so no scaling is needed.
// Exit codes: 0 done, 1 the show or the page failed, 2 bad command.

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { findShowDir, loadShow } from './lib/showfiles.mjs';
import { openSession } from './lib/browser.mjs';

const USAGE = 'node tools/measure.mjs <slug> [--t 1.5,20]';
const W = 1080, H = 1920, BUDGET = 15000; // BUDGET: docs/PROP-BRIEF.md line 11

// One printed line for a prop. box is the __boxes row (or undefined if the prop has none).
export function formatRow(row, box) {
  const size = box ? `${Math.round(box.w)} x ${Math.round(box.h)} px, height ${(100 * box.h / H).toFixed(1)}% of the frame` : 'size unknown';
  const over = row.triangles > BUDGET ? `  OVER BUDGET (limit ${BUDGET})` : '';
  // 0 means no solid-surface triangles: the prop is drawn as points, sprites or lines (or its meshes are hidden).
  const note = row.triangles === 0 ? ' (drawn as points, sprites or lines, which this count does not include)' : '';
  return `  ${row.id} (${row.type}): ${row.triangles} triangles${note}, ${size}${over}`;
}

// Pure: one line per prop that has an on-screen box (the "visible" test), in __tris order; its triangles may be 0.
export function propLines(triRows, boxes) {
  return triRows.flatMap(r => {
    const box = boxes.find(b => b.kind === 'prop' && b.id === r.id);
    return box ? [formatRow(r, box)] : [];
  });
}

// Pure (no browser): returns { slug, ts } or throws an Error whose message is the usage text.
export function parseArgs(argv) {
  let slug = null, ts = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--t') {
      // Number('') is 0, so empty and blank items must be rejected before converting.
      const items = (argv[++i] ?? '').split(',').map(s => s.trim());
      ts = items.map(s => (s === '' ? NaN : Number(s)));
    } else if (!argv[i].startsWith('--') && !slug) slug = argv[i];
    else throw new Error(`unexpected "${argv[i]}"\n  ${USAGE}`);
  }
  if (!slug || (ts && ts.some(t => !Number.isFinite(t) || t < 0))) throw new Error(`give a slug and, optionally, --t seconds like 1.5,20\n  ${USAGE}`);
  return { slug, ts };
}

async function main(argv) {
  let slug, ts;
  try { ({ slug, ts } = parseArgs(argv)); } catch (e) { console.error('USAGE: ' + e.message); return 2; }
  let dir;
  try { dir = findShowDir(slug); } catch (e) { console.error('USAGE: ' + e.message); return 2; }
  const { show, errors } = loadShow(dir);
  if (errors.length) { console.error(`MEASURE ERROR: the show has ${errors.length} error(s); run node tools/validate.mjs shows/${path.basename(dir)}`); return 1; }
  const times = (ts || show.shots.map(s => (s.start + s.end) / 2)).map(t => Math.min(t, show.duration - 0.05));

  console.log(`Sizes are in final video pixels (${W}x${H}).`);
  const session = await openSession();
  try {
    const page = await session.openShow(path.basename(dir), { width: W, height: H });
    for (const t of times) {
      const shot = show.shots.find(s => t >= s.start && t < s.end) || show.shots[show.shots.length - 1];
      const boxes = await page.evaluate(tt => window.__boxes(tt), t);
      const { rows, total } = await page.evaluate(tt => window.__tris(tt), t);
      console.log(`shot ${shot.id} at ${t.toFixed(2)} s`);
      for (const line of propLines(rows, boxes)) console.log(line);
      console.log(`  frame total: ${total} triangles (all props plus environment, ground, sky, shadows)`);
    }
  } finally {
    await session.close();
  }
  return 0;
}

// Run only when started from the command line, so a test can import formatRow.
if (process.argv[1] && import.meta.url ===pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => { console.error('MEASURE ERROR: ' + (e && e.message || e)); process.exitCode = 1; });
}
