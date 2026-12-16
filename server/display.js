// Read-only bridge from draw results to the screens. Builds the smallest payload a screen needs, after field approval.
import { randomInt, createHash } from 'node:crypto';
import { get, all, run } from './db.js'; import * as engine from './engine.js';
import { WINNER_FIELDS, TERMS, publicTheme, themeWinnerFields } from '../public/shared/schema.js';

const COLS = { ticketNumber: 'ticket', fullName: 'full_name', firstName: 'first_name', lastName: 'last_name', department: 'department', division: 'division', staffId: 'staff_id', tableNumber: 'table_no' };
let last = 0; export const tick = () => (last = Math.max(last + 1, Date.now()));
const pools = new Map(), designs = new Map();

export const eventRow = id => id ? get('SELECT * FROM events WHERE id=?', id) : get('SELECT * FROM events WHERE active=1');
export const approvedFields = e => JSON.parse(e.public_fields).filter(f => WINNER_FIELDS[f] || /^custom\.\w{1,40}$/.test(f));
/** approved list plus the generic {{winner.customField}} alias, which maps to the first approved custom column */
export const bindable = e => { const a = approvedFields(e); return a.some(f => f.startsWith('custom.')) ? [...a, 'customField'] : a; };
export function pickFields(p, approved, used) {
  const o = {}, custom = JSON.parse(p.custom || '{}');
  for (const f of used) { if (f === 'customField') { const c = approved.find(x => x.startsWith('custom.')); if (c) o[f] = custom[c.slice(7)] || ''; }
    else if (approved.includes(f)) o[f] = f.startsWith('custom.') ? custom[f.slice(7)] || '' : p[COLS[f]] || ''; }
  return o;
}
export function publishedDesign(ev) {
  const d = get('SELECT published FROM designs WHERE event_id=?', ev); if (!d?.published) return null; const key = `${ev}:${d.published}`;
  if (designs.get(ev)?.key !== key) designs.set(ev, { key, n: d.published, theme: JSON.parse(get('SELECT doc FROM design_versions WHERE event_id=? AND n=?', ev, d.published).doc) });
  return designs.get(ev);
}
export const publicDesign = e => { const d = publishedDesign(e.id); return d && { event: e.id, n: d.n, theme: publicTheme(d.theme, bindable(e)), prizeAssets: prizeAssets(e.id) }; };
const prizeAssets = ev => [...new Set(all('SELECT image,sponsor_logo FROM prizes WHERE event_id=?', ev).flatMap(p => [p.image, p.sponsor_logo]).filter(Boolean))];
export const prizeView = p => p && { id: p.id, number: p.number, name: p.name, description: p.description, value: p.value, category: p.category, sponsor: p.sponsor, presenter: p.presenter, quantity: p.qty, grand: !!p.grand, image: p.image, sponsorLogo: p.sponsor_logo };
export function context(e, prize) {
  const c = { 'event.name': e.name, 'event.venue': e.venue, 'event.date': e.date && !isNaN(new Date(e.date)) ? new Date(e.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : e.date };
  const t = JSON.parse(e.terms || '{}'); for (const k in TERMS) c['term.' + k] = t[k] ?? TERMS[k];
  if (prize) { for (const k of ['number', 'name', 'description', 'value', 'sponsor', 'presenter', 'category', 'quantity']) c['prize.' + k] = String(prize[k] ?? ''); } return c;
}
export const stageRow = ev => { run("INSERT OR IGNORE INTO stage(event_id,prize_id) VALUES(?,(SELECT id FROM prizes WHERE event_id=? ORDER BY number DESC LIMIT 1))", ev, ev); return get('SELECT * FROM stage WHERE event_id=?', ev); };

/** Which draw and scene should be showing. A holding screen only changes the picture, never the draw. */
export function current(e) {
  const s = stageRow(e.id), open = engine.openDraw(e.id), prizeId = open?.prize_id ?? s.prize_id, row = prizeId && get('SELECT * FROM prizes WHERE id=?', prizeId);
  const done = !open && s.cue === 'result' && row ? engine.confirmedDraw(row.id) : null, draw = open || done;
  const result = row && (row.qty > 1 ? 'multi' : row.grand ? 'grand' : null);
  const scene = s.holding || (open?.status === 'rolling' ? 'rolling' : open ? result || 'reveal' : done ? result || 'congrats' : s.cue === 'result' ? 'ready' : s.cue);
  return { s, draw, row, scene, status: open?.status || (done ? 'confirmed' : 'idle') };
}
export function displayState(e) {
  const { s, draw, row, scene, status } = current(e), d = publishedDesign(e.id), prize = prizeView(row);
  const out = { rev: tick(), eventId: e.id, title: e.name, design: d ? `${e.id}.${d.n}.${createHash('sha256').update(approvedFields(e).join() + prizeAssets(e.id).join()).digest('hex').slice(0, 10)}` : '', scene, holding: !!s.holding, status: s.holding ? 'idle' : status, prize, ctx: context(e, prize), winners: [], pool: [] };
  if (!d || !draw || s.holding) return out;
  const ok = approvedFields(e); out.drawId = draw.id;
  if (status === 'rolling') { const used = themeWinnerFields(d.theme, ['rolling']);
    if (!pools.has(draw.id)) { pools.clear(); const p = engine.eligible(e, row), take = []; while (take.length < 60 && p.length) take.push(...p.splice(randomInt(p.length), 1)); pools.set(draw.id, take); }
    out.pool = pools.get(draw.id).map(p => pickFields(p, ok, used)); }
  else { const used = themeWinnerFields(d.theme, ['rolling', scene]); out.winners = engine.winnersOf(draw.id).map(p => pickFields(p, ok, used)); out.stoppedAgo = Date.now() - draw.stopped_at; }
  return out;
}
/** Presenter and admin view: operational detail, behind a passcode. */
export function controlState(e) {
  const { s, draw, row, scene, status } = current(e), next = all("SELECT p.*, EXISTS(SELECT 1 FROM draws d WHERE d.prize_id=p.id AND d.status='confirmed') done FROM prizes p WHERE event_id=? ORDER BY number DESC", e.id);
  return { rev: tick(), event: { id: e.id, name: e.name, live: !!e.live, active: !!e.active }, scene, cue: s.cue, holding: s.holding, status, prize: prizeView(row), eligible: row && status === 'idle' ? engine.eligible(e, row).length : undefined,
    winners: draw && status !== 'rolling' ? engine.winnersOf(draw.id).map(w => ({ id: w.id, ticket: w.ticket, name: w.full_name, department: w.department })) : [], prizes: next.map(p => ({ id: p.id, number: p.number, name: p.name, qty: p.qty, grand: !!p.grand, done: !!p.done })) };
}
