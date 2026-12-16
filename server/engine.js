// The authoritative draw engine. It owns eligibility, random selection and winner records.
// It deliberately imports nothing from the theme, studio or display code.
import { randomInt } from 'node:crypto';
import { get, all, run, tx, audit, UserError } from './db.js';

const tokens = v => String(v || '').split(/[\n,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
const matches = (p, set) => [p.ticket, p.staff_id, p.full_name].some(x => x && set.has(String(x).toLowerCase()));

export const openDraw = ev => get("SELECT * FROM draws WHERE event_id=? AND status IN ('rolling','review')", ev);
export const winnersOf = draw => all("SELECT w.*, p.ticket,p.full_name,p.first_name,p.last_name,p.staff_id,p.department,p.division,p.table_no,p.custom FROM winners w JOIN participants p ON p.id=w.participant_id WHERE w.draw_id=? AND w.status<>'void' ORDER BY w.id", draw);
export const confirmedDraw = prize => get("SELECT * FROM draws WHERE prize_id=? AND status='confirmed'", prize);
export const nextPrize = ev => get("SELECT * FROM prizes p WHERE event_id=? AND NOT EXISTS(SELECT 1 FROM draws d WHERE d.prize_id=p.id AND d.status='confirmed') ORDER BY number DESC LIMIT 1", ev);
export const isExcluded = (event, p) => !!p.excluded || matches(p, new Set(tokens(event.ex_people))) || [p.department, p.category].some(x => x && tokens(event.ex_groups).includes(x.toLowerCase()));

/** Everyone who may win this prize right now. Global exclusions always beat prize-specific lists. */
export function eligible(event, prize) {
  const people = new Set(tokens(event.ex_people)), groups = new Set(tokens(event.ex_groups)), only = new Set(tokens(prize.ids));
  const out = new Set(all("SELECT participant_id id FROM winners WHERE event_id=? AND (status<>'void' OR prize_id=?)", event.id, prize.id).map(r => r.id));
  return all('SELECT * FROM participants WHERE event_id=? ORDER BY id', event.id).filter(p => !p.excluded && !out.has(p.id) && !matches(p, people)
    && ![p.department, p.category].some(x => x && groups.has(x.toLowerCase())) && (prize.mode !== 'only' || matches(p, only)));
}
/** Cryptographically secure, unbiased pick. Weights apply only when the prize is explicitly set to "weighted". */
export function pick(pool, prize) {
  const list = new Set(tokens(prize.ids)), w = pool.map(p => prize.mode === 'weighted' && matches(p, list) ? prize.weight : 1);
  let r = randomInt(w.reduce((a, b) => a + b, 0));
  return pool.find((_, i) => (r -= w[i]) < 0);
}
const need = ev => { const e = get('SELECT * FROM events WHERE id=?', ev); if (!e) throw new UserError('Event not found', 404); return e; };

export function start(ev, prizeId, actor) {
  return tx(() => {
    const e = need(ev), prize = get('SELECT * FROM prizes WHERE id=? AND event_id=?', prizeId, ev);
    if (!e.live) throw new UserError('Turn on live mode first. The readiness check runs when you do.');
    if (!prize) throw new UserError('Choose a prize first.');
    if (openDraw(ev)) throw new UserError('A draw is already in progress.', 409);
    if (confirmedDraw(prize.id)) throw new UserError('This prize has already been awarded.', 409);
    const n = eligible(e, prize).length; if (!n) throw new UserError('No eligible participants for this prize.');
    const id = Number(run("INSERT INTO draws(event_id,prize_id,status,started_at) VALUES(?,?,'rolling',?)", ev, prize.id, Date.now()).lastInsertRowid);
    audit(ev, actor, 'draw.start', { draw: id, prize: prize.number, eligible: n, mode: prize.mode, weight: prize.mode === 'weighted' ? prize.weight : undefined });
    return id;
  });
}
function select(e, prize, draw, count, actor) {
  const pool = eligible(e, prize), won = [];
  while (won.length < count && pool.length) { const p = pick(pool, prize); pool.splice(pool.indexOf(p), 1); won.push(p);
    run("INSERT INTO winners(draw_id,event_id,prize_id,participant_id,status,at) VALUES(?,?,?,?,'provisional',?)", draw, e.id, prize.id, p.id, Date.now()); }
  audit(e.id, actor, 'draw.select', { draw, prize: prize.number, pool: pool.length + won.length, tickets: won.map(p => p.ticket) });
  return won.length;
}
/** The winner is chosen and committed to disk here, before any screen hears about it. */
export function stop(ev, actor) {
  return tx(() => {
    const e = need(ev), d = openDraw(ev); if (d?.status !== 'rolling') throw new UserError('Nothing is rolling.', 409);
    const prize = get('SELECT * FROM prizes WHERE id=?', d.prize_id);
    if (!select(e, prize, d.id, prize.qty, actor)) { run("UPDATE draws SET status='void' WHERE id=?", d.id); throw new UserError('No eligible participants remain.'); }
    run("UPDATE draws SET status='review', stopped_at=? WHERE id=?", Date.now(), d.id); return d.id;
  });
}
export function confirm(ev, actor) {
  return tx(() => {
    const d = openDraw(ev); if (d?.status !== 'review') throw new UserError('There is no winner to confirm.', 409);
    run("UPDATE winners SET status='confirmed' WHERE draw_id=? AND status='provisional'", d.id); run("UPDATE draws SET status='confirmed', confirmed_at=? WHERE id=?", Date.now(), d.id);
    audit(ev, actor, 'draw.confirm', { draw: d.id, tickets: winnersOf(d.id).map(w => w.ticket) }); return d.id;
  });
}
/** Voids one provisional winner. Single draws return to ready; multi-winner draws select a replacement at once. */
export function voidWinner(ev, winnerId, reason, actor) {
  reason = String(reason || '').trim().slice(0, 300); if (!reason) throw new UserError('A reason is required to void a winner.');
  return tx(() => {
    const e = need(ev), d = openDraw(ev); if (d?.status !== 'review') throw new UserError('There is no provisional winner to void.', 409);
    const prize = get('SELECT * FROM prizes WHERE id=?', d.prize_id), w = winnersOf(d.id).find(x => x.id === winnerId); if (!w) throw new UserError('Winner not found.', 404);
    run("UPDATE winners SET status='void', reason=? WHERE id=?", reason, winnerId); audit(ev, actor, 'draw.void', { draw: d.id, ticket: w.ticket, reason });
    if (prize.qty > 1) select(e, prize, d.id, 1, actor);
    if (!winnersOf(d.id).length) run("UPDATE draws SET status='void' WHERE id=?", d.id);
  });
}
