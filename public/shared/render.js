// Turns a resolved scene into DOM. Used unchanged by the audience display, the studio canvas and every preview.
import { FALLBACK, fillText, fieldsIn, isWinnerField } from './schema.js'; import { art } from './art.js'; import { ambient } from './fx.js';

// ---------- files: preloaded into memory so a dropped connection cannot blank the screen ----------
const blobs = new Map(), kinds = new Map(), fontsReady = new Map();
export const assetUrl = sha => blobs.get(sha) || '/media/' + sha;
export async function preload(shas, onMissing = () => {}) {
  let miss = 0; const q = [...shas]; await Promise.all(Array.from({ length: 4 }, async () => { let s; while ((s = q.pop())) { if (blobs.has(s)) continue; try { const r = await fetch('/media/' + s); if (!r.ok) throw 0; const type = r.headers.get('content-type'); kinds.set(s, type); if (Number(r.headers.get('content-length')) > 4e8) { r.body?.cancel(); continue; }
    const b = await r.blob(), u = URL.createObjectURL(b); blobs.set(s, u); if (type.startsWith('image/')) { const i = new Image(); i.src = u; await i.decode().catch(() => {}); } if (type.startsWith('font/')) await loadFont(s); } catch { miss++; onMissing(s); } } })); return miss;
}
export function release(keep) { for (const [s, u] of blobs) if (!keep.has(s)) { URL.revokeObjectURL(u); blobs.delete(s); } }
function loadFont(sha) { if (!fontsReady.has(sha)) { const f = new FontFace('a' + sha.slice(0, 16), `url(${assetUrl(sha)})`); fontsReady.set(sha, f.load().then(() => document.fonts.add(f)).catch(() => fontsReady.delete(sha))); } return fontsReady.get(sha); }
export const colorOf = (c, env) => c?.startsWith('token:') ? env.colors[c.slice(6)] : c;
export function familyOf(f, env) { if (f.startsWith('token:')) f = env.fonts[f.slice(6)]; if (f.startsWith('asset:')) { loadFont(f.slice(6)); return `a${f.slice(6, 22)},${FALLBACK}`; } return `'${f}',${FALLBACK}`; }
export async function readyFonts(scene, extra = '') { const env = scene, jobs = []; for (const e of scene.elements) for (const s of [e.style, e.style2]) if (s) { const raw = s.font.startsWith('token:') ? env.fonts[s.font.slice(6)] : s.font; if (raw.startsWith('asset:')) jobs.push(loadFont(raw.slice(6))); jobs.push(document.fonts.load(`${s.italic ? 'italic ' : ''}${s.weight} 40px ${familyOf(s.font, env)}`, 'Ag09' + (e.text || '') + extra)); } await Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 4000))]); }

const arts = new Map();
export function artUrl(id, w, h, colors) { const s = Math.min(1, 3840 / Math.max(w, h)), k = [id, w, h, colors.primary, colors.secondary, colors.surface].join(); if (!arts.has(k)) { if (arts.size > 60) { const [a, u] = arts.entries().next().value; URL.revokeObjectURL(u); arts.delete(a); } arts.set(k, URL.createObjectURL(new Blob([art(id, Math.round(w * s), Math.round(h * s), colors)], { type: 'image/svg+xml' }))); } return arts.get(k); }

