// Upload validation and content-addressed storage. Files are identified by what they contain, never by their name.
import fs from 'node:fs'; import path from 'node:path'; import { createHash, randomUUID } from 'node:crypto'; import { DATA, get, run, UserError } from './db.js';

const MB = 1048576;
export const LIMITS = { image: 60 * MB, svg: 4 * MB, video: 800 * MB, audio: 60 * MB, font: 30 * MB };
export const fileOf = f => path.join(DATA, 'assets', f.sha + '.' + f.ext);
export const thumbOf = sha => path.join(DATA, 'assets', sha + '.thumb');

const ELS = new Set('svg g path rect circle ellipse line polyline polygon text tspan defs lineargradient radialgradient stop clippath mask pattern use symbol title desc filter fegaussianblur feoffset femerge femergenode feblend fecolormatrix feflood fecomposite femorphology fedropshadow marker image style'.split(' '));
/** Allow-list SVG sanitiser: unknown elements, event handlers, scripts, external references and entities never survive. */
export function sanitizeSvg(src) {
  src = src.replace(/^﻿/, '').replace(/<\?xml[^>]*\?>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  if (/<!ENTITY/i.test(src)) throw new UserError('This SVG defines entities, which are not allowed.');
  src = src.replace(/<!DOCTYPE[^>\[]*(\[[^\]]*\])?[^>]*>/gi, '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, t) => t.replace(/</g, '&lt;'));
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|<|[^<]+/g;
  let out = '', skip = 0, skipName = '', m, root = false, stack = [], style = false;
  const safeCss = s => { const d = s.replace(/\\[0-9a-f]{1,6}\s?/gi, '?').toLowerCase(); return !/@import|expression|javascript:|behavior|-moz-binding|\\|&/.test(d) && !/url\(\s*['"]?\s*(?!#)/.test(d); };
  while ((m = re.exec(src))) {
    if (m[0] === '<') throw new UserError('This SVG is malformed and could not be checked safely.');
    if (!m[2]) { if (!skip && stack.length) { if (style) { if (safeCss(m[0])) out += m[0]; } else out += m[0].replace(/&(?!(#\d+|#x[\da-f]+|amp|lt|gt|quot|apos);)/gi, '&amp;'); } continue; }
    const [, close, name, attrs, self] = m, low = name.toLowerCase();
    if (skip) { if (low === skipName) skip += close ? -1 : self ? 0 : 1; continue; }
    if (close) { if (stack.at(-1) !== name) { if (ELS.has(low)) throw new UserError('This SVG is malformed and could not be checked safely.'); continue; } stack.pop(); style = false; out += `</${name}>`; continue; }
    if (!ELS.has(low)) { if (!self) { skip = 1; skipName = low; } continue; }
    if (!root) { if (low !== 'svg') throw new UserError('This file is not an SVG image.'); root = true; } else if (!stack.length) throw new UserError('This SVG is malformed and could not be checked safely.');
    let a = '';
    for (const [, k, q] of attrs.matchAll(/([\w:.-]+)\s*=\s*("[^"]*"|'[^']*')/g)) {
      const v = q.slice(1, -1), kl = k.toLowerCase(), plain = v.replace(/&#x?[\da-f]+;?|&\w+;|[\s\u0000-\u001f]/gi, '').toLowerCase();
      if (kl.startsWith('on') || kl === 'base' || kl === 'xml:base') continue;
      if (kl === 'href' || kl === 'xlink:href') { if (!/^#[\w.:-]+$/.test(v) && !(low === 'image' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/.test(v))) continue; }
      else if (/javascript:|data:/.test(plain) || (/url\(|@import|expression/i.test(v) && !safeCss(v)) || (kl === 'style' && !safeCss(v))) continue;
      a += ` ${k}="${v.replace(/"/g, '&quot;')}"`;
    }
    if (low === 'svg' && stack.length === 0 && !/\sxmlns=/.test(a)) a += ' xmlns="http://www.w3.org/2000/svg"';
    out += `<${name}${a}${self ? '/' : ''}>`; if (!self) { stack.push(name); style = low === 'style'; }
  }
  if (!root || stack.length) throw new UserError('This SVG is incomplete or not an SVG image.');
  return out;
}

function imageSize(b) {
  const s = b.toString('latin1', 0, 16);
  if (s.startsWith('\x89PNG')) return { mime: 'image/png', ext: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) { let i = 2; while (i < b.length - 9) { if (b[i] !== 0xff) { i++; continue; } const c = b[i + 1];
    if (c >= 0xc0 && c <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(c)) return { mime: 'image/jpeg', ext: 'jpg', h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    if (c === 0xff) { i++; continue; } i += c >= 0xd0 && c <= 0xd9 ? 2 : 2 + b.readUInt16BE(i + 2); } throw new UserError('This JPEG is damaged.'); }
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') { const t = b.toString('latin1', 12, 16), r = { mime: 'image/webp', ext: 'webp' };
    if (t === 'VP8X') return { ...r, w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) }; if (t === 'VP8 ') return { ...r, w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (t === 'VP8L') { const n = b.readUInt32LE(21); return { ...r, w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; } }
  return null;
}
function mp4Codecs(fd, size) { // walks the box tree to the sample descriptions
  const found = new Set(), head = Buffer.alloc(16);
  const walk = (pos, end, depth) => { while (pos + 8 <= end) { fs.readSync(fd, head, 0, 16, pos); let len = head.readUInt32BE(0), hl = 8; const t = head.toString('latin1', 4, 8);
    if (len === 1) { len = Number(head.readBigUInt64BE(8)); hl = 16; } if (len === 0) len = end - pos; if (len < hl || pos + len > end) return;
    if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(t) && depth < 8) walk(pos + hl, pos + len, depth + 1);
    if (t === 'stsd') { const b = Buffer.alloc(Math.min(len - hl, 4096)); fs.readSync(fd, b, 0, b.length, pos + hl); if (b.length >= 16) found.add(b.toString('latin1', 12, 16)); }
    pos += len; } };
  walk(0, size, 0); return found;
}
const VIDEO_OK = ['avc1', 'avc3', 'av01', 'vp09', 'vp08'], BAD_NAMES = { hvc1: 'HEVC / H.265', hev1: 'HEVC / H.265', apch: 'ProRes', apcn: 'ProRes', apcs: 'ProRes', ap4h: 'ProRes', mp4v: 'MPEG-4 Part 2' };

/** Works out what a file really is and refuses anything the display could not play or that could be unsafe. */
export function inspect(file) {
  const size = fs.statSync(file).size, fd = fs.openSync(file, 'r');
  try {
    if (!size) throw new UserError('The file is empty.');
    const b = Buffer.alloc(Math.min(size, MB)); fs.readSync(fd, b, 0, b.length, 0); const s = b.toString('latin1', 0, 64);
    const limit = (k, r) => { if (size > LIMITS[k]) throw new UserError(`This file is ${(size / MB).toFixed(0)} MB. The limit for ${k} files is ${LIMITS[k] / MB} MB.`, 413); return { kind: k === 'svg' ? 'image' : k, size, w: 0, h: 0, ...r }; };
    const img = imageSize(b); if (img) { if (!img.w || !img.h || img.w > 16384 || img.h > 16384 || img.w * img.h > 140e6) throw new UserError(`Image dimensions ${img.w} × ${img.h} are outside the supported range (up to 16384 px a side, 140 megapixels).`); return limit('image', img); }
    if (s.slice(4, 8) === 'ftyp') { const c = mp4Codecs(fd, size), v = [...c].find(x => VIDEO_OK.includes(x)), bad = [...c].find(x => BAD_NAMES[x]);
      if (bad) throw new UserError(`This video uses ${BAD_NAMES[bad]}, which many browsers cannot play. Export it as H.264 MP4 or WebM.`);
      if (v) return limit('video', { mime: 'video/mp4', ext: 'mp4' }); if (c.has('mp4a')) return limit('audio', { mime: 'audio/mp4', ext: 'm4a' }); throw new UserError('No playable H.264, VP9 or AV1 video was found in this file.'); }
    if (b.readUInt32BE(0) === 0x1a45dfa3) { const t = b.toString('latin1'); if (!t.includes('webm')) throw new UserError('MKV files are not supported. Export as WebM or H.264 MP4.'); if (/V_VP[89]|V_AV1/.test(t)) return limit('video', { mime: 'video/webm', ext: 'webm' }); if (/A_(OPUS|VORBIS)/.test(t)) return limit('audio', { mime: 'audio/webm', ext: 'weba' }); throw new UserError('This WebM uses an unsupported codec.'); }
    if (s.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return limit('audio', { mime: 'audio/mpeg', ext: 'mp3' });
    if (s.startsWith('RIFF') && s.slice(8, 12) === 'WAVE') return limit('audio', { mime: 'audio/wav', ext: 'wav' }); if (s.startsWith('OggS')) return limit('audio', { mime: 'audio/ogg', ext: 'ogg' });
    const f = { wOF2: ['font/woff2', 'woff2'], wOFF: ['font/woff', 'woff'], OTTO: ['font/otf', 'otf'], '\x00\x01\x00\x00': ['font/ttf', 'ttf'], true: ['font/ttf', 'ttf'] }[s.slice(0, 4)]; if (f) return limit('font', { mime: f[0], ext: f[1] });
    if (/<svg[\s>]/i.test(b.toString('utf8'))) { const r = limit('svg', { mime: 'image/svg+xml', ext: 'svg' }), clean = sanitizeSvg(fs.readFileSync(file, 'utf8')); fs.writeFileSync(file, clean); r.size = Buffer.byteLength(clean);
      const tag = clean.match(/<svg[^>]*>/i)[0], vb = tag.match(/viewBox="([^"]+)"/i)?.[1].trim().split(/[\s,]+/).map(Number); r.w = Math.round(parseFloat(tag.match(/\swidth="([\d.]+)(px)?"/i)?.[1]) || vb?.[2] || 0); r.h = Math.round(parseFloat(tag.match(/\sheight="([\d.]+)(px)?"/i)?.[1]) || vb?.[3] || 0); return r; }
    throw new UserError('Unsupported file. Use JPG, PNG, WebP, SVG, MP4, WebM, MP3, WAV, OGG, TTF, OTF or WOFF.');
  } finally { fs.closeSync(fd); }
}
export const tempFile = () => path.join(DATA, 'assets', 'upload-' + randomUUID());
export async function hashFile(f) { const h = createHash('sha256'); for await (const c of fs.createReadStream(f)) h.update(c); return h.digest('hex'); }
/** Moves a checked temp file into the store. Identical content is stored once. */
export async function store(tmp, name) {
  try { const i = inspect(tmp), sha = await hashFile(tmp), f = { ...i, sha, name: String(name || 'file').replace(/[\u0000-\u001f/\\<>]/g, '').slice(0, 150) };
    if (fs.existsSync(fileOf(f))) fs.rmSync(tmp); else fs.renameSync(tmp, fileOf(f));
    run('INSERT INTO files(sha,kind,mime,ext,size,w,h,name) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(sha) DO NOTHING', sha, f.kind, f.mime, f.ext, f.size, f.w, f.h, f.name);
    return get('SELECT * FROM files WHERE sha=?', sha);
  } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}
