import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';

export const DATA = path.resolve(process.env.MERRYDRAW_DATA || path.join(import.meta.dirname, '..', 'data'));
fs.mkdirSync(path.join(DATA, 'assets'), { recursive: true });
export const db = new DatabaseSync(path.join(DATA, 'merrydraw.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;
-- Event and draw data -------------------------------------------------------
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, name TEXT NOT NULL, date TEXT DEFAULT '', venue TEXT DEFAULT '', terms TEXT DEFAULT '{}', public_fields TEXT NOT NULL,
  ex_people TEXT DEFAULT '', ex_groups TEXT DEFAULT '', live INTEGER DEFAULT 0, active INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS participants(id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, ticket TEXT NOT NULL, full_name TEXT NOT NULL, first_name TEXT, last_name TEXT,
  staff_id TEXT, department TEXT, division TEXT, table_no TEXT, category TEXT, excluded INTEGER DEFAULT 0, custom TEXT DEFAULT '{}', UNIQUE(event_id,ticket));
CREATE TABLE IF NOT EXISTS prizes(id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, number INTEGER NOT NULL, name TEXT NOT NULL, description TEXT DEFAULT '', value TEXT DEFAULT '',
  category TEXT DEFAULT '', sponsor TEXT DEFAULT '', presenter TEXT DEFAULT '', image TEXT DEFAULT '', sponsor_logo TEXT DEFAULT '', mode TEXT DEFAULT 'all', ids TEXT DEFAULT '', weight INTEGER DEFAULT 1, qty INTEGER DEFAULT 1, grand INTEGER DEFAULT 0, UNIQUE(event_id,number));
CREATE TABLE IF NOT EXISTS draws(id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, prize_id INTEGER NOT NULL REFERENCES prizes(id), status TEXT NOT NULL, started_at INTEGER, stopped_at INTEGER, confirmed_at INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_draw ON draws(event_id) WHERE status IN ('rolling','review');
CREATE TABLE IF NOT EXISTS winners(id INTEGER PRIMARY KEY, draw_id INTEGER NOT NULL REFERENCES draws(id) ON DELETE CASCADE, event_id INTEGER NOT NULL, prize_id INTEGER NOT NULL, participant_id INTEGER NOT NULL REFERENCES participants(id),
  status TEXT NOT NULL, reason TEXT DEFAULT '', at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS one_win_each ON winners(event_id,participant_id) WHERE status<>'void';
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, event_id INTEGER, at TEXT NOT NULL, actor TEXT, action TEXT, detail TEXT, hash TEXT);
-- Presentation data (never read by the draw engine) --------------------------
CREATE TABLE IF NOT EXISTS stage(event_id INTEGER PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE, cue TEXT DEFAULT 'welcome', holding TEXT DEFAULT '', prize_id INTEGER, rev INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS designs(event_id INTEGER PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE, draft TEXT NOT NULL, draft_rev INTEGER DEFAULT 1, published INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS design_versions(event_id INTEGER REFERENCES events(id) ON DELETE CASCADE, n INTEGER, doc TEXT NOT NULL, note TEXT DEFAULT '', at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(event_id,n));
CREATE TABLE IF NOT EXISTS themes(id INTEGER PRIMARY KEY, name TEXT NOT NULL, doc TEXT NOT NULL, updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS theme_versions(theme_id INTEGER REFERENCES themes(id) ON DELETE CASCADE, n INTEGER, doc TEXT NOT NULL, at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(theme_id,n));
CREATE TABLE IF NOT EXISTS files(sha TEXT PRIMARY KEY, kind TEXT, mime TEXT, ext TEXT, size INTEGER, w INTEGER DEFAULT 0, h INTEGER DEFAULT 0, name TEXT);
CREATE TABLE IF NOT EXISTS media(event_id INTEGER REFERENCES events(id) ON DELETE CASCADE, sha TEXT REFERENCES files(sha), name TEXT, role TEXT DEFAULT '', poster TEXT DEFAULT '', at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(event_id,sha));
CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY, v TEXT);`);

const cache = new Map();
const st = sql => cache.get(sql) || cache.set(sql, db.prepare(sql)).get(sql);
export const get = (sql, ...a) => st(sql).get(...a);
export const all = (sql, ...a) => st(sql).all(...a);
export const run = (sql, ...a) => st(sql).run(...a);
let depth = 0;
export function tx(fn) {
  if (depth) return fn();
  db.exec('BEGIN IMMEDIATE'); depth++;
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth--; }
}
export class UserError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

/** Append-only log. Each row's hash covers the previous row, so later edits or deletions are detectable. */
export function audit(eventId, actor, action, detail = {}) {
  const at = new Date().toISOString(), d = JSON.stringify(detail), prev = get('SELECT hash FROM audit ORDER BY id DESC LIMIT 1')?.hash || '';
  run('INSERT INTO audit(event_id,at,actor,action,detail,hash) VALUES(?,?,?,?,?,?)', eventId, at, actor, action, d, createHash('sha256').update([prev, eventId, at, actor, action, d].join('\n')).digest('hex'));
}
export function verifyAudit() {
  let prev = '';
  for (const r of all('SELECT * FROM audit ORDER BY id')) {
    if (createHash('sha256').update([prev, r.event_id, r.at, r.actor, r.action, r.detail].join('\n')).digest('hex') !== r.hash) return { ok: false, at: r.id };
    prev = r.hash;
  }
  return { ok: true };
}
