import fs from 'node:fs'; import { get, all } from './db.js'; import { fileOf, hashFile } from './assets.js'; import { publishedDesign, bindable } from './display.js';
import { themeAssets, themeWinnerFields, SCENES } from '../public/shared/schema.js';
/** Checks every file the published design needs, by re-hashing it on disk, plus the data needed to draw. */
export async function readiness(e, screens = []) {
  const out = [], add = (level, text) => out.push({ level, text }), d = publishedDesign(e.id);
  if (!d) add('error', 'No design has been published yet.');
  else {
    const prizes = all('SELECT number,image,sponsor_logo FROM prizes WHERE event_id=?', e.id), need = themeAssets(d.theme); prizes.forEach(p => { if (p.image) need.push({ sha: p.image, uses: [`Prize ${p.number} image`] }); if (p.sponsor_logo) need.push({ sha: p.sponsor_logo, uses: [`Prize ${p.number} sponsor logo`] }); });
    let bad = 0; const seen = new Set();
    for (const n of need) { if (seen.has(n.sha)) continue; seen.add(n.sha); const f = get('SELECT * FROM files WHERE sha=?', n.sha);
      const ok = f && fs.existsSync(fileOf(f)) && await hashFile(fileOf(f)) === n.sha; if (!ok) { bad++; add('error', `Missing or damaged file used by: ${n.uses.slice(0, 3).join(', ')}.`); } }
    if (!bad) add('ok', seen.size ? `All ${seen.size} media files are stored locally and intact.` : 'The design uses only built-in artwork, so there are no files to check.');
    const vids = [['Master', d.theme.master.background], ...SCENES.map(s => [s.name, d.theme.scenes[s.id].background]), ...d.theme.variants.flatMap(v => [[v.name, v.background], ...Object.entries(v.scenes).map(([k, s]) => [`${v.name} ${k}`, s.background])])].filter(([, b]) => b?.type === 'video');
    const nofall = vids.filter(([, b]) => !b.fallback); if (nofall.length) add('warn', `No fallback image for the video on: ${nofall.map(x => x[0]).join(', ')}. The background colour shows if the video fails.`); else if (vids.length) add('ok', 'Every video has a fallback image.');
    const okf = bindable(e), un = [...themeWinnerFields(d.theme)].filter(f => !okf.includes(f)); if (un.length) add('warn', `These fields are in the design but not approved, so they show blank: ${un.join(', ')}.`); else add('ok', 'The design only shows approved participant fields.');
  }
  const p = get('SELECT COUNT(*) n FROM participants WHERE event_id=?', e.id).n, z = get('SELECT COUNT(*) n, COALESCE(SUM(qty),0) q FROM prizes WHERE event_id=?', e.id);
  p ? add('ok', `${p} participants imported.`) : add('error', 'No participants imported.'); z.n ? add('ok', `${z.n} prizes set up.`) : add('error', 'No prizes set up.');
  if (p && z.q > p) add('warn', `There are ${z.q} prizes to win but only ${p} participants. Each person can win once.`);
  screens.length ? screens.forEach(s => add(s.missing ? 'warn' : 'ok', `Display connected (${s.w} × ${s.h}) ${s.missing ? `but could not load ${s.missing} file(s)` : 'with all media preloaded'}.`)) : add('warn', 'No audience display is connected yet.');
  return { ready: !out.some(x => x.level === 'error'), checks: out };
}