// ---------- background ----------
const div = (css = '', cls = '') => { const d = document.createElement('div'); d.style.cssText = css; if (cls) d.className = cls; return d; };
function picture(src, b, video) {
  const n = document.createElement(video ? 'video' : 'img'), fit = { fill: 'cover', fit: 'contain', stretch: 'fill', centre: 'none', crop: 'none' }[b.fit] || 'cover', pos = b.fit === 'centre' ? '50% 50%' : `${b.x}% ${b.y}%`;
  n.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:${fit};object-position:${pos};transform:scale(${b.scale / 100});transform-origin:${pos}`; n.src = src; if (!video) { n.alt = ''; n.draggable = false; } return n;
}
export function backgroundNode(b, env) {
  const { w, h } = env.canvas, o = div('position:absolute;inset:0;overflow:hidden'), solid = colorOf(b.type === 'gradient' ? b.g1 : b.color, env); o.style.background = b.type === 'art' ? env.colors.surface : solid;
  const pad = b.blur * 2, m = div(`position:absolute;inset:${-pad}px;opacity:${b.opacity / 100};filter:${[b.brightness !== 100 && `brightness(${b.brightness}%)`, b.contrast !== 100 && `contrast(${b.contrast}%)`, b.blur && `blur(${b.blur}px)`].filter(Boolean).join(' ') || 'none'}`); o.append(m);
  const still = sha => { if (b.fit === 'tile') { m.style.backgroundImage = `url(${assetUrl(sha)})`; m.style.backgroundPosition = `${b.x}% ${b.y}%`; const i = new Image(); i.onload = () => { m.style.backgroundSize = i.naturalWidth * b.scale / 100 + 'px'; }; i.src = assetUrl(sha); } else { const i = picture(assetUrl(sha), b); i.onerror = () => i.remove(); m.append(i); } };
  if (b.type === 'gradient') { const c = [b.g1, b.g2, b.g3].filter(Boolean).map(x => colorOf(x, env)).join(','); m.style.background = b.radial ? `radial-gradient(ellipse at ${b.x}% ${b.y}%,${c})` : `linear-gradient(${b.angle}deg,${c})`; }
  if (b.type === 'art') m.append(picture(artUrl(b.art, w, h, env.colors), b));
  if (b.type === 'image' && b.asset) still(b.asset);
  if (b.type === 'video') { if (b.fallback) still(b.fallback); if (b.asset && !env.still) m.append(videoNode(b, o)); }
  if (b.overlayOpacity) o.append(div(`position:absolute;inset:0;background:${colorOf(b.overlay, env)};opacity:${b.overlayOpacity / 100}`)); return o;
}
/** Keeps a background video playing. After repeated failures it is removed and the fallback image underneath shows. */
function videoNode(b, owner) {
  const v = picture(assetUrl(b.asset), b, true); Object.assign(v, { muted: b.muted, defaultMuted: b.muted, loop: b.loop, autoplay: true, playsInline: true, playbackRate: b.rate, preload: 'auto' }); v.style.opacity = 0; v.style.transition = 'opacity .4s'; let fails = 0, last = -1, dead = false;
  const play = () => v.play().catch(() => { if (!v.muted) { v.muted = true; v.play().catch(() => {}); } }), retry = () => { if (dead) return; if (++fails > 4) { dead = true; clearInterval(t); v.remove(); return; } v.load(); v.playbackRate = b.rate; play(); };
  v.onplaying = () => { v.style.opacity = 1; v.playbackRate = b.rate; }; v.onerror = () => setTimeout(retry, 800 * fails); const t = setInterval(() => { if (document.hidden || (v.ended && !b.loop)) return; if (v.currentTime === last) retry(); else fails = 0; last = v.currentTime; }, 5000);
  owner._stop = () => { dead = true; clearInterval(t); v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); }; queueMicrotask(play); return v;
}

// ---------- text ----------
export function textCss(s, env) {
  const c = colorOf(s.color, env), sh = []; if (s.shadow) sh.push([s.shadowX, s.shadowY, s.shadowBlur, colorOf(s.shadowColor, env)]); if (s.glow) { const g = colorOf(s.glowColor, env); sh.push([0, 0, s.glow, g], [0, 0, s.glow * .4, g]); }
  let css = `font-family:${familyOf(s.font, env)};font-weight:${s.weight};font-style:${s.italic ? 'italic' : 'normal'};letter-spacing:${s.spacing / 100}em;line-height:${s.line};text-align:${s.align};text-transform:${{ upper: 'uppercase', lower: 'lowercase', title: 'capitalize' }[s.case] || 'none'};font-variant-numeric:tabular-nums lining-nums;font-kerning:normal;`;
  if (s.outline) css += `-webkit-text-stroke:${s.outline * 2}px ${colorOf(s.outlineColor, env)};paint-order:stroke fill;`;
  if (s.gradient) { css += `background-image:linear-gradient(${s.gradientAngle}deg,${c},${colorOf(s.color2, env)});-webkit-background-clip:text;background-clip:text;color:transparent;`; if (sh.length) css += `filter:${sh.map(x => `drop-shadow(${x[0]}px ${x[1]}px ${x[2] / 2}px ${x[3]})`).join(' ')};`; }
  else css += `color:${c};${sh.length ? `text-shadow:${sh.map(x => `${x[0]}px ${x[1]}px ${x[2]}px ${x[3]}`).join(',')};` : ''}`; return css;
}
/** Fits text to its box: shrink to one line, then wrap, then ellipsis at the minimum size. Nothing can spill out. */
export function fit(box, inner, s) {
  const W = box.clientWidth, H = box.clientHeight, set = z => { inner.style.fontSize = z + 'px'; }; let z = s.size; inner.style.cssText += ';display:block;width:auto;overflow:visible;-webkit-line-clamp:none'; set(z); if (s.fit === 'visible') { inner.style.whiteSpace = 'pre'; return z; }
  const clamp = () => { const n = Math.max(1, Math.floor(H / (z * s.line) + .05)); inner.style.cssText += `;white-space:pre-wrap;overflow-wrap:anywhere;width:100%;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${n};overflow:hidden`; }; const min = Math.min(s.minSize, s.size);
  if (s.fit === 'ellipsis') { clamp(); return z; }
  if (s.fit === 'shrink') { inner.style.whiteSpace = 'pre'; inner.style.width = 'max-content'; const k = Math.min(1, W / inner.offsetWidth, H / inner.offsetHeight); z = Math.max(min, z * k); set(z); while (z > min && (inner.offsetWidth > W + 1 || inner.offsetHeight > H + 1)) set(z = Math.max(min, z * .98)); if (inner.offsetWidth <= W + 2 && inner.offsetHeight <= H + 2) return z; clamp(); return z; }
  inner.style.whiteSpace = 'pre-wrap'; inner.style.overflowWrap = 'break-word'; inner.style.width = '100%'; let lo = min, hi = z; if (inner.scrollHeight > H + 1 || inner.scrollWidth > W + 1) { for (let i = 0; i < 9; i++) { set(z = (lo + hi) / 2); inner.scrollHeight > H + 1 || inner.scrollWidth > W + 1 ? hi = z : lo = z; } set(z = lo); if (inner.scrollHeight > H + 2) clamp(); } return z;
}
function textBox(text, s, env, css = 'position:absolute;inset:0') { const b = div(`${css};display:flex;align-items:${{ top: 'flex-start', middle: 'center', bottom: 'flex-end' }[s.valign]};justify-content:${{ left: 'flex-start', center: 'center', right: 'flex-end' }[s.align]}`), i = div(textCss(s, env), 'md-t'); if (s.align !== 'left' && s.spacing) i.style[s.align === 'center' ? 'textIndent' : 'marginRight'] = (s.align === 'center' ? 1 : -1) * s.spacing / 100 + 'em'; i.textContent = text; b.append(i); b._fit = () => fit(b, i, s); return b; }

// ---------- elements ----------
export const ctxFor = (env, winner) => { const c = { ...env.ctx }; for (const k in winner || {}) c['winner.' + k] = winner[k]; return c; };
export const boundToWinner = e => e.type === 'text' && fieldsIn(e.text).some(isWinnerField);
export function elementNode(e, env) {
  const n = div(`position:absolute;left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;opacity:${e.opacity / 100};${e.rot ? `transform:rotate(${e.rot}deg);` : ''}`, 'md-el'); n.dataset.id = e.id; const inn = div('position:absolute;inset:0', 'md-in'); n.append(inn); n._e = e;
  if (e.type === 'text') { const t = fillText(e.text, ctxFor(env, env.winners?.[0])); n._text = t; const b = textBox(t, e.style, env); inn.append(b); n._fit = b._fit; }
  if (e.type === 'image') { const bound = { 'logo.event': env.logos.event, 'logo.client': env.logos.client, 'prize.image': env.prize?.image, 'prize.sponsorLogo': env.prize?.sponsorLogo }, sha = e.bind ? bound[e.bind] : e.src; if (sha) { const i = document.createElement('img'); i.alt = ''; i.draggable = false; i.src = assetUrl(sha); i.onerror = () => i.remove(); i.style.cssText = `width:100%;height:100%;object-fit:${e.fit};border-radius:${e.radius}px;display:block`; inn.append(i); } else n._empty = true; }
  if (e.type === 'shape') { const f = colorOf(e.fill, env), st = colorOf(e.stroke, env); inn.style.cssText += `;box-sizing:border-box;${e.shape === 'line' ? `background:${f}` : `${e.shape === 'frame' ? '' : `background:${f};`}border:${e.shape === 'frame' ? Math.max(1, e.strokeW) : e.strokeW}px solid ${st};border-radius:${e.shape === 'ellipse' ? '50%' : e.radius + 'px'}`};${e.blur ? `filter:blur(${e.blur}px)` : ''}`; }
  if (e.type === 'overlay') n._stop = ambient(inn, { effect: e.effect, color: colorOf(e.color, env), density: e.density, speed: e.speed, w: e.w, h: e.h, still: env.still });
  if (e.type === 'winners') { const fits = [], list = env.winners || [], N = Math.max(1, list.length), g = e.gap, isList = e.layout === 'list'; let cols = e.cols, best = -1; if (!cols) for (let c = 1; c <= N; c++) { const r = Math.ceil(N / c), cw = (e.w - g * (c - 1)) / c, ch = (e.h - g * (r - 1)) / r, sc = Math.min(cw / (isList ? 9 : 2.4), ch); if (sc > best) { best = sc; cols = c; } } const rows = Math.ceil(N / cols), cw = (e.w - g * (cols - 1)) / cols, ch = Math.min((e.h - g * (rows - 1)) / rows, isList ? 160 : e.style.size * 2.6), H = rows * ch + g * (rows - 1);
    list.forEach((w, i) => { const r = Math.floor(i / cols), inRow = r === rows - 1 ? N - r * cols : cols, off = (e.w - (inRow * cw + (inRow - 1) * g)) / 2, c = div(`position:absolute;left:${off + (i % cols) * (cw + g)}px;top:${(e.h - H) / 2 + r * (ch + g)}px;width:${cw}px;height:${ch}px;box-sizing:border-box;background:${colorOf(e.cardFill, env)};border:2px solid ${colorOf(e.cardBorder, env)};border-radius:${e.radius}px`, 'md-card'), x = ctxFor(env, w), p = Math.min(cw, ch) * .09;
      const boxes = isList ? [`position:absolute;left:${p}px;top:${p}px;bottom:${p}px;width:${cw * .34}px`, `position:absolute;left:${cw * .38}px;top:${p}px;bottom:${p}px;right:${p}px`] : [`position:absolute;left:${p}px;right:${p}px;top:${p}px;height:${ch * .52}px`, `position:absolute;left:${p}px;right:${p}px;bottom:${p}px;height:${ch * .3}px`];
      [[e.line1, e.style], [e.line2, e.style2]].forEach(([t, s], k) => { const b = textBox(fillText(t, x), isList ? { ...s, align: k ? 'left' : s.align } : s, env, boxes[k]); c.append(b); fits.push(b._fit); }); inn.append(c); }); n._fit = () => fits.forEach(f => f()); }
  return n;
}
export function sceneNode(scene, data) { const env = { ...scene, ...data }, root = div('position:absolute;inset:0;overflow:hidden;contain:strict', 'md-scene'); root.append(backgroundNode(scene.background, env)); root._env = env; for (const e of scene.elements) if (e.visible) root.append(elementNode(e, env)); return root; }
export const fitScene = root => root.querySelectorAll('.md-el').forEach(n => n._fit?.());
export function dispose(root) { if (!root) return; root._stop?.(); root.querySelectorAll('*').forEach(n => n._stop?.()); root.remove(); }
/** Scales a logical canvas into any host, whatever the LED resolution. */
export function scaleTo(stage, host, { w, h }) { const r = host.getBoundingClientRect(), k = Math.min(r.width / w, r.height / h) || 1; stage.style.cssText = `position:absolute;width:${w}px;height:${h}px;left:${(r.width - w * k) / 2}px;top:${(r.height - h * k) / 2}px;transform:scale(${k});transform-origin:0 0;overflow:hidden;contain:strict`; return k; }
