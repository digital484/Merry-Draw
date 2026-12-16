// Minimal ZIP support for theme packages (stored entries only, written and read by MerryDraw).
import { crc32 } from 'node:zlib'; import { UserError } from './db.js';
export function zip(entries) {
  const out = [], dir = []; let at = 0;
  for (const [name, data] of entries) { const n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46), crc = crc32(data);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    out.push(h, n, data); dir.push(c, n); at += 30 + n.length + data.length; }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...out, d, e]);
}
export function unzip(b) {
  const bad = () => new UserError('This is not a valid MerryDraw theme package.'), files = new Map(); let p = 0;
  while (p + 30 <= b.length && b.readUInt32LE(p) === 0x04034b50) { const method = b.readUInt16LE(p + 8), size = b.readUInt32LE(p + 18), nl = b.readUInt16LE(p + 26), xl = b.readUInt16LE(p + 28), s = p + 30 + nl + xl;
    if (method !== 0 || s + size > b.length || files.size > 500) throw bad(); const data = b.subarray(s, s + size); if (crc32(data) !== b.readUInt32LE(p + 14)) throw new UserError('This theme package is damaged.'); files.set(b.toString('utf8', p + 30, p + 30 + nl), data); p = s + size; }
  if (!files.size) throw bad(); return files;
}
