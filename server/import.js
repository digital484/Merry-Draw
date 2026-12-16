import XLSX from 'xlsx'; import { UserError } from './db.js'; import { slug } from '../public/shared/schema.js';
const KNOWN = { name: 'full', fullname: 'full', participantname: 'full', firstname: 'first', givenname: 'first', lastname: 'last', surname: 'last', familyname: 'last', staffid: 'id', employeeid: 'id', id: 'id', ticketnumber: 'ticket', ticket: 'ticket', ticketno: 'ticket',
  department: 'dept', dept: 'dept', division: 'div', tablenumber: 'table', table: 'table', tableno: 'table', category: 'cat', employmenttype: 'cat', excluded: 'ex' };
export function parsePeople(buf) {
  let rows; try { const text = !(buf[0] === 0x50 && buf[1] === 0x4b) && buf.readUInt32BE(0) !== 0xd0cf11e0; const wb = text ? XLSX.read(buf.toString('utf8').replace(/^﻿/, ''), { type: 'string', raw: true }) : XLSX.read(buf, { type: 'buffer' }); rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false }); } catch { throw new UserError('This spreadsheet could not be read. Save it as .xlsx or .csv and try again.'); }
  if (!rows.length) throw new UserError('No participants found. The first row must contain column headings.'); if (rows.length > 9999) throw new UserError('Maximum 9,999 participants for four-digit tickets.');
  const used = new Set(), ids = new Set();
  const out = rows.map((raw, i) => { const r = {}, custom = {};
    for (const [k, v0] of Object.entries(raw)) { const v = String(v0 ?? '').trim(), key = KNOWN[k.toLowerCase().replace(/[^a-z0-9]/g, '')]; if (key) r[key] ||= v; else if (slug(k) && !k.startsWith('__EMPTY')) custom[slug(k)] = v.slice(0, 200); }
    const full = r.full || [r.first, r.last].filter(Boolean).join(' '); if (!full) throw new UserError(`Missing name in row ${i + 2}.`);
    const parts = full.split(/\s+/); let t = r.ticket || '';
    if (r.id) { if (ids.has(r.id.toLowerCase())) throw new UserError(`Duplicate Staff ID: ${r.id}`); ids.add(r.id.toLowerCase()); }
    if (t) { if (!/^\d{1,4}$/.test(t) || !Number(t)) throw new UserError(`Invalid ticket "${t}" in row ${i + 2}. Tickets must be 0001 to 9999.`); t = t.padStart(4, '0'); if (used.has(t)) throw new UserError(`Duplicate ticket: ${t}`); used.add(t); }
    return { ticket: t, full, first: r.first || parts[0], last: r.last || parts.slice(1).join(' '), id: r.id || '', dept: r.dept || '', div: r.div || '', table: r.table || '', cat: r.cat || '', ex: /^(yes|true|1|y)$/i.test(r.ex || '') ? 1 : 0, custom }; });
  let n = 1; for (const p of out) if (!p.ticket) { while (used.has(String(n).padStart(4, '0'))) n++; p.ticket = String(n++).padStart(4, '0'); used.add(p.ticket); }
  return out;
}
